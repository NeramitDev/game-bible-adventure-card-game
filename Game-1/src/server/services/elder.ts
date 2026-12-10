import { randomBytes, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getChurchSanctuaryWindow } from "@/server/services/cipher";
import { hashTokenSha256 } from "@/server/services/raid";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import { BALANCE } from "@/content/balance";
import {
  BookIdSchema,
  LocalizedTextSchema,
  assertNoForbiddenVerseKeys,
} from "@/content/schemas";
import {
  generateElderBackupCode,
  generateElderWeeklyToken,
  verifyElderWeeklyToken,
} from "@/domain/sanctuary/presence";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";
import type { LocalizedText } from "@/domain/shared/types";
import { z } from "zod";

export interface PrintableElderCard {
  elderId: string;
  displayName: string;
  weekKey: string;
  weeklyToken: string;
  backupCode: string;
  qrDataUrl: string;
  encouragementNoteI18n: LocalizedText | null;
}

const ElderQuestionInputSchema = z.object({
  format: z.enum(["MCQ_4", "TRUE_FALSE"]),
  promptI18n: LocalizedTextSchema,
  optionsI18n: z.array(LocalizedTextSchema).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  bookId: BookIdSchema,
  chapter: z.number().int().min(1).max(150),
  verseStart: z.number().int().min(1).max(176),
  verseEnd: z.number().int().min(1).max(176).optional(),
});

async function buildCardForElder(
  elder: typeof schema.elders.$inferSelect,
  qrSecret: string,
  weekKey: string,
): Promise<PrintableElderCard> {
  const weeklyToken = generateElderWeeklyToken(qrSecret, elder.id, weekKey);
  const backupCode = generateElderBackupCode(qrSecret, elder.id, weekKey);
  const qrPayload = JSON.stringify({
    v: 1,
    elderId: elder.id,
    weekKey,
    weeklyToken,
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 240,
    margin: 1,
  });

  return {
    elderId: elder.id,
    displayName: elder.displayName,
    weekKey,
    weeklyToken,
    backupCode,
    qrDataUrl,
    encouragementNoteI18n: elder.encouragementNoteI18n ?? null,
  };
}

export async function createElderWithMagicLink(
  churchId: string,
  displayName: string,
  now: Date = new Date(),
) {
  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, churchId));
  if (!church) {
    throw new Error("Church not found");
  }

  const rawMagicToken = randomBytes(24).toString("base64url");
  const magicTokenHash = hashTokenSha256(rawMagicToken);
  const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const [elder] = await db
    .insert(schema.elders)
    .values({
      churchId,
      displayName: displayName.trim(),
      magicTokenHash,
      tokenExpiresAt: expiresAt,
      isActive: true,
    })
    .returning();

  if (!elder) {
    throw new Error("Failed to create elder");
  }

  const weekKey = weekKeyBkk(now);
  const card = await buildCardForElder(elder, church.qrSecret, weekKey);

  return {
    elder: {
      id: elder.id,
      displayName: elder.displayName,
      isActive: elder.isActive,
      createdAt: elder.createdAt,
    },
    magicToken: rawMagicToken,
    magicLinkPath: `/elder/${rawMagicToken}`,
    card,
  };
}

export async function rotateElderMagicLink(
  churchId: string,
  elderId: string,
  now: Date = new Date(),
) {
  const rawMagicToken = randomBytes(24).toString("base64url");
  const magicTokenHash = hashTokenSha256(rawMagicToken);
  const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const [updated] = await db
    .update(schema.elders)
    .set({
      magicTokenHash,
      tokenExpiresAt: expiresAt,
    })
    .where(
      and(
        eq(schema.elders.id, elderId),
        eq(schema.elders.churchId, churchId),
        eq(schema.elders.isActive, true),
      ),
    )
    .returning();

  if (!updated) return null;
  return {
    elderId: updated.id,
    displayName: updated.displayName,
    magicToken: rawMagicToken,
    magicLinkPath: `/elder/${rawMagicToken}`,
  };
}

export async function deactivateElder(churchId: string, elderId: string) {
  const [updated] = await db
    .update(schema.elders)
    .set({ isActive: false })
    .where(
      and(
        eq(schema.elders.id, elderId),
        eq(schema.elders.churchId, churchId),
      ),
    )
    .returning();

  if (!updated) return null;
  return { elderId: updated.id, isActive: updated.isActive };
}

export async function getPrintableElderCards(
  churchId: string,
  now: Date = new Date(),
) {
  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, churchId));
  if (!church) {
    throw new Error("Church not found");
  }

  const elderRows = await db
    .select()
    .from(schema.elders)
    .where(
      and(
        eq(schema.elders.churchId, churchId),
        eq(schema.elders.isActive, true),
      ),
    );

  const weekKey = weekKeyBkk(now);
  const cards = await Promise.all(
    elderRows.map((elder) => buildCardForElder(elder, church.qrSecret, weekKey)),
  );

  return { weekKey, cards };
}

