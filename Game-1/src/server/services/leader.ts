import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getChurchSanctuaryWindow } from "@/server/services/cipher";
import {
  pauseChurchActiveRaidsForWorshipLock,
  resumeChurchPausedRaids,
} from "@/server/services/raid";
import {
  pauseChurchActiveBattlesForWorshipLock,
  resumeChurchPausedBattles,
} from "@/server/services/battle";
import { generateRotatingPin } from "@/domain/sanctuary/presence";
import { hashSecret, isValidYouthPin } from "@/server/auth/pin";
import {
  BookIdSchema,
  LocalizedTextSchema,
  assertNoForbiddenVerseKeys,
} from "@/content/schemas";
import { dayKeyBkk } from "@/domain/shared/time";
import type {
  ApprovalStatus,
  LocalizedText,
  OverrideMode,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

const FORBIDDEN_CSV_COLUMNS = new Set([
  "versetext",
  "verse_text",
  "fulltext",
  "full_text",
  "verses",
  "passage",
  "passagetext",
  "passage_text",
  "scripturetext",
  "scripture_text",
]);

const ImportedQuestionRowSchema = z.object({
  type: z.enum(["QUIZ_CLASH", "DAILY_CIPHER", "SERMON_ECHO"]).default("QUIZ_CLASH"),
  format: z.enum(["MCQ_4", "TRUE_FALSE"]),
  promptI18n: LocalizedTextSchema,
  optionsI18n: z.array(LocalizedTextSchema).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  bookId: BookIdSchema,
  chapter: z.number().int().min(1).max(150),
  verseStart: z.number().int().min(1).max(176),
  verseEnd: z.number().int().min(1).max(176).optional(),
  weekNumber: z.number().int().min(1).max(12).optional(),
});

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseQuestionsCsv(csvText: string): { ok: true; rows: unknown[] } | { ok: false; error: string } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { ok: false, error: "CSV must include header row and at least 1 data row" };
  }

  const headers = parseCsvLine(lines[0] ?? "");
  for (const h of headers) {
    if (FORBIDDEN_CSV_COLUMNS.has(h.toLowerCase())) {
      return {
        ok: false,
        error: `Forbidden full verse-text column "${h}" detected in CSV`,
      };
    }
  }

  const headerIndex = new Map(headers.map((h, i) => [h, i]));
  const rows: unknown[] = [];

  for (let rowIdx = 1; rowIdx < lines.length; rowIdx++) {
    const cells = parseCsvLine(lines[rowIdx] ?? "");
    const get = (key: string) => {
      const idx = headerIndex.get(key);
      return idx !== undefined ? (cells[idx] ?? "") : "";
    };

    const format = get("format") === "TRUE_FALSE" ? "TRUE_FALSE" : "MCQ_4";
    const optionsI18n: LocalizedText[] = [
      { th: get("opt0_th"), en: get("opt0_en") },
      { th: get("opt1_th"), en: get("opt1_en") },
    ];
    if (format === "MCQ_4") {
      optionsI18n.push(
        { th: get("opt2_th"), en: get("opt2_en") },
        { th: get("opt3_th"), en: get("opt3_en") },
      );
    }

    const verseEndRaw = get("verseEnd");
    const weekNumberRaw = get("weekNumber");
    rows.push({
      type: get("type") || "QUIZ_CLASH",
      format,
      promptI18n: { th: get("prompt_th"), en: get("prompt_en") },
      optionsI18n,
      correctIndex: Number(get("correctIndex")),
      bookId: get("bookId"),
      chapter: Number(get("chapter")),
      verseStart: Number(get("verseStart")),
      verseEnd: verseEndRaw ? Number(verseEndRaw) : undefined,
      weekNumber: weekNumberRaw ? Number(weekNumberRaw) : undefined,
    });
  }

  return { ok: true, rows };
}

export async function listSchedules(churchId: string) {
  return db
    .select()
    .from(schema.sanctuarySchedules)
    .where(eq(schema.sanctuarySchedules.churchId, churchId));
}

export async function createSchedule(
  churchId: string,
  input: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    windowMode: Exclude<SanctuaryWindowStatus, "AT_HOME">;
    labelI18n: LocalizedText;
    isEnabled?: boolean;
  },
) {
  const [created] = await db
    .insert(schema.sanctuarySchedules)
    .values({
      churchId,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      windowMode: input.windowMode,
      labelI18n: input.labelI18n,
      isEnabled: input.isEnabled ?? true,
    })
    .returning();
  return created;
}

export async function deleteSchedule(churchId: string, scheduleId: string) {
  const [deleted] = await db
    .delete(schema.sanctuarySchedules)
    .where(
      and(
        eq(schema.sanctuarySchedules.id, scheduleId),
        eq(schema.sanctuarySchedules.churchId, churchId),
      ),
    )
    .returning();
  return deleted ?? null;
}

