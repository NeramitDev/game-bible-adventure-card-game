import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import {
  getChurchSanctuaryWindow,
  getStaticBiblePack,
} from "@/server/services/cipher";
import { BALANCE } from "@/content/balance";
import cardsCatalog from "@/content/cards.json";
import { computeRaidRoundOutcome } from "@/domain/battle/engine";
import { prepareClientQuestion, selectMatchQuestions } from "@/domain/quiz/engine";
import { weekKeyBkk } from "@/domain/shared/time";
import type {
  BibleVersionCode,
  BookId,
  BossId,
  CardId,
  ClientQuestionPayload,
  Locale,
  QuestionRecord,
  RaidParticipantState,
  RaidRoundSubmission,
  RaidStepResult,
  SanctuaryWindowEvaluation,
} from "@/domain/shared/types";

interface RaidRuntimeState {
  raidId: string;
  churchId: string;
  questions: QuestionRecord[];
  submissionsByRound: Map<number, Map<string, RaidRoundSubmission>>;
  roundStartedAtMs: number;
  pausedRemainingMs: number | null;
}

interface GlobalRaidStore {
  runtimes: Map<string, RaidRuntimeState>;
  resolvingRounds: Set<string>;
  rehydrated: boolean;
  ticker: ReturnType<typeof setInterval> | null;
  ticking: boolean;
}

const globalForRaid = globalThis as unknown as {
  __raidRuntimeStore?: GlobalRaidStore;
};

function getRaidStore(): GlobalRaidStore {
  if (!globalForRaid.__raidRuntimeStore) {
    globalForRaid.__raidRuntimeStore = {
      runtimes: new Map(),
      resolvingRounds: new Set(),
      rehydrated: false,
      ticker: null,
      ticking: false,
    };
  }
  return globalForRaid.__raidRuntimeStore;
}

export function hashTokenSha256(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function getRaidRuntimeCount(): number {
  return getRaidStore().runtimes.size;
}

export function resetRaidRuntimeForTests(): void {
  const store = getRaidStore();
  if (store.ticker !== null) {
    clearInterval(store.ticker);
    store.ticker = null;
  }
  store.runtimes.clear();
  store.resolvingRounds.clear();
  store.rehydrated = false;
  store.ticking = false;
}

function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[randomInt(alphabet.length)] ?? "R";
  }
  return code;
}

async function loadRaidQuestionsForChurch(churchId: string): Promise<QuestionRecord[]> {
  const [activeFocus] = await db
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  const dbQuestions = await db
    .select()
    .from(schema.questions)
    .where(
      and(
        eq(schema.questions.churchId, churchId),
        eq(schema.questions.type, "QUIZ_CLASH"),
        eq(schema.questions.approvalStatus, "APPROVED"),
      ),
    );

  const pool: QuestionRecord[] = dbQuestions.map((row) => ({
    id: row.id,
    type: row.type,
    format: row.format,
    prompt: row.promptI18n,
    options: row.optionsI18n,
    correctIndex: row.correctIndex,
    scriptureRef: {
      bookId: row.bookId as BookId,
      chapter: row.chapter,
      verseStart: row.verseStart,
      verseEnd: row.verseEnd ?? undefined,
    },
    weekNumber: row.weekNumber,
    weeklyFocusId: row.weeklyFocusId,
    approvalStatus: row.approvalStatus,
  }));

  if (pool.length === 0) return [];

  const picked = selectMatchQuestions({
    pool,
    activeFocusId: activeFocus?.id ?? null,
    seenTimestamps: new Map(),
    count: Math.min(BALANCE.RAID_ROUNDS, pool.length),
    rngState: randomInt(1, 0x7fffffff),
  });

  const out: QuestionRecord[] = [];
  for (let i = 0; i < BALANCE.RAID_ROUNDS; i++) {
    const q = picked.selected[i % picked.selected.length];
    if (q) out.push(q);
  }
  return out;
}

async function ensureRaidRuntime(
  raidRow: typeof schema.raids.$inferSelect,
): Promise<RaidRuntimeState> {
  const store = getRaidStore();
  const existing = store.runtimes.get(raidRow.id);
  if (existing) {
    return existing;
  }

  const questions = await loadRaidQuestionsForChurch(raidRow.churchId);
  const deadlineMs = raidRow.roundDeadlineAt?.getTime() ?? null;
  const runtime: RaidRuntimeState = {
    raidId: raidRow.id,
    churchId: raidRow.churchId,
    questions,
    submissionsByRound: new Map(),
    roundStartedAtMs: deadlineMs
      ? deadlineMs - BALANCE.RAID_ROUND_TIMER_MS
      : Date.now(),
    pausedRemainingMs: null,
  };
  store.runtimes.set(raidRow.id, runtime);
  return runtime;
}

