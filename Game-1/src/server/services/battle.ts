import { randomInt } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { emitTelemetry, sanitizeTelemetryProps } from "@/server/services/telemetry";
import {
  getChurchSanctuaryWindow,
  getStaticBiblePack,
} from "@/server/services/cipher";
import { BALANCE } from "@/content/balance";
import { createMatchState, step } from "@/domain/battle/engine";
import { refundLampOil, resolveDailyLampOil, spendLampOil } from "@/domain/economy/lamp-oil";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import { prepareClientQuestion, selectMatchQuestions } from "@/domain/quiz/engine";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";
import type {
  BattleAction,
  BattleDomainEvent,
  BattleMode,
  BattleState,
  BookId,
  BossId,
  CardId,
  ClientQuestionPayload,
  MatchStatus,
  PlayerLaneInit,
  PlayerSide,
  QuestionRecord,
  SanctuaryWindowEvaluation,
  ScriptureRef,
} from "@/domain/shared/types";

const MAX_OPTIMISTIC_RETRIES = 8;
const MATCH_WIN_SHARDS = 3;
const MATCH_PARTICIPATION_SHARDS = 1;
const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface ClientBattleSnapshot {
  matchId: string;
  churchId: string;
  mode: BattleMode;
  roomCode: string | null;
  version: number;
  status: MatchStatus;
  turn: number;
  actorSide: PlayerSide | null;
  state: Omit<BattleState, "quizQuestions">;
  currentQuestion: ClientQuestionPayload | null;
  postMatchStudyList: Array<{ scriptureRef: ScriptureRef; formattedRef: string }>;
  sanctuaryWindow: SanctuaryWindowEvaluation;
}

export type BattleServiceResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; error: string };

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += ROOM_CHARS[randomInt(ROOM_CHARS.length)] ?? "A";
  }
  return code;
}

function getActorSide(state: BattleState, userId: string): PlayerSide | null {
  if (state.players.P1.userId === userId) return "P1";
  if (state.players.P2?.userId === userId) return "P2";
  return null;
}

export function buildClientBattleSnapshot(
  matchRow: typeof schema.battleMatches.$inferSelect,
  state: BattleState,
  viewer: DbUserRecord,
  sanctuaryWindow: SanctuaryWindowEvaluation,
): ClientBattleSnapshot {
  const actorSide = getActorSide(state, viewer.id);
  const actorLane =
    actorSide === "P2" ? state.players.P2 : state.players.P1;
  const pack = getStaticBiblePack(viewer.preferredBibleVersion);

  let currentQuestion: ClientQuestionPayload | null = null;
  const isQuizPhase =
    state.phase === "QUIZ_CLASH" || state.pausedFromPhase === "QUIZ_CLASH";
  if (isQuizPhase && actorLane) {
    const q = state.quizQuestions[state.currentQuizIndex];
    if (q) {
      currentQuestion = prepareClientQuestion(
        q,
        actorLane.activeQuizBuffs,
        pack,
        viewer.preferredLocale,
        state.phaseIssuedAtMs,
        state.rngState,
      ).payload;
    }
  }

  const postMatchStudyList =
    state.phase === "FINISHED" && actorLane
      ? actorLane.missedReferences.map((scriptureRef) => ({
          scriptureRef,
          formattedRef: formatScriptureRef(scriptureRef, pack),
        }))
      : [];

  const { quizQuestions: _strippedQuestions, ...rawClientState } = state;
  void _strippedQuestions;

  const redactOpponentLane = (lane: BattleState["players"]["P2"]) => {
    if (!lane) return null;
    return {
      ...lane,
      hand: [],
      deck: [],
      activeQuizBuffs: [],
      pendingQuizBuffs: [],
      ...(state.phase === "QUIZ_CLASH"
        ? { lastQuizResult: null, missedReferences: [] }
        : {}),
    };
  };

  const clientState: Omit<BattleState, "quizQuestions"> = {
    ...rawClientState,
    rngState: 0,
    players: {
      P1:
        actorSide === "P2"
          ? (redactOpponentLane(rawClientState.players.P1) ?? rawClientState.players.P1)
          : rawClientState.players.P1,
      P2:
        actorSide === "P1"
          ? redactOpponentLane(rawClientState.players.P2)
          : rawClientState.players.P2,
    },
  };

  return {
    matchId: matchRow.id,
    churchId: matchRow.churchId,
    mode: matchRow.mode,
    roomCode: matchRow.roomCode,
    version: matchRow.version,
    status: matchRow.status,
    turn: matchRow.turn,
    actorSide,
    state: clientState,
    currentQuestion,
    postMatchStudyList,
    sanctuaryWindow,
  };
}