async function resolveElderByRawToken(
  rawToken: string,
  now: Date = new Date(),
) {
  const hash = hashTokenSha256(rawToken);
  const [elder] = await db
    .select()
    .from(schema.elders)
    .where(eq(schema.elders.magicTokenHash, hash));

  if (!elder || !elder.isActive) return null;
  if (elder.tokenExpiresAt && elder.tokenExpiresAt.getTime() <= now.getTime()) {
    return null;
  }
  return elder;
}

export async function getElderPortalByToken(
  rawToken: string,
  now: Date = new Date(),
) {
  const elder = await resolveElderByRawToken(rawToken, now);
  if (!elder) return null;

  const [church] = await db
    .select({ name: schema.churches.name })
    .from(schema.churches)
    .where(eq(schema.churches.id, elder.churchId));

  const [activeFocus] = await db
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, elder.churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  return {
    elderId: elder.id,
    displayName: elder.displayName,
    churchName: church?.name ?? "",
    encouragementNoteI18n: elder.encouragementNoteI18n ?? null,
    activeWeeklyFocus: activeFocus
      ? {
          titleI18n: activeFocus.titleI18n,
          scriptureRef: activeFocus.scriptureRef,
        }
      : null,
  };
}

export async function updateElderNoteByToken(
  rawToken: string,
  noteI18n: LocalizedText,
  now: Date = new Date(),
) {
  const elder = await resolveElderByRawToken(rawToken, now);
  if (!elder) return null;

  const [updated] = await db
    .update(schema.elders)
    .set({ encouragementNoteI18n: noteI18n })
    .where(eq(schema.elders.id, elder.id))
    .returning();

  return updated
    ? {
        elderId: updated.id,
        encouragementNoteI18n: updated.encouragementNoteI18n,
      }
    : null;
}

export async function submitElderQuestionByToken(
  rawToken: string,
  rawBody: unknown,
  now: Date = new Date(),
): Promise<
  | { ok: true; status: 201; question: typeof schema.questions.$inferSelect }
  | { ok: false; status: number; code: string; error: string }
> {
  const elder = await resolveElderByRawToken(rawToken, now);
  if (!elder) {
    return {
      ok: false,
      status: 404,
      code: "ELDER_TOKEN_INVALID",
      error: "Invalid or expired elder magic link",
    };
  }

  try {
    assertNoForbiddenVerseKeys(rawBody);
  } catch (err: unknown) {
    return {
      ok: false,
      status: 400,
      code: "FORBIDDEN_VERSE_TEXT",
      error: err instanceof Error ? err.message : "Full verse text is forbidden",
    };
  }

  const parsed = ElderQuestionInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUESTION_PAYLOAD",
      error: "Invalid question fields",
    };
  }

  const data = parsed.data;
  if (
    (data.format === "TRUE_FALSE" && data.optionsI18n.length !== 2) ||
    (data.format === "MCQ_4" && data.optionsI18n.length !== 4) ||
    data.correctIndex >= data.optionsI18n.length
  ) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_QUESTION_OPTIONS",
      error: "Options length or correctIndex mismatch for format",
    };
  }

  const [activeFocus] = await db
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, elder.churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  const [created] = await db
    .insert(schema.questions)
    .values({
      churchId: elder.churchId,
      type: "QUIZ_CLASH",
      format: data.format,
      promptI18n: data.promptI18n,
      optionsI18n: data.optionsI18n,
      correctIndex: data.correctIndex,
      bookId: data.bookId,
      chapter: data.chapter,
      verseStart: data.verseStart,
      verseEnd: data.verseEnd ?? null,
      weekNumber: activeFocus?.weekNumber ?? null,
      weeklyFocusId: activeFocus?.id ?? null,
      submittedByElderId: elder.id,
      approvalStatus: "PENDING",
    })
    .returning();

  if (!created) {
    throw new Error("Failed to insert elder question");
  }

  return { ok: true, status: 201, question: created };
}