function ensureRaidTickerStarted(): void {
  const store = getRaidStore();
  if (store.ticker !== null) return;

  store.ticker = setInterval(() => {
    if (store.ticking) return;
    store.ticking = true;
    void tickExpiredRaids()
      .catch(() => {
        // Keep background ticker resilient
      })
      .finally(() => {
        store.ticking = false;
      });
  }, 1_000);
  store.ticker.unref();
}

async function tickExpiredRaids(): Promise<void> {
  const store = getRaidStore();
  if (store.runtimes.size === 0) return;

  const now = new Date();
  const activeRaids = await db
    .select()
    .from(schema.raids)
    .where(eq(schema.raids.status, "ACTIVE"));

  for (const raid of activeRaids) {
    const win = await getChurchSanctuaryWindow(raid.churchId, now);
    if (win.status === "WORSHIP_LOCK") {
      await pauseChurchActiveRaidsForWorshipLock(raid.churchId, now);
      continue;
    }
    if (raid.roundDeadlineAt && raid.roundDeadlineAt.getTime() <= now.getTime()) {
      await resolveRaidRound(raid.id, raid.currentRound, now);
    }
  }
}

export async function rehydrateActiveRaidsOnBoot(): Promise<number> {
  const store = getRaidStore();
  if (store.rehydrated) {
    return store.runtimes.size;
  }
  store.rehydrated = true;

  const activeOrPaused = await db
    .select()
    .from(schema.raids)
    .where(inArray(schema.raids.status, ["ACTIVE", "PAUSED_WORSHIP"]));

  for (const raid of activeOrPaused) {
    await ensureRaidRuntime(raid);
  }

  ensureRaidTickerStarted();
  return store.runtimes.size;
}

export async function pauseChurchActiveRaidsForWorshipLock(
  churchId: string,
  now: Date = new Date(),
): Promise<number> {
  const activeRows = await db
    .select()
    .from(schema.raids)
    .where(
      and(
        eq(schema.raids.churchId, churchId),
        eq(schema.raids.status, "ACTIVE"),
      ),
    );

  if (activeRows.length === 0) return 0;

  let pausedCount = 0;

  for (const row of activeRows) {
    const runtime = await ensureRaidRuntime(row);
    const remaining = row.roundDeadlineAt
      ? Math.max(1_000, row.roundDeadlineAt.getTime() - now.getTime())
      : BALANCE.RAID_ROUND_TIMER_MS;
    runtime.pausedRemainingMs = remaining;

    const [updated] = await db
      .update(schema.raids)
      .set({
        status: "PAUSED_WORSHIP",
        roundDeadlineAt: null,
      })
      .where(
        and(
          eq(schema.raids.id, row.id),
          eq(schema.raids.status, "ACTIVE"),
        ),
      )
      .returning();

    if (updated) {
      pausedCount++;
      const snapshot = await getRaidSnapshot(row.id);
      getBroadcaster().publish(`raid:${row.id}`, {
        event: "raid_paused_worship",
        data: snapshot ?? {
          raidId: row.id,
          status: "PAUSED_WORSHIP",
          currentRound: updated.currentRound,
        },
      });
    }
  }

  return pausedCount;
}

export async function resumeChurchPausedRaids(
  churchId: string,
  now: Date = new Date(),
): Promise<number> {
  const pausedRows = await db
    .select()
    .from(schema.raids)
    .where(
      and(
        eq(schema.raids.churchId, churchId),
        eq(schema.raids.status, "PAUSED_WORSHIP"),
      ),
    );

  if (pausedRows.length === 0) return 0;

  let resumedCount = 0;
  for (const row of pausedRows) {
    const runtime = await ensureRaidRuntime(row);
    const remainingMs = runtime.pausedRemainingMs ?? BALANCE.RAID_ROUND_TIMER_MS;
    runtime.pausedRemainingMs = null;
    const nextDeadline = new Date(now.getTime() + remainingMs);
    runtime.roundStartedAtMs = nextDeadline.getTime() - BALANCE.RAID_ROUND_TIMER_MS;

    const [updated] = await db
      .update(schema.raids)
      .set({
        status: "ACTIVE",
        roundDeadlineAt: nextDeadline,
      })
      .where(
        and(
          eq(schema.raids.id, row.id),
          eq(schema.raids.status, "PAUSED_WORSHIP"),
        ),
      )
      .returning();

    if (updated) {
      resumedCount++;
      const snapshot = await getRaidSnapshot(row.id);
      getBroadcaster().publish(`raid:${row.id}`, {
        event: "raid_update",
        data: snapshot ?? {
          raidId: row.id,
          status: "ACTIVE",
          currentRound: updated.currentRound,
          roundDeadlineAt: nextDeadline.toISOString(),
        },
      });
    }
  }

  ensureRaidTickerStarted();
  return resumedCount;
}