async function buildPlayerLaneInit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  user: DbUserRecord,
  nowMs: number,
): Promise<PlayerLaneInit> {
  const cards = await tx
    .select()
    .from(schema.userCards)
    .where(eq(schema.userCards.userId, user.id));

  const slotted = cards
    .filter((c) => c.deckSlot !== null)
    .sort((a, b) => (a.deckSlot ?? 99) - (b.deckSlot ?? 99))
    .map((c) => c.cardId as CardId);

  const fallback = cards.slice(0, BALANCE.DECK_SIZE).map((c) => c.cardId as CardId);
  const deckCardIds = slotted.length === BALANCE.DECK_SIZE ? slotted : fallback;
  const awakenedCardIds = cards
    .filter((c) => c.isAwakened)
    .map((c) => c.cardId as CardId);

  return {
    userId: user.id,
    heroId: user.activeHeroId,
    deckCardIds,
    awakenedCardIds,
    hasSwordCarrier: Boolean(
      user.swordCarrierUntil && user.swordCarrierUntil.getTime() > nowMs,
    ),
  };
}

async function selectAndRecordMatchQuestions(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  churchId: string,
  userIds: readonly string[],
  nowUtc: Date,
  initialSeed: number,
): Promise<{ selected: QuestionRecord[]; nextRngState: number } | null> {
  const weekKey = weekKeyBkk(nowUtc);

  const [activeFocus] = await tx
    .select()
    .from(schema.weeklyFocus)
    .where(
      and(
        eq(schema.weeklyFocus.churchId, churchId),
        eq(schema.weeklyFocus.isActive, true),
      ),
    );

  const dbQuestions = await tx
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

  const seenRows =
    userIds.length > 0
      ? await tx
          .select()
          .from(schema.userSeenQuestions)
          .where(
            and(
              inArray(schema.userSeenQuestions.userId, [...userIds]),
              eq(schema.userSeenQuestions.weekKey, weekKey),
            ),
          )
      : [];

  const seenTimestamps = new Map<string, number>();
  for (const row of seenRows) {
    const ts = row.seenAt.getTime();
    const prev = seenTimestamps.get(row.questionId) ?? 0;
    if (ts > prev) {
      seenTimestamps.set(row.questionId, ts);
    }
  }

  const picked = selectMatchQuestions({
    pool,
    activeFocusId: activeFocus?.id ?? null,
    seenTimestamps,
    count: BALANCE.QUIZ_TURNS.length,
    rngState: initialSeed,
  });

  if (picked.selected.length < BALANCE.QUIZ_TURNS.length) {
    return null;
  }

  for (const uid of userIds) {
    for (const q of picked.selected) {
      await tx
        .insert(schema.userSeenQuestions)
        .values({
          userId: uid,
          questionId: q.id,
          weekKey,
          seenAt: nowUtc,
        })
        .onConflictDoUpdate({
          target: [
            schema.userSeenQuestions.userId,
            schema.userSeenQuestions.questionId,
            schema.userSeenQuestions.weekKey,
          ],
          set: { seenAt: nowUtc },
        });
    }
  }

  return picked;
}

