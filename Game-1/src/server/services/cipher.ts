import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import TH1971 from "@/content/bible-packs/TH1971.json";
import THSV11 from "@/content/bible-packs/THSV11.json";
import ESV from "@/content/bible-packs/ESV.json";
import NIV from "@/content/bible-packs/NIV.json";
import cardsCatalog from "@/content/cards.json";
import { validateDeck } from "@/domain/battle/engine";
import { formatScriptureRef, resolveLocalizedText } from "@/domain/quiz/bible-pack";
import { evaluateSanctuaryWindow } from "@/domain/sanctuary/scheduler";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";
import type {
  BiblePack,
  BibleVersionCode,
  BookId,
  CardId,
  QuizFormat,
  SanctuaryScheduleRule,
  SanctuaryWindowEvaluation,
  ScriptureRef,
} from "@/domain/shared/types";

export const AWAKEN_SHARD_COST = 10;
export const CIPHER_CORRECT_SHARDS = 2;
export const CIPHER_ATTEMPT_SHARDS = 1;

const BIBLE_PACK_MAP: Record<BibleVersionCode, BiblePack> = {
  TH1971: TH1971 as BiblePack,
  THSV11: THSV11 as BiblePack,
  ESV: ESV as BiblePack,
  NIV: NIV as BiblePack,
};

const VALID_CARD_IDS = new Set<string>(cardsCatalog.map((c) => c.id));

export function getStaticBiblePack(versionCode: BibleVersionCode): BiblePack {
  return BIBLE_PACK_MAP[versionCode];
}

export async function getChurchSanctuaryWindow(
  churchId: string,
  nowUtc: Date = new Date(),
): Promise<SanctuaryWindowEvaluation> {
  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, churchId));

  if (!church) {
    return { status: "AT_HOME", activeLabel: null, nextOpenAtUtc: null };
  }

  const scheduleRows = await db
    .select()
    .from(schema.sanctuarySchedules)
    .where(eq(schema.sanctuarySchedules.churchId, churchId));

  const rules: SanctuaryScheduleRule[] = scheduleRows.map((row) => ({
    id: row.id,
    dayOfWeek: row.dayOfWeek,
    startTime: row.startTime,
    endTime: row.endTime,
    windowMode: row.windowMode,
    labelI18n: row.labelI18n,
    isEnabled: row.isEnabled,
  }));

  return evaluateSanctuaryWindow({
    nowUtc,
    overrideMode: church.overrideMode,
    overrideExpiresAt: church.overrideExpiresAt,
    schedules: rules,
  });
}

async function resolveDailyCipherRecord(churchId: string, nowUtc: Date) {
  const [activeFocus] = await db
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  const allCiphers = await db
    .select()
    .from(schema.questions)
    .where(
      and(
        eq(schema.questions.churchId, churchId),
        eq(schema.questions.type, "DAILY_CIPHER"),
        eq(schema.questions.approvalStatus, "APPROVED"),
      ),
    );

  if (allCiphers.length === 0) {
    return null;
  }

  const focusCiphers = activeFocus
    ? allCiphers.filter((q) => q.weeklyFocusId === activeFocus.id)
    : [];
  const pool = (focusCiphers.length > 0 ? focusCiphers : allCiphers).sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  const dayKey = dayKeyBkk(nowUtc);
  const digest = createHash("sha256")
    .update(`${churchId}:${dayKey}`)
    .digest()
    .readUInt32BE(0);
  const picked = pool[digest % pool.length] ?? pool[0];
  return picked ?? null;
}

export interface TodayCipherView {
  dayKey: string;
  alreadyCompleted: boolean;
  sanctuaryWindow: SanctuaryWindowEvaluation;
  cipher: {
    id: string;
    format: QuizFormat;
    prompt: string;
    options: string[];
    scriptureRef: ScriptureRef;
    scriptureRefFormatted: string;
  };
}

export async function getTodayCipher(
  user: DbUserRecord,
  nowUtc: Date = new Date(),
): Promise<
  | { ok: true; data: TodayCipherView }
  | { ok: false; status: number; code: string; error: string }