export interface ClientRaidSnapshot {
  raid: {
    id: string;
    churchId: string;
    bossId: string;
    maxHp: number;
    currentHp: number;
    currentRound: number;
    roundDeadlineAt: string | null;
    status: "LOBBY" | "ACTIVE" | "PAUSED_WORSHIP" | "VICTORY" | "ENDED";
    roomCode: string;
    createdAt: string;
  };
  participantCount: number;
  participants: Array<{
    userId: string;
    currentHp: number;
    maxHp: number;
    isInterceding: boolean;
    combo: number;
  }>;
  currentQuestion: ClientQuestionPayload | null;
  sanctuaryWindow: SanctuaryWindowEvaluation;
}

export async function verifyRaidProjectorToken(
  raidId: string,
  rawToken: string,
): Promise<{ ok: boolean; churchId?: string }> {
  const [raid] = await db
    .select({
      id: schema.raids.id,
      churchId: schema.raids.churchId,
      projectorTokenHash: schema.raids.projectorTokenHash,
      status: schema.raids.status,
      createdAt: schema.raids.createdAt,
    })
    .from(schema.raids)
    .where(eq(schema.raids.id, raidId));

  if (!raid) return { ok: false };
  if (raid.status === "VICTORY" || raid.status === "ENDED") {
    return { ok: false };
  }
  const MAX_PROJECTOR_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
  if (Date.now() - raid.createdAt.getTime() > MAX_PROJECTOR_TOKEN_TTL_MS) {
    return { ok: false };
  }

  const providedHash = hashTokenSha256(rawToken);
  const a = Buffer.from(providedHash, "utf8");
  const b = Buffer.from(raid.projectorTokenHash, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false };
  }

  return { ok: true, churchId: raid.churchId };
}

export async function getRaidSnapshot(
  raidId: string,
  locale: Locale = "th",
  bibleVersion: BibleVersionCode = "TH1971",
): Promise<ClientRaidSnapshot | null> {
  const [raid] = await db
    .select()
    .from(schema.raids)
    .where(eq(schema.raids.id, raidId));
  if (!raid) return null;

  const participantRows = await db
    .select()
    .from(schema.raidParticipants)
    .where(eq(schema.raidParticipants.raidId, raid.id));

  let currentQuestion: ClientQuestionPayload | null = null;
  if (raid.status === "ACTIVE" || raid.status === "PAUSED_WORSHIP") {
    const runtime = await ensureRaidRuntime(raid);
    const q = runtime.questions[(raid.currentRound - 1) % runtime.questions.length];
    if (q) {
      const issuedAtMs = runtime.roundStartedAtMs;
      currentQuestion = prepareClientQuestion(
        q,
        [],
        getStaticBiblePack(bibleVersion),
        locale,
        issuedAtMs,
        raid.currentRound * 997,
      ).payload;
    }
  } else if (raid.status === "LOBBY") {
    await ensureRaidRuntime(raid);
  }

  const sanctuaryWindow = await getChurchSanctuaryWindow(raid.churchId);

  return {
    raid: {
      id: raid.id,
      churchId: raid.churchId,
      bossId: raid.bossId,
      maxHp: raid.maxHp,
      currentHp: raid.currentHp,
      currentRound: raid.currentRound,
      roundDeadlineAt: raid.roundDeadlineAt?.toISOString() ?? null,
      status: raid.status,
      roomCode: raid.roomCode,
      createdAt: raid.createdAt.toISOString(),
    },
    participantCount: participantRows.length,
    participants: participantRows.map((p) => ({
      userId: p.userId,
      currentHp: p.currentHp,
      maxHp: p.maxHp,
      isInterceding: p.isInterceding,
      combo: p.combo,
    })),
    currentQuestion,
    sanctuaryWindow,
  };
}