export async function listUserBattles(user: DbUserRecord) {
  const rows = await db
    .select()
    .from(schema.battleMatches)
    .where(eq(schema.battleMatches.churchId, user.churchId))
    .orderBy(desc(schema.battleMatches.updatedAt))
    .limit(50);

  return rows
    .filter((row) => {
      const st = row.stateJson as unknown as BattleState;
      return getActorSide(st, user.id) !== null;
    })
    .map((row) => {
      const st = row.stateJson as unknown as BattleState;
      return {
        id: row.id,
        mode: row.mode,
        roomCode: row.roomCode,
        status: row.status,
        turn: row.turn,
        bossId: st.bossId,
        winnerSide: st.winnerSide,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
}

export async function createOrJoinBattle(
  user: DbUserRecord,
  input: { mode: BattleMode; bossId?: BossId; roomCode?: string },
  nowMs: number = Date.now(),
): Promise<BattleServiceResult<ClientBattleSnapshot>> {
  const nowUtc = new Date(nowMs);
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);
  if (sanctuaryWindow.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; battles are paused until service ends.",
    };
  }

  const trimmedRoomCode = input.roomCode?.trim().toUpperCase();

  if (trimmedRoomCode) {
    const result = await db.transaction(async (tx) => {
      const [matchRow] = await tx
        .select()
        .from(schema.battleMatches)
        .where(
          and(
            eq(schema.battleMatches.churchId, user.churchId),
            eq(schema.battleMatches.roomCode, trimmedRoomCode),
            eq(schema.battleMatches.status, "ACTIVE"),
          ),
        )
        .for("update");

      if (!matchRow) {
        return {
          ok: false as const,
          status: 404,
          code: "ROOM_NOT_FOUND",
          error: "Active battle room not found",
        };
      }

      const prevState = matchRow.stateJson as unknown as BattleState;
      if (prevState.mode === "PVE") {
        return {
          ok: false as const,
          status: 400,
          code: "INVALID_JOIN_MODE",
          error: "Cannot join a solo PvE match",
        };
      }
      if (prevState.players.P1.userId === user.id || prevState.players.P2 !== null) {
        return {
          ok: false as const,
          status: 409,
          code: "ROOM_FULL_OR_ALREADY_JOINED",
          error: "Battle room is already full",
        };
      }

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

      const daily = resolveDailyLampOil(
        {
          lampOil: lockedUser.lampOil,
          lastOilResetDate: lockedUser.lastOilResetDate,
          lastActiveDate: lockedUser.lastActiveDate,
        },
        nowUtc,
      );
      const oilSpend = spendLampOil(daily.lampOil, matchRow.mode);
      if (!oilSpend.ok) {
        return {
          ok: false as const,
          status: 409,
          code: "NO_LAMP_OIL",
          error: "Out of daily Lamp Oil; try Friendly Sparring during Sabbath Rest.",
        };
      }

      const [p1User] = await tx
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, prevState.players.P1.userId));
      if (!p1User) {
        return {
          ok: false as const,
          status: 404,
          code: "HOST_NOT_FOUND",
          error: "Room creator no longer exists",
        };
      }

      const p1Init = await buildPlayerLaneInit(tx, p1User, nowMs);
      const p2Init = await buildPlayerLaneInit(tx, lockedUser, nowMs);
      const picked = await selectAndRecordMatchQuestions(
        tx,
        user.churchId,
        [p1User.id, lockedUser.id],
        nowUtc,
        randomInt(1, 0x7fffffff),
      );
      if (!picked) {
        return {
          ok: false as const,
          status: 400,
          code: "INSUFFICIENT_APPROVED_QUESTIONS",
          error: "At least 3 APPROVED quiz questions are required",
        };
      }

      const nextState = createMatchState({
        mode: matchRow.mode,
        bossId: prevState.bossId,
        p1: p1Init,
        p2: p2Init,
        quizQuestions: picked.selected,
        nowMs,
        initialSeed: picked.nextRngState,
      });

      const [updatedMatch] = await tx
        .update(schema.battleMatches)
        .set({
          stateJson: nextState as unknown as Record<string, unknown>,
          turn: nextState.turn,
          version: matchRow.version + 1,
          updatedAt: nowUtc,
        })
        .where(eq(schema.battleMatches.id, matchRow.id))
        .returning();

      if (!updatedMatch) {
        return {
          ok: false as const,
          status: 409,
          code: "JOIN_CONFLICT",
          error: "Failed to join battle room",
        };
      }

      await tx
        .update(schema.users)
        .set({
          lampOil: oilSpend.nextOil,
          lastOilResetDate: daily.resetDateBkk,
          lastActiveDate: daily.activeDateBkk,
        })
        .where(eq(schema.users.id, lockedUser.id));

      return {
        ok: true as const,
        matchRow: updatedMatch,
        state: nextState,
        user: {
          ...lockedUser,
          lampOil: oilSpend.nextOil,
          lastOilResetDate: daily.resetDateBkk,
          lastActiveDate: daily.activeDateBkk,
        },
      };
    });

    if (!result.ok) return result;

    await emitTelemetry({
      churchId: user.churchId,
      userId: user.id,
      eventName: "battle_started",
      props: {
        matchId: result.matchRow.id,
        mode: result.matchRow.mode,
        role: "P2",
      },
    });

    getBroadcaster().publish(`battle:${result.matchRow.id}`, {
      event: "battle_update",
      data: {
        matchId: result.matchRow.id,
        version: result.matchRow.version,
        status: result.matchRow.status,
        turn: result.matchRow.turn,
        phase: result.state.phase,
      },
    });

    return {
      ok: true,
      status: 200,
      data: buildClientBattleSnapshot(
        result.matchRow,
        result.state,
        result.user,
        sanctuaryWindow,
      ),
    };
  }

  const bossId: BossId = input.bossId ?? "goliath_of_doubt";
  const createdResult = await db.transaction(async (tx) => {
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

    const daily = resolveDailyLampOil(
      {
        lampOil: lockedUser.lampOil,
        lastOilResetDate: lockedUser.lastOilResetDate,
        lastActiveDate: lockedUser.lastActiveDate,
      },
      nowUtc,
    );
    const oilSpend = spendLampOil(daily.lampOil, input.mode);
    if (!oilSpend.ok) {
      return {
        ok: false as const,
        status: 409,
        code: "NO_LAMP_OIL",
        error: "Out of daily Lamp Oil; try Friendly Sparring during Sabbath Rest.",
      };
    }

    const p1Init = await buildPlayerLaneInit(tx, lockedUser, nowMs);
    const picked = await selectAndRecordMatchQuestions(
      tx,
      user.churchId,
      [lockedUser.id],
      nowUtc,
      randomInt(1, 0x7fffffff),
    );
    if (!picked) {
      return {
        ok: false as const,
        status: 400,
        code: "INSUFFICIENT_APPROVED_QUESTIONS",
        error: "At least 3 APPROVED quiz questions are required",
      };
    }

    const state = createMatchState({
      mode: input.mode,
      bossId,
      p1: p1Init,
      quizQuestions: picked.selected,
      nowMs,
      initialSeed: picked.nextRngState,
    });

    const roomCode = input.mode === "PVE" ? null : generateRoomCode();
    const [matchRow] = await tx
      .insert(schema.battleMatches)
      .values({
        churchId: user.churchId,
        mode: input.mode,
        roomCode,
        version: 1,
        stateJson: state as unknown as Record<string, unknown>,
        turn: state.turn,
        status: "ACTIVE",
      })
      .returning();

    if (!matchRow) {
      return {
        ok: false as const,
        status: 500,
        code: "MATCH_CREATE_FAILED",
        error: "Failed to insert battle match",
      };
    }

    await tx
      .update(schema.users)
      .set({
        lampOil: oilSpend.nextOil,
        lastOilResetDate: daily.resetDateBkk,
        lastActiveDate: daily.activeDateBkk,
      })
      .where(eq(schema.users.id, lockedUser.id));

    return {
      ok: true as const,
      matchRow,
      state,
      user: {
        ...lockedUser,
        lampOil: oilSpend.nextOil,
        lastOilResetDate: daily.resetDateBkk,
        lastActiveDate: daily.activeDateBkk,
      },
    };
  });

  if (!createdResult.ok) return createdResult;

  await emitTelemetry({
    churchId: user.churchId,
    userId: user.id,
    eventName: "battle_started",
    props: {
      matchId: createdResult.matchRow.id,
      mode: createdResult.matchRow.mode,
      bossId,
      role: "P1",
    },
  });

  return {
    ok: true,
    status: 201,
    data: buildClientBattleSnapshot(
      createdResult.matchRow,
      createdResult.state,
      createdResult.user,
      sanctuaryWindow,
    ),
  };
}