export async function setChurchOverride(
  churchId: string,
  overrideMode: OverrideMode,
  expiresInMinutes?: number,
) {
  const now = new Date();
  const overrideExpiresAt =
    expiresInMinutes !== undefined
      ? new Date(now.getTime() + expiresInMinutes * 60_000)
      : null;

  const [updated] = await db
    .update(schema.churches)
    .set({
      overrideMode,
      overrideExpiresAt,
    })
    .where(eq(schema.churches.id, churchId))
    .returning();

  if (!updated) {
    return null;
  }

  const sanctuaryWindow = await getChurchSanctuaryWindow(churchId, now);
  if (sanctuaryWindow.status === "WORSHIP_LOCK") {
    await pauseChurchActiveRaidsForWorshipLock(churchId, now);
    await pauseChurchActiveBattlesForWorshipLock(churchId, now);
  } else {
    await resumeChurchPausedRaids(churchId, now);
    await resumeChurchPausedBattles(churchId, now);
  }

  return {
    overrideMode: updated.overrideMode,
    overrideExpiresAt: updated.overrideExpiresAt,
    sanctuaryWindow,
  };
}

export async function importQuestionsPayload(
  churchId: string,
  rawPayload: unknown,
  isCsv: boolean,
): Promise<
  | { ok: true; importedCount: number; questionIds: string[] }
  | { ok: false; status: number; code: string; error: string }
> {
  let rawRows: unknown[];

  if (isCsv) {
    if (typeof rawPayload !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_CSV",
        error: "Expected CSV string body",
      };
    }
    const csvParsed = parseQuestionsCsv(rawPayload);
    if (!csvParsed.ok) {
      return {
        ok: false,
        status: 400,
        code: "FORBIDDEN_OR_INVALID_CSV",
        error: csvParsed.error,
      };
    }
    rawRows = csvParsed.rows;
  } else {
    try {
      assertNoForbiddenVerseKeys(rawPayload);
    } catch (err: unknown) {
      return {
        ok: false,
        status: 400,
        code: "FORBIDDEN_VERSE_TEXT",
        error: err instanceof Error ? err.message : "Forbidden verse text key",
      };
    }

    const obj = rawPayload as { questions?: unknown };
    if (!obj || !Array.isArray(obj.questions) || obj.questions.length === 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_JSON_IMPORT",
        error: "Expected { questions: [...] } non-empty array",
      };
    }
    rawRows = obj.questions;
  }

  const MAX_IMPORT_ROWS = 200;
  if (rawRows.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      status: 400,
      code: "TOO_MANY_QUESTIONS",
      error: `Cannot import more than ${MAX_IMPORT_ROWS} questions per request`,
    };
  }

  const parsedRows: Array<z.infer<typeof ImportedQuestionRowSchema>> = [];
  for (const row of rawRows) {
    const check = ImportedQuestionRowSchema.safeParse(row);
    if (!check.success) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_QUESTION_ROW",
        error: "Imported question row failed schema validation",
      };
    }
    const q = check.data;
    if (
      (q.format === "TRUE_FALSE" && q.optionsI18n.length !== 2) ||
      (q.format === "MCQ_4" && q.optionsI18n.length !== 4) ||
      q.correctIndex >= q.optionsI18n.length
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_QUESTION_OPTIONS",
        error: "Options length or correctIndex mismatch",
      };
    }
    parsedRows.push(q);
  }

  const [activeFocus] = await db
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  const INSERT_BATCH_SIZE = 50;
  const insertedIds: string[] = [];
  await db.transaction(async (tx) => {
    for (let i = 0; i < parsedRows.length; i += INSERT_BATCH_SIZE) {
      const batch = parsedRows.slice(i, i + INSERT_BATCH_SIZE);
      const inserted = await tx
        .insert(schema.questions)
        .values(
          batch.map((q) => ({
            churchId,
            type: q.type,
            format: q.format,
            promptI18n: q.promptI18n,
            optionsI18n: q.optionsI18n,
            correctIndex: q.correctIndex,
            bookId: q.bookId,
            chapter: q.chapter,
            verseStart: q.verseStart,
            verseEnd: q.verseEnd ?? null,
            weekNumber: q.weekNumber ?? activeFocus?.weekNumber ?? null,
            weeklyFocusId: activeFocus?.id ?? null,
            approvalStatus: "PENDING" as const,
          })),
        )
        .returning({ id: schema.questions.id });
      for (const r of inserted) {
        insertedIds.push(r.id);
      }
    }
  });

  return {
    ok: true,
    importedCount: insertedIds.length,
    questionIds: insertedIds,
  };
}

export async function updateQuestionsApprovalStatus(
  churchId: string,
  questionIds: string[],
  approvalStatus: ApprovalStatus,
) {
  if (questionIds.length === 0) return [];
  return db
    .update(schema.questions)
    .set({ approvalStatus })
    .where(
      and(
        eq(schema.questions.churchId, churchId),
        inArray(schema.questions.id, questionIds),
      ),
    )
    .returning({
      id: schema.questions.id,
      approvalStatus: schema.questions.approvalStatus,
    });
}