export async function listChurchRaids(churchId: string) {
  const rows = await db
    .select({
      id: schema.raids.id,
      churchId: schema.raids.churchId,
      bossId: schema.raids.bossId,
      maxHp: schema.raids.maxHp,
      currentHp: schema.raids.currentHp,
      currentRound: schema.raids.currentRound,
      roundDeadlineAt: schema.raids.roundDeadlineAt,
      status: schema.raids.status,
      roomCode: schema.raids.roomCode,
      createdAt: schema.raids.createdAt,
    })
    .from(schema.raids)
    .where(eq(schema.raids.churchId, churchId))
    .orderBy(desc(schema.raids.createdAt))
    .limit(20);
  return rows;
}

export async function createRaid(
  leader: DbUserRecord,
  bossId: BossId = "goliath_of_doubt",
): Promise<
  | {
      ok: true;
      data: {
        raid: ClientRaidSnapshot["raid"];
        projectorToken: string;
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const win = await getChurchSanctuaryWindow(leader.churchId);
  if (win.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Cannot launch Raid during WORSHIP_LOCK.",
    };
  }

  const questions = await loadRaidQuestionsForChurch(leader.churchId);
  if (questions.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "NO_APPROVED_QUESTIONS",
      error: "At least 1 APPROVED QUIZ_CLASH question is required to start a Raid.",
    };
  }

  const rawProjectorToken = randomBytes(24).toString("hex");
  const projectorTokenHash = hashTokenSha256(rawProjectorToken);
  const roomCode = generateRoomCode();

  const [created] = await db
    .insert(schema.raids)
    .values({
      churchId: leader.churchId,
      bossId,
      maxHp: 0,
      currentHp: 0,
      currentRound: 1,
      roundDeadlineAt: null,
      status: "LOBBY",
      roomCode,
      projectorTokenHash,
    })
    .returning();

  if (!created) {
    throw new Error("Failed to create raid");
  }

  const store = getRaidStore();
  store.runtimes.set(created.id, {
    raidId: created.id,
    churchId: created.churchId,
    questions,
    submissionsByRound: new Map(),
    roundStartedAtMs: Date.now(),
    pausedRemainingMs: null,
  });
  ensureRaidTickerStarted();

  return {
    ok: true,
    data: {
      raid: {
        id: created.id,
        churchId: created.churchId,
        bossId: created.bossId,
        maxHp: created.maxHp,
        currentHp: created.currentHp,
        currentRound: created.currentRound,
        roundDeadlineAt: created.roundDeadlineAt?.toISOString() ?? null,
        status: created.status,
        roomCode: created.roomCode,
        createdAt: created.createdAt.toISOString(),
      },
      projectorToken: rawProjectorToken,
    },
  };
}

export async function joinRaid(
  raidId: string,
  user: DbUserRecord,
  now: Date = new Date(),
): Promise<
  | { ok: true; data: ClientRaidSnapshot }
  | { ok: false; status: number; code: string; error: string }