async function awardFinishRewardsIfNeeded(
  state: BattleState,
  churchId: string,
  matchId: string,
) {
  const lanes = [state.players.P1, state.players.P2].filter(
    (l): l is NonNullable<typeof l> => l !== null,
  );
  if (state.mode !== "SPARRING") {
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      if (!lane) continue;
      const side: PlayerSide = i === 0 ? "P1" : "P2";
      const won = state.winnerSide === side;
      const shards = won ? MATCH_WIN_SHARDS : MATCH_PARTICIPATION_SHARDS;
      await db
        .update(schema.users)
        .set({
          awakeningShards: sql`${schema.users.awakeningShards} + ${shards}`,
        })
        .where(eq(schema.users.id, lane.userId));
    }
  }

  await emitTelemetry({
    churchId,
    userId: state.players.P1.userId,
    eventName: "battle_completed",
    props: {
      matchId,
      mode: state.mode,
      winnerSide: state.winnerSide,
      turnsPlayed: state.turn,
    },
  });
}

async function runOptimisticBattleStep(
  matchId: string,
  user: DbUserRecord,
  buildAction: ((side: PlayerSide) => BattleAction) | null,
  nowMs: number = Date.now(),
): Promise<BattleServiceResult<ClientBattleSnapshot>> {
  for (let attempt = 0; attempt < MAX_OPTIMISTIC_RETRIES; attempt++) {
    const [matchRow] = await db
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, matchId));

    if (!matchRow) {
      return {
        ok: false,
        status: 404,
        code: "MATCH_NOT_FOUND",
        error: "Battle match not found",
      };
    }

    const currentState = matchRow.stateJson as unknown as BattleState;
    const actorSide = getActorSide(currentState, user.id);
    if (!actorSide) {
      return {
        ok: false,
        status: 403,
        code: "NOT_MATCH_PARTICIPANT",
        error: "You are not a participant in this battle match",
      };
    }

    const windowEval = await getChurchSanctuaryWindow(
      matchRow.churchId,
      new Date(nowMs),
    );

    let nextState = currentState;
    let changed = false;
    const allEvents: BattleDomainEvent[] = [];
    let blockedByWorshipLock = false;

    if (matchRow.status !== "ABANDONED" && nextState.phase !== "FINISHED") {
      if (windowEval.status === "WORSHIP_LOCK") {
        if (nextState.phase !== "PAUSED_WORSHIP") {
          const paused = step(nextState, { type: "PAUSE_FOR_WORSHIP" }, nowMs);
          nextState = paused.nextState;
          allEvents.push(...paused.events);
          changed = true;
        }
        if (buildAction !== null) {
          blockedByWorshipLock = true;
        }
      } else {
        if (nextState.phase === "PAUSED_WORSHIP") {
          const resumed = step(nextState, { type: "RESUME_FROM_WORSHIP" }, nowMs);
          nextState = resumed.nextState;
          allEvents.push(...resumed.events);
          changed = true;
        }

        const waitingForOpponent =
          nextState.mode !== "PVE" && nextState.players.P2 === null;

        if (!waitingForOpponent) {
          const ticked = step(nextState, { type: "TICK" }, nowMs);
          if (ticked.nextState !== nextState || ticked.events.length > 0) {
            nextState = ticked.nextState;
            allEvents.push(...ticked.events);
            changed = true;
          }
        }

        if (buildAction !== null) {
          if (waitingForOpponent) {
            return {
              ok: false,
              status: 409,
              code: "WAITING_FOR_OPPONENT",
              error: "Waiting for a friend to join this room before playing.",
            };
          }
          if (nextState.phase === "FINISHED") {
            return {
              ok: false,
              status: 409,
              code: "MATCH_ALREADY_FINISHED",
              error: "Match has already finished",
            };
          }
          const acted = step(nextState, buildAction(actorSide), nowMs);
          if (acted.nextState !== nextState || acted.events.length > 0) {
            nextState = acted.nextState;
            allEvents.push(...acted.events);
            changed = true;
          }
        }
      }
    } else if (buildAction !== null) {
      return {
        ok: false,
        status: 409,
        code: "MATCH_ALREADY_ENDED",
        error: "Match is no longer active",
      };
    }

    const nextStatus: MatchStatus =
      matchRow.status === "ABANDONED"
        ? "ABANDONED"
        : nextState.phase === "FINISHED"
          ? "FINISHED"
          : nextState.phase === "PAUSED_WORSHIP"
            ? "PAUSED_WORSHIP"
            : "ACTIVE";

    if (!changed && nextStatus === matchRow.status) {
      if (blockedByWorshipLock) {
        return {
          ok: false,
          status: 423,
          code: "WORSHIP_LOCK_ACTIVE",
          error: "Worship in progress; battle is paused until service ends.",
        };
      }
      return {
        ok: true,
        status: 200,
        data: buildClientBattleSnapshot(matchRow, nextState, user, windowEval),
      };
    }

    const winnerUserId =
      nextState.winnerSide === "P1"
        ? nextState.players.P1.userId
        : nextState.winnerSide === "P2"
          ? nextState.players.P2?.userId ?? null
          : null;

    const [updatedRow] = await db
      .update(schema.battleMatches)
      .set({
        stateJson: nextState as unknown as Record<string, unknown>,
        turn: nextState.turn,
        status: nextStatus,
        winnerUserId,
        version: matchRow.version + 1,
        updatedAt: new Date(nowMs),
      })
      .where(
        and(
          eq(schema.battleMatches.id, matchRow.id),
          eq(schema.battleMatches.version, matchRow.version),
        ),
      )
      .returning();

    if (!updatedRow) {
      continue; // Optimistic lock conflict -> retry with latest DB state
    }

    for (const evt of allEvents) {
      if (evt.type === "QUIZ_GRADED") {
        const gradedSide = evt.side ?? actorSide;
        const gradedLane =
          gradedSide === "P2" ? nextState.players.P2 : nextState.players.P1;
        await emitTelemetry({
          churchId: updatedRow.churchId,
          userId: gradedLane?.userId ?? user.id,
          eventName: "quiz_answered",
          props: {
            matchId: updatedRow.id,
            turn: evt.turn,
            ...(evt.detail ?? {}),
          },
        });
      } else if (evt.type === "MATCH_FINISHED" && currentState.phase !== "FINISHED") {
        await awardFinishRewardsIfNeeded(
          nextState,
          updatedRow.churchId,
          updatedRow.id,
        );
      }
    }

    getBroadcaster().publish(`battle:${updatedRow.id}`, {
      event: "battle_update",
      data: {
        matchId: updatedRow.id,
        version: updatedRow.version,
        status: updatedRow.status,
        turn: updatedRow.turn,
        phase: nextState.phase,
      },
    });

    if (blockedByWorshipLock) {
      return {
        ok: false,
        status: 423,
        code: "WORSHIP_LOCK_ACTIVE",
        error: "Worship in progress; battle is paused until service ends.",
      };
    }

    return {
      ok: true,
      status: 200,
      data: buildClientBattleSnapshot(updatedRow, nextState, user, windowEval),
    };
  }

  return {
    ok: false,
    status: 409,
    code: "OPTIMISTIC_LOCK_CONFLICT",
    error: "Concurrent battle update conflict; please retry.",
  };
}