> {
  const picked = await resolveDailyCipherRecord(user.churchId, nowUtc);
  if (!picked) {
    return {
      ok: false,
      status: 404,
      code: "NO_APPROVED_CIPHER",
      error: "No approved daily cipher question available",
    };
  }

  const dayKey = dayKeyBkk(nowUtc);
  const [completed] = await db
    .select({ id: schema.telemetryEvents.id })
    .from(schema.telemetryEvents)
    .where(
      and(
        eq(schema.telemetryEvents.userId, user.id),
        eq(schema.telemetryEvents.eventName, "cipher_completed"),
        sql`${schema.telemetryEvents.propsJson}->>'dayKey' = ${dayKey}`,
      ),
    );

  const pack = getStaticBiblePack(user.preferredBibleVersion);
  const scriptureRef: ScriptureRef = {
    bookId: picked.bookId as BookId,
    chapter: picked.chapter,
    verseStart: picked.verseStart,
    verseEnd: picked.verseEnd ?? undefined,
  };

  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);

  return {
    ok: true,
    data: {
      dayKey,
      alreadyCompleted: Boolean(completed),
      sanctuaryWindow,
      cipher: {
        id: picked.id,
        format: picked.format,
        prompt: resolveLocalizedText(picked.promptI18n, user.preferredLocale),
        options: picked.optionsI18n.map((opt) =>
          resolveLocalizedText(opt, user.preferredLocale),
        ),
        scriptureRef,
        scriptureRefFormatted: formatScriptureRef(scriptureRef, pack),
      },
    },
  };
}

export async function submitTodayCipher(
  user: DbUserRecord,
  choiceIndex: number,
  nowUtc: Date = new Date(),
): Promise<
  | {
      ok: true;
      data: {
        dayKey: string;
        isCorrect: boolean;
        correctIndex: number;
        scriptureRefFormatted: string;
        shardsAwarded: number;
        nextAwakeningShards: number;
        basicTileGranted: "word_scroll" | null;
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);
  if (sanctuaryWindow.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; Daily Cipher is paused until service ends.",
    };
  }

  const picked = await resolveDailyCipherRecord(user.churchId, nowUtc);
  if (!picked) {
    return {
      ok: false,
      status: 404,
      code: "NO_APPROVED_CIPHER",
      error: "No approved daily cipher question available",
    };
  }

  if (choiceIndex < 0 || choiceIndex >= picked.optionsI18n.length) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CHOICE_INDEX",
      error: "Choice index out of range",
    };
  }

  const dayKey = dayKeyBkk(nowUtc);
  const weekKey = weekKeyBkk(nowUtc);
  const pack = getStaticBiblePack(user.preferredBibleVersion);
  const scriptureRef: ScriptureRef = {
    bookId: picked.bookId as BookId,
    chapter: picked.chapter,
    verseStart: picked.verseStart,
    verseEnd: picked.verseEnd ?? undefined,
  };
  const scriptureRefFormatted = formatScriptureRef(scriptureRef, pack);

  return db.transaction(async (tx) => {
    const [lockedUser] = await tx
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, user.id))
      .for("update");

    if (!lockedUser) {
      return {
        ok: false as const,
        status: 404,
        code: "USER_NOT_FOUND",
        error: "User not found",
      };
    }

    const [alreadyDone] = await tx
      .select({ id: schema.telemetryEvents.id })
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.userId, user.id),
          eq(schema.telemetryEvents.eventName, "cipher_completed"),
          sql`${schema.telemetryEvents.propsJson}->>'dayKey' = ${dayKey}`,
        ),
      );

    if (alreadyDone) {
      return {
        ok: false as const,
        status: 409,
        code: "CIPHER_ALREADY_COMPLETED",
        error: "Daily Cipher already completed today",
      };
    }

    const isCorrect = choiceIndex === picked.correctIndex;
    const shardsAwarded = isCorrect ? CIPHER_CORRECT_SHARDS : CIPHER_ATTEMPT_SHARDS;
    const basicTileGranted = isCorrect ? ("word_scroll" as const) : null;

    await tx
      .insert(schema.userSeenQuestions)
      .values({
        userId: user.id,
        questionId: picked.id,
        weekKey,
        seenAt: nowUtc,
      })
      .onConflictDoNothing();

    const nextAwakeningShards = lockedUser.awakeningShards + shardsAwarded;
    await tx
      .update(schema.users)
      .set({ awakeningShards: nextAwakeningShards })
      .where(eq(schema.users.id, user.id));

    await tx.insert(schema.telemetryEvents).values({
      churchId: user.churchId,
      userId: user.id,
      eventName: "cipher_completed",
      propsJson: sanitizeTelemetryProps({
        dayKey,
        weekKey,
        questionId: picked.id,
        isCorrect,
        shardsAwarded,
        basicTileGranted,
      }),
    });

    return {
      ok: true as const,
      data: {
        dayKey,
        isCorrect,
        correctIndex: picked.correctIndex,
        scriptureRefFormatted,
        shardsAwarded,
        nextAwakeningShards,
        basicTileGranted,
      },
    };
  });
}