> {
  const win = await getChurchSanctuaryWindow(user.churchId, now);
  if (win.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; Raid is paused.",
    };
  }
  if (win.status !== "SANCTUARY_OPEN") {
    return {
      ok: false,
      status: 409,
      code: "SANCTUARY_CLOSED",
      error: "Sunday Raid is only open during SANCTUARY_OPEN hours.",
    };
  }

  const weekKey = weekKeyBkk(now);

  const txOutcome = await db.transaction(async (tx) => {
    const [raid] = await tx
      .select()
      .from(schema.raids)
      .where(
        and(
          eq(schema.raids.id, raidId),
          eq(schema.raids.churchId, user.churchId),
        ),
      )
      .for("update");

    if (!raid) {
      return {
        ok: false as const,
        status: 404,
        code: "RAID_NOT_FOUND",
        error: "Raid not found",
      };
    }

    if (raid.status !== "LOBBY" && raid.status !== "ACTIVE") {
      return {
        ok: false as const,
        status: raid.status === "PAUSED_WORSHIP" ? 423 : 409,
        code: `RAID_${raid.status}`,
        error: `Cannot join Raid in status ${raid.status}`,
      };
    }

    const [existingParticipant] = await tx
      .select()
      .from(schema.raidParticipants)
      .where(
        and(
          eq(schema.raidParticipants.raidId, raid.id),
          eq(schema.raidParticipants.userId, user.id),
        ),
      );

    if (existingParticipant) {
      return { ok: true as const, raidId: raid.id, newlyJoined: false };
    }

    const blessings = await tx
      .select({ id: schema.elderBlessings.id })
      .from(schema.elderBlessings)
      .where(
        and(
          eq(schema.elderBlessings.userId, user.id),
          eq(schema.elderBlessings.weekKey, weekKey),
        ),
      );
    const maxPlayerHp =
      BALANCE.HERO_BASE_HP +
      (blessings.length > 0 ? BALANCE.ELDER_BLESSING_RAID_HP_BONUS : 0);

    await tx.insert(schema.raidParticipants).values({
      raidId: raid.id,
      userId: user.id,
      currentHp: maxPlayerHp,
      maxHp: maxPlayerHp,
      isInterceding: false,
      combo: 0,
      joinedAt: now,
    });

    const nextMaxHp = raid.maxHp + BALANCE.RAID_HP_PER_PLAYER;
    const nextCurrentHp = raid.currentHp + BALANCE.RAID_HP_PER_PLAYER;
    const nextStatus = "ACTIVE" as const;
    const nextDeadline =
      raid.status === "LOBBY" || !raid.roundDeadlineAt
        ? new Date(now.getTime() + BALANCE.RAID_ROUND_TIMER_MS)
        : raid.roundDeadlineAt;

    await tx
      .update(schema.raids)
      .set({
        maxHp: nextMaxHp,
        currentHp: nextCurrentHp,
        status: nextStatus,
        roundDeadlineAt: nextDeadline,
      })
      .where(eq(schema.raids.id, raid.id));

    await tx.insert(schema.telemetryEvents).values({
      churchId: user.churchId,
      userId: user.id,
      eventName: "raid_joined",
      propsJson: sanitizeTelemetryProps({
        raidId: raid.id,
        round: raid.currentRound,
        latecomer: raid.currentRound > 1 || raid.status === "ACTIVE",
      }),
    });

    return { ok: true as const, raidId: raid.id, newlyJoined: true };
  });

  if (!txOutcome.ok) return txOutcome;

  const snapshot = await getRaidSnapshot(
    txOutcome.raidId,
    user.preferredLocale,
    user.preferredBibleVersion,
  );
  if (!snapshot) {
    return {
      ok: false,
      status: 404,
      code: "RAID_NOT_FOUND",
      error: "Raid not found",
    };
  }

  if (txOutcome.newlyJoined) {
    const runtime = getRaidStore().runtimes.get(snapshot.raid.id);
    if (runtime && snapshot.raid.roundDeadlineAt && runtime.pausedRemainingMs === null) {
      runtime.roundStartedAtMs =
        new Date(snapshot.raid.roundDeadlineAt).getTime() - BALANCE.RAID_ROUND_TIMER_MS;
    }
    getBroadcaster().publish(`raid:${snapshot.raid.id}`, {
      event: "raid_update",
      data: snapshot,
    });
  }

  return { ok: true, data: snapshot };
}