export async function getBattleSnapshotForUser(
  matchId: string,
  user: DbUserRecord,
  nowMs: number = Date.now(),
): Promise<BattleServiceResult<ClientBattleSnapshot>> {
  return runOptimisticBattleStep(matchId, user, null, nowMs);
}

export async function submitBattleAnswer(
  matchId: string,
  user: DbUserRecord,
  choiceIndex: number | null,
  nowMs: number = Date.now(),
): Promise<BattleServiceResult<ClientBattleSnapshot>> {
  return runOptimisticBattleStep(
    matchId,
    user,
    (side) => ({ type: "SUBMIT_ANSWER", side, choiceIndex }),
    nowMs,
  );
}

export async function submitBattleAction(
  matchId: string,
  user: DbUserRecord,
  actionInput:
    | { type: "PLAY_CARD"; cardId: CardId }
    | { type: "USE_HERO_POWER"; targetInstanceId?: string }
    | { type: "TRIGGER_TRANSFORM" }
    | { type: "READY_PHASE" },
  nowMs: number = Date.now(),
): Promise<BattleServiceResult<ClientBattleSnapshot>> {
  return runOptimisticBattleStep(
    matchId,
    user,
    (side) => ({ ...actionInput, side }),
    nowMs,
  );
}

export async function abandonBattleMatch(
  matchId: string,
  user: DbUserRecord,
  nowMs: number = Date.now(),
): Promise<
  BattleServiceResult<{
    matchId: string;
    status: "ABANDONED";
    refundedOil: number;
  }>