export async function scanElderBlessing(
  user: DbUserRecord,
  input: {
    elderId?: string;
    weeklyToken?: string;
    backupCode?: string;
  },
  now: Date = new Date(),
): Promise<
  | {
      ok: true;
      data: {
        blessing: {
          elderId: string;
          elderDisplayName: string;
          weekKey: string;
          noteI18n: LocalizedText | null;
          raidHpBonus: number;
        };
        weeklyScansUsed: number;
        weeklyScansRemaining: number;
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const win = await getChurchSanctuaryWindow(user.churchId, now);
  if (win.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; Elder scan pauses during service.",
    };
  }
  if (win.status !== "SANCTUARY_OPEN") {
    return {
      ok: false,
      status: 409,
      code: "SANCTUARY_CLOSED",
      error: "Elder blessing scans require SANCTUARY_OPEN hours.",
    };
  }

  const dayKey = dayKeyBkk(now);
  const weekKey = weekKeyBkk(now);

  const [todayCheckin] = await db
    .select({ id: schema.sanctuaryCheckins.id })
    .from(schema.sanctuaryCheckins)
    .where(
      and(
        eq(schema.sanctuaryCheckins.userId, user.id),
        eq(schema.sanctuaryCheckins.dayKey, dayKey),
      ),
    );

  if (!todayCheckin) {
    return {
      ok: false,
      status: 403,
      code: "CHECKIN_REQUIRED",
      error: "Complete Sanctuary Check-in before scanning an Elder Blessing.",
    };
  }

  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, user.churchId));

  if (!church) {
    return {
      ok: false,
      status: 404,
      code: "ELDER_NOT_FOUND",
      error: "Active elder not found in church",
    };
  }

  let elder: typeof schema.elders.$inferSelect | undefined;
  let tokenOk = false;
  let backupOk = false;

  if (input.elderId) {
    const [found] = await db
      .select()
      .from(schema.elders)
      .where(
        and(
          eq(schema.elders.id, input.elderId),
          eq(schema.elders.churchId, user.churchId),
          eq(schema.elders.isActive, true),
        ),
      );
    elder = found;
    if (!elder) {
      return {
        ok: false,
        status: 404,
        code: "ELDER_NOT_FOUND",
        error: "Active elder not found in church",
      };
    }

    tokenOk = input.weeklyToken
      ? verifyElderWeeklyToken(church.qrSecret, input.weeklyToken, elder.id, weekKey)
      : false;
    const expectedBackup = generateElderBackupCode(church.qrSecret, elder.id, weekKey);
    const providedBackup = input.backupCode ? input.backupCode.trim().toUpperCase() : "";
    const backupBufA = Buffer.from(providedBackup, "utf8");
    const backupBufB = Buffer.from(expectedBackup, "utf8");
    backupOk =
      backupBufA.length === backupBufB.length && timingSafeEqual(backupBufA, backupBufB);
  } else if (input.backupCode) {
    const activeElders = await db
      .select()
      .from(schema.elders)
      .where(
        and(
          eq(schema.elders.churchId, user.churchId),
          eq(schema.elders.isActive, true),
        ),
      );
    const providedBackup = input.backupCode.trim().toUpperCase();
    const backupBufA = Buffer.from(providedBackup, "utf8");
    for (const candidate of activeElders) {
      const expectedBackup = generateElderBackupCode(church.qrSecret, candidate.id, weekKey);
      const backupBufB = Buffer.from(expectedBackup, "utf8");
      if (backupBufA.length === backupBufB.length && timingSafeEqual(backupBufA, backupBufB)) {
        elder = candidate;
        backupOk = true;
        break;
      }
    }
    if (!elder) {
      return {
        ok: false,
        status: 401,
        code: "INVALID_ELDER_TOKEN",
        error: "Invalid or expired weekly Elder QR token or backup code",
      };
    }
  } else {
    return {
      ok: false,
      status: 400,
      code: "ELDER_ID_REQUIRED",
      error: "Elder ID or backup code is required",
    };
  }

  if (!tokenOk && !backupOk) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_ELDER_TOKEN",
      error: "Invalid or expired weekly Elder QR token or backup code",
    };
  }

  const txOutcome = await db.transaction(async (tx) => {
    await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.id, user.id))
      .for("update");

    const weeklyBlessings = await tx
      .select()
      .from(schema.elderBlessings)
      .where(
        and(
          eq(schema.elderBlessings.userId, user.id),
          eq(schema.elderBlessings.weekKey, weekKey),
        ),
      );

    if (weeklyBlessings.some((b) => b.elderId === elder.id)) {
      return {
        ok: false as const,
        status: 409,
        code: "ALREADY_SCANNED_ELDER",
        error: "You already received a blessing from this elder this week.",
      };
    }

    if (weeklyBlessings.length >= BALANCE.WEEKLY_ELDER_SCANS_CAP) {
      return {
        ok: false as const,
        status: 409,
        code: "WEEKLY_ELDER_SCAN_CAP",
        error: `Weekly cap of ${BALANCE.WEEKLY_ELDER_SCANS_CAP} Elder Blessings reached.`,
      };
    }

    await tx.insert(schema.elderBlessings).values({
      elderId: elder.id,
      userId: user.id,
      weekKey,
      scannedAt: now,
    });

    await tx.insert(schema.telemetryEvents).values({
      churchId: user.churchId,
      userId: user.id,
      eventName: "elder_blessing_scanned",
      propsJson: sanitizeTelemetryProps({
        weekKey,
        elderId: elder.id,
        method: tokenOk ? "QR_TOKEN" : "BACKUP_CODE",
      }),
    });

    const used = weeklyBlessings.length + 1;
    return {
      ok: true as const,
      data: {
        blessing: {
          elderId: elder.id,
          elderDisplayName: elder.displayName,
          weekKey,
          noteI18n: elder.encouragementNoteI18n ?? null,
          raidHpBonus: BALANCE.ELDER_BLESSING_RAID_HP_BONUS,
        },
        weeklyScansUsed: used,
        weeklyScansRemaining: Math.max(0, BALANCE.WEEKLY_ELDER_SCANS_CAP - used),
      },
    };
  });

  return txOutcome;
}