export async function resolveRaidRound(
  raidId: string,
  expectedRound?: number,
  now: Date = new Date(),
): Promise<RaidStepResult | null> {
  const store = getRaidStore();
  const lockKey = expectedRound !== undefined ? `${raidId}:${expectedRound}` : null;
  if (lockKey) {
    if (store.resolvingRounds.has(lockKey)) {
      return null;
    }
    store.resolvingRounds.add(lockKey);
  }

  try {
    const txOutcome = await db.transaction(async (tx) => {
      const [raid] = await tx
        .select()
        .from(schema.raids)
        .where(eq(schema.raids.id, raidId))
        .for("update");

      if (
        !raid ||
        raid.status !== "ACTIVE" ||
        (expectedRound !== undefined && raid.currentRound !== expectedRound)
      ) {
        return null;
      }

      const runtime = await ensureRaidRuntime(raid);
      const participants = await tx
        .select()
        .from(schema.raidParticipants)
        .where(eq(schema.raidParticipants.raidId, raid.id));

      if (participants.length === 0) {
        return null;
      }

      const userIds = participants.map((p) => p.userId);
      const participantUsers = await tx
        .select()
        .from(schema.users)
        .where(inArray(schema.users.id, userIds));
      const userMap = new Map(participantUsers.map((u) => [u.id, u]));

      const weekKey = weekKeyBkk(now);
      const blessingRows = await tx
        .select({ userId: schema.elderBlessings.userId })
        .from(schema.elderBlessings)
        .where(
          and(
            inArray(schema.elderBlessings.userId, userIds),
            eq(schema.elderBlessings.weekKey, weekKey),
          ),
        );
      const blessedSet = new Set(blessingRows.map((b) => b.userId));

      const [island] = await tx
        .select()
        .from(schema.islands)
        .where(eq(schema.islands.churchId, raid.churchId));

      let upperRoomBonusPct = 0;
      let amphitheaterBonusPct = 0;
      if (island) {
        const landmarks = await tx
          .select({ mergedInto: schema.islandTiles.mergedInto })
          .from(schema.islandTiles)
          .where(eq(schema.islandTiles.islandId, island.id));
        for (const lm of landmarks) {
          if (lm.mergedInto === "upper_room") upperRoomBonusPct += 5;
          if (lm.mergedInto === "sanctuary_amphitheater") amphitheaterBonusPct += 10;
        }
      }

      const participantStates: RaidParticipantState[] = participants.map((p) => {
        const u = userMap.get(p.userId);
        return {
          userId: p.userId,
          heroId: u?.activeHeroId ?? "worshipper",
          currentHp: p.currentHp,
          maxHp: p.maxHp,
          isInterceding: p.isInterceding,
          combo: p.combo,
          hasSwordCarrier: Boolean(
            u?.swordCarrierUntil && u.swordCarrierUntil.getTime() > now.getTime(),
          ),
          hasElderBlessing: blessedSet.has(p.userId),
        };
      });

      const roundMap = runtime.submissionsByRound.get(raid.currentRound);
      const submissions = roundMap ? Array.from(roundMap.values()) : [];

      const roundQ =
        runtime.questions[(raid.currentRound - 1) % runtime.questions.length];

      const stepResult = computeRaidRoundOutcome({
        bossId: raid.bossId as BossId,
        round: raid.currentRound,
        bossCurrentHp: raid.currentHp,
        bossMaxHp: raid.maxHp,
        participants: participantStates,
        submissions,
        correctIndex: roundQ?.correctIndex ?? 0,
        upperRoomBonusPct,
        amphitheaterBonusPct,
      });

      for (const nextP of stepResult.nextParticipants) {
        await tx
          .update(schema.raidParticipants)
          .set({
            currentHp: nextP.currentHp,
            isInterceding: nextP.isInterceding,
            combo: nextP.combo,
          })
          .where(
            and(
              eq(schema.raidParticipants.raidId, raid.id),
              eq(schema.raidParticipants.userId, nextP.userId),
            ),
          );
      }

      const nextStatus =
        stepResult.outcome === "ONGOING" ? "ACTIVE" : stepResult.outcome;
      const nextDeadline =
        stepResult.outcome === "ONGOING"
          ? new Date(now.getTime() + BALANCE.RAID_ROUND_TIMER_MS)
          : null;

      await tx
        .update(schema.raids)
        .set({
          currentHp: stepResult.nextBossHp,
          currentRound: stepResult.nextRound,
          status: nextStatus,
          roundDeadlineAt: nextDeadline,
        })
        .where(eq(schema.raids.id, raid.id));

      if (stepResult.outcome !== "ONGOING") {
        await tx.insert(schema.telemetryEvents).values({
          churchId: raid.churchId,
          userId: null,
          eventName: "raid_completed",
          propsJson: sanitizeTelemetryProps({
            raidId: raid.id,
            outcome: stepResult.outcome,
            roundsPlayed: raid.currentRound,
            participantCount: participants.length,
          }),
        });
      }

      return {
        stepResult,
        churchId: raid.churchId,
        resolvedRound: raid.currentRound,
        runtime,
      };
    });

    if (!txOutcome) return null;

    txOutcome.runtime.submissionsByRound.delete(txOutcome.resolvedRound);
    txOutcome.runtime.roundStartedAtMs = now.getTime();
    if (txOutcome.stepResult.outcome !== "ONGOING") {
      store.runtimes.delete(raidId);
    }

    const snapshot = await getRaidSnapshot(raidId);
    if (snapshot) {
      getBroadcaster().publish(`raid:${raidId}`, {
        event: "raid_round_resolved",
        data: {
          resolution: txOutcome.stepResult,
          snapshot,
        },
      });
    }

    return txOutcome.stepResult;
  } finally {
    if (lockKey) {
      store.resolvingRounds.delete(lockKey);
    }
  }
}