> {
  const nowUtc = new Date(nowMs);

  const txResult = await db.transaction(async (tx) => {
    const [matchRow] = await tx
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, matchId))
      .for("update");

    if (!matchRow) {
      return {
        ok: false as const,
        status: 404,
        code: "MATCH_NOT_FOUND",
        error: "Battle match not found",
      };
    }

    const state = matchRow.stateJson as unknown as BattleState;
    const actorSide = getActorSide(state, user.id);
    if (!actorSide) {
      return {
        ok: false as const,
        status: 403,
        code: "NOT_MATCH_PARTICIPANT",
        error: "You are not a participant in this battle match",
      };
    }

    if (matchRow.status === "FINISHED" || matchRow.status === "ABANDONED") {
      return {
        ok: false as const,
        status: 409,
        code: "MATCH_ALREADY_ENDED",
        error: "Match has already ended",
      };
    }

    const windowEval = await getChurchSanctuaryWindow(matchRow.churchId, nowUtc);
    const worshipLocked =
      matchRow.status === "PAUSED_WORSHIP" ||
      state.phase === "PAUSED_WORSHIP" ||
      windowEval.status === "WORSHIP_LOCK";

    await tx
      .update(schema.battleMatches)
      .set({
        status: "ABANDONED",
        version: matchRow.version + 1,
        updatedAt: nowUtc,
      })
      .where(eq(schema.battleMatches.id, matchRow.id));

    let actorRefundedOil = 0;

    if (worshipLocked) {
      const sameDayMatch = dayKeyBkk(matchRow.createdAt) === dayKeyBkk(nowUtc);
      const participantIds = [state.players.P1.userId];
      if (state.players.P2) {
        participantIds.push(state.players.P2.userId);
      }
      participantIds.sort();

      for (const pid of participantIds) {
        const [pUser] = await tx
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, pid))
          .for("update");
        if (!pUser) continue;

        const daily = resolveDailyLampOil(
          {
            lampOil: pUser.lampOil,
            lastOilResetDate: pUser.lastOilResetDate,
            lastActiveDate: pUser.lastActiveDate,
          },
          nowUtc,
        );
        const nextOil = sameDayMatch
          ? refundLampOil(daily.lampOil, matchRow.mode)
          : daily.lampOil;
        const delta = sameDayMatch ? Math.max(0, nextOil - daily.lampOil) : 0;
        if (pid === user.id) {
          actorRefundedOil = delta;
        }
        if (
          nextOil !== pUser.lampOil ||
          daily.resetDateBkk !== pUser.lastOilResetDate ||
          daily.activeDateBkk !== pUser.lastActiveDate
        ) {
          await tx
            .update(schema.users)
            .set({
              lampOil: nextOil,
              lastOilResetDate: daily.resetDateBkk,
              lastActiveDate: daily.activeDateBkk,
            })
            .where(eq(schema.users.id, pid));
        }

        await tx.insert(schema.telemetryEvents).values({
          churchId: matchRow.churchId,
          userId: pid,
          eventName: "battle_abandoned_worship_lock",
          propsJson: sanitizeTelemetryProps({
            matchId: matchRow.id,
            mode: matchRow.mode,
            refundedOil: delta,
          }),
        });
      }
    }

    return {
      ok: true as const,
      churchId: matchRow.churchId,
      matchId: matchRow.id,
      version: matchRow.version + 1,
      refundedOil: actorRefundedOil,
    };
  });

  if (!txResult.ok) return txResult;

  getBroadcaster().publish(`battle:${txResult.matchId}`, {
    event: "battle_abandoned",
    data: {
      matchId: txResult.matchId,
      version: txResult.version,
      status: "ABANDONED",
    },
  });

  return {
    ok: true,
    status: 200,
    data: {
      matchId: txResult.matchId,
      status: "ABANDONED",
      refundedOil: txResult.refundedOil,
    },
  };
}