export async function verifyPhysicalBibleForUser(
  churchId: string,
  targetUserId: string,
  now: Date = new Date(),
) {
  const [target] = await db
    .select()
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, targetUserId),
        eq(schema.users.churchId, churchId),
      ),
    );

  if (!target) {
    return null;
  }

  const swordCarrierUntil = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dayKey = dayKeyBkk(now);

  await db.transaction(async (tx) => {
    await tx
      .update(schema.users)
      .set({ swordCarrierUntil })
      .where(eq(schema.users.id, target.id));

    await tx
      .update(schema.sanctuaryCheckins)
      .set({ physicalBibleVerified: true })
      .where(
        and(
          eq(schema.sanctuaryCheckins.userId, target.id),
          eq(schema.sanctuaryCheckins.dayKey, dayKey),
        ),
      );
  });

  return {
    userId: target.id,
    swordCarrierUntil,
  };
}

export async function resetYouthPinAsLeader(
  leader: DbUserRecord,
  targetUserId: string,
  newPin: string,
) {
  if (!isValidYouthPin(newPin)) {
    return {
      ok: false as const,
      status: 400,
      code: "INVALID_PIN_FORMAT",
      error: "New PIN must be exactly 6 digits",
    };
  }

  const [targetUser] = await db
    .select()
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, targetUserId),
        eq(schema.users.churchId, leader.churchId),
      ),
    );

  if (!targetUser) {
    return {
      ok: false as const,
      status: 404,
      code: "USER_NOT_FOUND",
      error: "Target user not found in church",
    };
  }

  if (targetUser.role !== "YOUTH") {
    return {
      ok: false as const,
      status: 400,
      code: "INVALID_TARGET_ROLE",
      error: "PIN reset is restricted to YOUTH accounts",
    };
  }

  const nextHash = await hashSecret(newPin);
  const [updated] = await db
    .update(schema.users)
    .set({
      pinHash: nextHash,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
      sessionVersion: sql`${schema.users.sessionVersion} + 1`,
    })
    .where(eq(schema.users.id, targetUser.id))
    .returning();

  if (!updated) {
    throw new Error("Failed to update PIN");
  }

  return {
    ok: true as const,
    data: {
      ok: true,
      userId: updated.id,
      sessionVersion: updated.sessionVersion,
    },
  };
}

export async function getLeaderTelemetrySummary(
  churchId: string,
  now: Date = new Date(),
) {
  const dayKey = dayKeyBkk(now);

  const [youthCountRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.churchId, churchId),
        eq(schema.users.role, "YOUTH"),
      ),
    );

  const [todayCheckinRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.sanctuaryCheckins)
    .where(
      and(
        eq(schema.sanctuaryCheckins.churchId, churchId),
        eq(schema.sanctuaryCheckins.dayKey, dayKey),
      ),
    );

  const [pendingQRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.questions)
    .where(
      and(
        eq(schema.questions.churchId, churchId),
        eq(schema.questions.approvalStatus, "PENDING"),
      ),
    );

  const [approvedQRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.questions)
    .where(
      and(
        eq(schema.questions.churchId, churchId),
        eq(schema.questions.approvalStatus, "APPROVED"),
      ),
    );

  const [island] = await db
    .select({
      wellbeingScore: schema.islands.wellbeingScore,
      xp: schema.islands.xp,
    })
    .from(schema.islands)
    .where(eq(schema.islands.churchId, churchId));

  const eventBreakdown = await db
    .select({
      eventName: schema.telemetryEvents.eventName,
      count: sql<number>`count(*)::int`,
    })
    .from(schema.telemetryEvents)
    .where(eq(schema.telemetryEvents.churchId, churchId))
    .groupBy(schema.telemetryEvents.eventName);

  const [church] = await db
    .select({ qrSecret: schema.churches.qrSecret })
    .from(schema.churches)
    .where(eq(schema.churches.id, churchId));

  const sanctuaryWindow = await getChurchSanctuaryWindow(churchId, now);

  return {
    dayKey,
    sanctuaryWindow,
    rotatingPin: church ? generateRotatingPin(church.qrSecret, now) : undefined,
    activeYouthCount: youthCountRow?.count ?? 0,
    todayCheckins: todayCheckinRow?.count ?? 0,
    pendingQuestionsCount: pendingQRow?.count ?? 0,
    approvedQuestionsCount: approvedQRow?.count ?? 0,
    islandWellbeingScore: island?.wellbeingScore ?? 0,
    islandXp: island?.xp ?? 0,
    eventCounts: Object.fromEntries(
      eventBreakdown.map((r) => [r.eventName, r.count]),
    ),
  };
}