export async function submitRaidRoundAction(
  raidId: string,
  user: DbUserRecord,
  input: {
    choiceIndex: number | null;
    cardId?: CardId;
  },
  now: Date = new Date(),
): Promise<
  | {
      ok: true;
      data: {
        raid: ClientRaidSnapshot["raid"];
        participantCount: number;
        roundResolution: RaidStepResult | null;
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const win = await getChurchSanctuaryWindow(user.churchId, now);
  if (win.status === "WORSHIP_LOCK") {
    await pauseChurchActiveRaidsForWorshipLock(user.churchId, now);
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; Raid is paused.",
    };
  }

  const [raid] = await db
    .select()
    .from(schema.raids)
    .where(
      and(
        eq(schema.raids.id, raidId),
        eq(schema.raids.churchId, user.churchId),
      ),
    );

  if (!raid) {
    return {
      ok: false,
      status: 404,
      code: "RAID_NOT_FOUND",
      error: "Raid not found",
    };
  }

  if (raid.status === "PAUSED_WORSHIP") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Raid is paused for Worship Lock.",
    };
  }

  if (raid.status !== "ACTIVE") {
    return {
      ok: false,
      status: 409,
      code: `RAID_${raid.status}`,
      error: `Raid is not active (${raid.status})`,
    };
  }

  const [participant] = await db
    .select()
    .from(schema.raidParticipants)
    .where(
      and(
        eq(schema.raidParticipants.raidId, raid.id),
        eq(schema.raidParticipants.userId, user.id),
      ),
    );

  if (!participant) {
    return {
      ok: false,
      status: 403,
      code: "NOT_RAID_PARTICIPANT",
      error: "Join the Raid before submitting round actions.",
    };
  }

  const runtime = await ensureRaidRuntime(raid);
  const targetRound = raid.currentRound;
  let roundMap = runtime.submissionsByRound.get(targetRound);
  if (!roundMap) {
    roundMap = new Map();
    runtime.submissionsByRound.set(targetRound, roundMap);
  }

  if (roundMap.has(user.id)) {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_SUBMITTED_ROUND",
      error: "You already submitted an action for this round.",
    };
  }

  let cardDamage = participant.isInterceding ? 2 : 8;
  let teamHeal = user.activeHeroId === "intercessor" ? 3 : 2;
  if (input.cardId) {
    const [ownedCard] = await db
      .select()
      .from(schema.userCards)
      .where(
        and(
          eq(schema.userCards.userId, user.id),
          eq(schema.userCards.cardId, input.cardId),
        ),
      );
    if (!ownedCard) {
      return {
        ok: false,
        status: 403,
        code: "CARD_NOT_OWNED",
        error: "You do not own the selected card.",
      };
    }
    const cardDef = cardsCatalog.find((c) => c.id === input.cardId);
    if (cardDef) {
      cardDamage = ownedCard.isAwakened ? cardDef.awakenedAtk : cardDef.baseAtk;
      teamHeal =
        cardDef.keyword === "Heal"
          ? ownedCard.isAwakened
            ? 4
            : 3
          : user.activeHeroId === "intercessor"
            ? 3
            : 2;
    }
  }

  roundMap.set(user.id, {
    userId: user.id,
    choiceIndex: input.choiceIndex,
    elapsedMs: Math.max(0, now.getTime() - runtime.roundStartedAtMs),
    cardDamage,
    teamHeal,
  });

  const allParticipants = await db
    .select({ id: schema.raidParticipants.id })
    .from(schema.raidParticipants)
    .where(eq(schema.raidParticipants.raidId, raid.id));

  let roundResolution: RaidStepResult | null = null;
  if (roundMap.size >= allParticipants.length) {
    roundResolution = await resolveRaidRound(raid.id, targetRound, now);
  }

  const snapshot = await getRaidSnapshot(
    raid.id,
    user.preferredLocale,
    user.preferredBibleVersion,
  );
  if (!snapshot) {
    return {
      ok: false,
      status: 404,
      code: "RAID_NOT_FOUND",
      error: "Raid not found",
    };
  }

  return {
    ok: true,
    data: {
      raid: snapshot.raid,
      participantCount: snapshot.participantCount,
      roundResolution,
    },
  };
}