export async function pauseChurchActiveBattlesForWorshipLock(
  churchId: string,
  now: Date = new Date(),
): Promise<number> {
  const activeRows = await db
    .select()
    .from(schema.battleMatches)
    .where(
      and(
        eq(schema.battleMatches.churchId, churchId),
        eq(schema.battleMatches.status, "ACTIVE"),
      ),
    );

  let pausedCount = 0;
  const nowMs = now.getTime();
  for (const row of activeRows) {
    const state = row.stateJson as unknown as BattleState;
    if (state.phase === "FINISHED" || state.phase === "PAUSED_WORSHIP") continue;
    const paused = step(state, { type: "PAUSE_FOR_WORSHIP" }, nowMs);
    const [updated] = await db
      .update(schema.battleMatches)
      .set({
        stateJson: paused.nextState as unknown as Record<string, unknown>,
        status: "PAUSED_WORSHIP",
        version: row.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.battleMatches.id, row.id),
          eq(schema.battleMatches.version, row.version),
          eq(schema.battleMatches.status, "ACTIVE"),
        ),
      )
      .returning();
    if (updated) {
      pausedCount++;
      getBroadcaster().publish(`battle:${updated.id}`, {
        event: "battle_update",
        data: {
          matchId: updated.id,
          version: updated.version,
          status: updated.status,
          turn: updated.turn,
          phase: paused.nextState.phase,
        },
      });
    }
  }
  return pausedCount;
}