export async function getUserDeckAndCards(userId: string) {
  const rows = await db
    .select()
    .from(schema.userCards)
    .where(eq(schema.userCards.userId, userId));

  const deckRows = rows
    .filter((r) => r.deckSlot !== null)
    .sort((a, b) => (a.deckSlot ?? 99) - (b.deckSlot ?? 99));

  const deckCardIds = deckRows.map((r) => r.cardId as CardId);

  return {
    deckCardIds,
    ownedCards: rows.map((r) => ({
      cardId: r.cardId as CardId,
      isAwakened: r.isAwakened,
      deckSlot: r.deckSlot,
    })),
  };
}

export async function saveUserDeck(
  userId: string,
  deckCardIds: readonly CardId[],
): Promise<
  | { ok: true; deckCardIds: CardId[] }
  | { ok: false; status: number; code: string; error: string }
> {
  return db.transaction(async (tx) => {
    const ownedRows = await tx
      .select()
      .from(schema.userCards)
      .where(eq(schema.userCards.userId, userId))
      .for("update");

    const ownedIds = ownedRows.map((r) => r.cardId as CardId);
    const check = validateDeck(deckCardIds, ownedIds);
    if (!check.valid) {
      return {
        ok: false as const,
        status: 400,
        code: "INVALID_DECK",
        error: check.reason ?? "Invalid deck",
      };
    }

    await tx
      .update(schema.userCards)
      .set({ deckSlot: null })
      .where(eq(schema.userCards.userId, userId));

    for (let slot = 0; slot < deckCardIds.length; slot++) {
      const cardId = deckCardIds[slot];
      if (!cardId) continue;
      await tx
        .update(schema.userCards)
        .set({ deckSlot: slot })
        .where(
          and(
            eq(schema.userCards.userId, userId),
            eq(schema.userCards.cardId, cardId),
          ),
        );
    }

    return {
      ok: true as const,
      deckCardIds: [...deckCardIds],
    };
  });
}

export async function awakenUserCard(
  userId: string,
  cardId: string,
): Promise<
  | {
      ok: true;
      cardId: CardId;
      isAwakened: true;
      nextAwakeningShards: number;
    }
  | { ok: false; status: number; code: string; error: string }
> {
  if (!VALID_CARD_IDS.has(cardId)) {
    return {
      ok: false,
      status: 404,
      code: "CARD_NOT_FOUND",
      error: `Unknown cardId: ${cardId}`,
    };
  }

  return db.transaction(async (tx) => {
    const [lockedUser] = await tx
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .for("update");

    if (!lockedUser) {
      return {
        ok: false as const,
        status: 404,
        code: "USER_NOT_FOUND",
        error: "User not found",
      };
    }

    const [ownedCard] = await tx
      .select()
      .from(schema.userCards)
      .where(
        and(
          eq(schema.userCards.userId, userId),
          eq(schema.userCards.cardId, cardId),
        ),
      )
      .for("update");

    if (!ownedCard) {
      return {
        ok: false as const,
        status: 404,
        code: "CARD_NOT_OWNED",
        error: `Player does not own card "${cardId}"`,
      };
    }

    if (ownedCard.isAwakened) {
      return {
        ok: false as const,
        status: 409,
        code: "ALREADY_AWAKENED",
        error: `Card "${cardId}" is already awakened`,
      };
    }

    if (lockedUser.awakeningShards < AWAKEN_SHARD_COST) {
      return {
        ok: false as const,
        status: 409,
        code: "INSUFFICIENT_SHARDS",
        error: `Requires ${AWAKEN_SHARD_COST} Awakening Shards`,
      };
    }

    const nextShards = lockedUser.awakeningShards - AWAKEN_SHARD_COST;
    await tx
      .update(schema.userCards)
      .set({ isAwakened: true })
      .where(
        and(
          eq(schema.userCards.userId, userId),
          eq(schema.userCards.cardId, cardId),
        ),
      );

    await tx
      .update(schema.users)
      .set({ awakeningShards: nextShards })
      .where(eq(schema.users.id, userId));

    return {
      ok: true as const,
      cardId: cardId as CardId,
      isAwakened: true as const,
      nextAwakeningShards: nextShards,
    };
  });
}

export async function listUserSeenQuestionIds(
  userId: string,
  weekKey: string,
  questionIds: readonly string[],
) {
  if (questionIds.length === 0) return [];
  return db
    .select()
    .from(schema.userSeenQuestions)
    .where(
      and(
        eq(schema.userSeenQuestions.userId, userId),
        eq(schema.userSeenQuestions.weekKey, weekKey),
        inArray(schema.userSeenQuestions.questionId, [...questionIds]),
      ),
    );
}