export async function resumeChurchPausedBattles(
  churchId: string,
  now: Date = new Date(),
): Promise<number> {
  const pausedRows = await db
    .select()
    .from(schema.battleMatches)
    .where(
      and(
        eq(schema.battleMatches.churchId, churchId),
        eq(schema.battleMatches.status, "PAUSED_WORSHIP"),
      ),
    );

  let resumedCount = 0;
  const nowMs = now.getTime();
  for (const row of pausedRows) {
    const state = row.stateJson as unknown as BattleState;
    if (state.phase !== "PAUSED_WORSHIP") continue;
    const resumed = step(state, { type: "RESUME_FROM_WORSHIP" }, nowMs);
    const [updated] = await db
      .update(schema.battleMatches)
      .set({
        stateJson: resumed.nextState as unknown as Record<string, unknown>,
        status: "ACTIVE",
        version: row.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.battleMatches.id, row.id),
          eq(schema.battleMatches.version, row.version),
          eq(schema.battleMatches.status, "PAUSED_WORSHIP"),
        ),
      )
      .returning();
    if (updated) {
      resumedCount++;
      getBroadcaster().publish(`battle:${updated.id}`, {
        event: "battle_update",
        data: {
          matchId: updated.id,
          version: updated.version,
          status: updated.status,
          turn: updated.turn,
          phase: resumed.nextState.phase,
        },
      });
    }
  }
  return resumedCount;
}
