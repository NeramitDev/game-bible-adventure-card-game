import { BALANCE } from "@/content/balance";
import bossesJson from "@/content/bosses.json";
import cardsJson from "@/content/cards.json";
import heroesJson from "@/content/heroes.json";
import relicsJson from "@/content/relics.json";
import {
  BossCatalogSchema,
  CardCatalogSchema,
  HeroCatalogSchema,
  RelicCatalogSchema,
} from "@/content/schemas";
import {
  computeQuizTiming,
  gradeQuizAnswer,
  isQuizTurn,
  resolveTurnRelicWinner,
} from "@/domain/quiz/engine";
import { nextRngInt, shuffleWithRng } from "@/domain/shared/rng";
import type {
  BattleAction,
  BattleDomainEvent,
  BattleMode,
  BattleState,
  BoardUnit,
  BossBarrier,
  BossId,
  CardId,
  PlayerLaneInit,
  PlayerLaneState,
  PlayerSide,
  QuestionRecord,
  QuizBuffType,
  RaidRoundInput,
  RaidStepResult,
  RelicId,
} from "@/domain/shared/types";

const HEROES = HeroCatalogSchema.parse(heroesJson);
const CARDS = CardCatalogSchema.parse(cardsJson);
const BOSSES = BossCatalogSchema.parse(bossesJson);
const RELICS = RelicCatalogSchema.parse(relicsJson);

const HERO_MAP = new Map(HEROES.map((h) => [h.id, h]));
const CARD_MAP = new Map(CARDS.map((c) => [c.id, c]));
const BOSS_MAP = new Map(BOSSES.map((b) => [b.id, b]));

export function validateDeck(
  cardIds: readonly CardId[],
  ownedCardIds: readonly CardId[]
): { valid: boolean; reason?: string } {
  if (cardIds.length !== BALANCE.DECK_SIZE) {
    return { valid: false, reason: `Deck must contain exactly ${BALANCE.DECK_SIZE} cards.` };
  }
  const unique = new Set(cardIds);
  if (unique.size !== BALANCE.DECK_SIZE) {
    return { valid: false, reason: "Deck cannot contain duplicate cards." };
  }
  const owned = new Set(ownedCardIds);
  for (const id of cardIds) {
    if (!owned.has(id)) {
      return { valid: false, reason: `Card "${id}" is not owned by player.` };
    }
  }
  return { valid: true };
}

function drawTopCard(lane: PlayerLaneState): PlayerLaneState {
  if (lane.deck.length === 0) return lane;
  const [top, ...rest] = lane.deck;
  if (!top) return lane;
  if (lane.hand.length >= BALANCE.MAX_HAND_SIZE) {
    return {
      ...lane,
      deck: rest,
      spiritGauge: lane.spiritGauge + 5,
    };
  }
  return {
    ...lane,
    deck: rest,
    hand: [...lane.hand, top],
  };
}

function buildInitialLane(
  init: PlayerLaneInit,
  bossId: BossId,
  rngState: number
): { lane: PlayerLaneState; nextRngState: number } {
  const boss = BOSS_MAP.get(bossId);
  if (!boss) {
    throw new Error(`Unknown bossId: ${bossId}`);
  }
  const shuffled = shuffleWithRng(init.deckCardIds, rngState);
  const hand = shuffled.shuffled.slice(0, BALANCE.STARTING_HAND_SIZE);
  const deck = shuffled.shuffled.slice(BALANCE.STARTING_HAND_SIZE);
  const barriers: BossBarrier[] = Array.from(
    { length: boss.startingBarriers },
    (_, idx) => ({
      instanceId: `barrier-${idx + 1}`,
      hp: boss.barrierHp,
      maxHp: boss.barrierHp,
    })
  );

  const mana = Math.min(BALANCE.MANA_CAP, 1 + 1);
  let lane: PlayerLaneState = {
    userId: init.userId,
    heroId: init.heroId,
    heroHp: BALANCE.HERO_BASE_HP,
    heroMaxHp: BALANCE.HERO_BASE_HP,
    heroArmor: 0,
    mana,
    maxMana: mana,
    spiritGauge: 0,
    isTransformed: false,
    transformTurnsLeft: 0,
    usedHeroPowerThisTurn: false,
    nextCardCostDiscount: 0,
    nextAttackBonus: 0,
    combo: 0,
    hasSwordCarrier: init.hasSwordCarrier,
    awakenedCardIds: [...init.awakenedCardIds],
    deck,
    hand,
    board: [],
    pendingQuizBuffs: [],
    activeQuizBuffs: [],
    lastQuizResult: null,
    quizFastThisTurn: false,
    heldRelic: null,
    bossHp: boss.pveHp,
    bossMaxHp: boss.pveHp,
    bossShield: 0,
    bossBarriers: barriers,
    totalBossDamageDealt: 0,
    missedReferences: [],
    readyForCombat: false,
  };
  // Turn 1 draw
  lane = drawTopCard(lane);
  return { lane, nextRngState: shuffled.nextRngState };
}

function pickTurnRelic(rngState: number): { relicId: RelicId; nextRngState: number } {
  const pick = nextRngInt(rngState, RELICS.length);
  const relic = RELICS[pick.value] ?? RELICS[0]!;
  return { relicId: relic.id, nextRngState: pick.nextState };
}

export function createMatchState(input: {
  mode: BattleMode;
  bossId: BossId;
  p1: PlayerLaneInit;
  p2?: PlayerLaneInit;
  quizQuestions: readonly QuestionRecord[];
  nowMs: number;
  initialSeed: number;
}): BattleState {
  const p1Build = buildInitialLane(input.p1, input.bossId, input.initialSeed);
  let rngState = p1Build.nextRngState;
  let p2Lane: PlayerLaneState | null = null;
  if (input.p2) {
    const p2Build = buildInitialLane(input.p2, input.bossId, rngState);
    p2Lane = p2Build.lane;
    rngState = p2Build.nextRngState;
  }

  const relicPick = pickTurnRelic(rngState);
  rngState = relicPick.nextRngState;

  const firstQuestion = input.quizQuestions[0];
  const quizDeadline = firstQuestion
    ? computeQuizTiming(firstQuestion.format, [], input.nowMs).deadlineAtMs
    : input.nowMs + BALANCE.MCQ_4_TIMER_MS;

  return {
    mode: input.mode,
    bossId: input.bossId,
    turn: 1,
    phase: "QUIZ_CLASH",
    pausedFromPhase: null,
    pausedRemainingMs: null,
    phaseIssuedAtMs: input.nowMs,
    phaseDeadlineAtMs: quizDeadline,
    rngState,
    quizQuestions: [...input.quizQuestions],
    currentQuizIndex: 0,
    currentRelic: relicPick.relicId,
    relicAwardedTo: null,
    players: {
      P1: p1Build.lane,
      P2: p2Lane,
    },
    winnerSide: null,
  };
}

function addQuizBuff(
  list: readonly QuizBuffType[],
  buff?: QuizBuffType
): QuizBuffType[] {
  if (!buff || list.includes(buff)) return [...list];
  return [...list, buff];
}

function applyRelicBonus(lane: PlayerLaneState, relicId: RelicId): PlayerLaneState {
  let updated: PlayerLaneState = { ...lane, heldRelic: relicId };
  if (relicId === "shield_of_faith") {
    updated = { ...updated, heroArmor: updated.heroArmor + 3 };
  } else if (relicId === "davids_sling") {
    updated = { ...updated, nextAttackBonus: updated.nextAttackBonus + 2 };
  } else if (relicId === "oil_lamp") {
    updated = { ...updated, mana: updated.mana + 1 };
  } else if (relicId === "scroll_of_wisdom") {
    updated = drawTopCard(updated);
  }
  return updated;
}

function damageBossLane(lane: PlayerLaneState, rawAmount: number): PlayerLaneState {
  let dmg = rawAmount;
  if (dmg <= 0) return lane;
  let shield = lane.bossShield;
  if (shield > 0) {
    const absorbed = Math.min(shield, dmg);
    shield -= absorbed;
    dmg -= absorbed;
  }

  const barriers = lane.bossBarriers.map((b) => ({ ...b }));
  for (const barrier of barriers) {
    if (dmg <= 0) break;
    const hit = Math.min(barrier.hp, dmg);
    barrier.hp -= hit;
    dmg -= hit;
  }
  const survivingBarriers = barriers.filter((b) => b.hp > 0);
  const nextBossHp = Math.max(0, lane.bossHp - dmg);
  const dealt = rawAmount - Math.max(0, dmg - (lane.bossHp - nextBossHp));

  return {
    ...lane,
    bossShield: shield,
    bossBarriers: survivingBarriers,
    bossHp: nextBossHp,
    totalBossDamageDealt: lane.totalBossDamageDealt + dealt,
  };
}

function resolveLaneCombat(lane: PlayerLaneState, bossId: BossId): PlayerLaneState {
  const boss = BOSS_MAP.get(bossId);
  if (!boss) return lane;
  let current = {
    ...lane,
    board: lane.board.map((u) => ({ ...u })),
    bossBarriers: lane.bossBarriers.map((b) => ({ ...b })),
  };

  // 1. Friendly units attack Boss barriers first, then Boss
  for (const unit of current.board) {
    let unitAtk = unit.atk + unit.tempAtkBonus + current.nextAttackBonus;
    if (current.nextAttackBonus > 0) {
      current.nextAttackBonus = 0;
    }
    if (unit.cardId === "joshua" && current.quizFastThisTurn) {
      unitAtk += 2;
    }
    current = damageBossLane(current, unitAtk);
    unit.tempAtkBonus = 0;
  }

  // 2. Boss counterattacks Taunt units first, then Hero
  let bossIncoming = boss.pveAtk;
  for (const unit of current.board) {
    if (bossIncoming <= 0) break;
    if (unit.keyword !== "Taunt") continue;
    if (unit.hasShield) {
      unit.hasShield = false;
      bossIncoming = 0;
      break;
    }
    const absorbed = Math.min(unit.hp, bossIncoming);
    unit.hp -= absorbed;
    bossIncoming -= absorbed;
  }

  if (bossIncoming > 0) {
    const hero = HERO_MAP.get(current.heroId);
    const dmgReduction =
      hero?.id === "intercessor" && current.isTransformed ? 1 : 0;
    let toHero = Math.max(0, bossIncoming - dmgReduction);
    if (current.heroArmor > 0) {
      const blocked = Math.min(current.heroArmor, toHero);
      current.heroArmor -= blocked;
      toHero -= blocked;
    }
    current.heroHp = Math.max(0, current.heroHp - toHero);
  }

  current.board = current.board.filter((u) => u.hp > 0);

  // 3. Turn-end passives (Paul, Servant-Builder Awakened, Transform countdown)
  for (const unit of current.board) {
    if (unit.cardId === "paul") {
      current.spiritGauge += 15;
    }
  }
  if (current.heroId === "servant_builder" && current.isTransformed) {
    current.heroHp = Math.min(current.heroMaxHp, current.heroHp + 2);
  }
  if (current.isTransformed) {
    const left = current.transformTurnsLeft - 1;
    current.transformTurnsLeft = Math.max(0, left);
    if (left <= 0) {
      current.isTransformed = false;
    }
  }

  current.heroArmor = 0;
  current.readyForCombat = false;
  current.usedHeroPowerThisTurn = false;
  current.heldRelic = null;
  current.quizFastThisTurn = false;

  return current;
}

function advanceTurnOrFinish(
  state: BattleState,
  nowMs: number,
  events: BattleDomainEvent[]
): { nextState: BattleState; events: BattleDomainEvent[] } {
  const p1 = resolveLaneCombat(state.players.P1, state.bossId);
  const p2 = state.players.P2
    ? resolveLaneCombat(state.players.P2, state.bossId)
    : null;

  events.push({ type: "COMBAT_RESOLVED", turn: state.turn });

  const p1Won = p1.bossHp <= 0;
  const p2Won = p2 !== null && p2.bossHp <= 0;
  const p1Lost = p1.heroHp <= 0;
  const p2Lost = p2 !== null && p2.heroHp <= 0;

  let winnerSide: BattleState["winnerSide"] = null;
  if (state.mode === "PVE" || !p2) {
    if (p1Won) winnerSide = "P1";
    else if (p1Lost || state.turn >= BALANCE.MAX_TURNS) {
      winnerSide = p1.bossHp <= 0 ? "P1" : "BOSS";
    }
  } else {
    if (p1Won && p2Won) {
      winnerSide =
        p1.totalBossDamageDealt === p2.totalBossDamageDealt
          ? "DRAW"
          : p1.totalBossDamageDealt > p2.totalBossDamageDealt
            ? "P1"
            : "P2";
    } else if (p1Won || p2Lost) {
      winnerSide = "P1";
    } else if (p2Won || p1Lost) {
      winnerSide = "P2";
    } else if (state.turn >= BALANCE.MAX_TURNS) {
      if (p1.totalBossDamageDealt === p2.totalBossDamageDealt) {
        winnerSide =
          p1.heroHp === p2.heroHp
            ? "DRAW"
            : p1.heroHp > p2.heroHp
              ? "P1"
              : "P2";
      } else {
        winnerSide =
          p1.totalBossDamageDealt > p2.totalBossDamageDealt ? "P1" : "P2";
      }
    }
  }

  if (winnerSide !== null) {
    events.push({
      type: "MATCH_FINISHED",
      turn: state.turn,
      detail: { winnerSide },
    });
    return {
      nextState: {
        ...state,
        phase: "FINISHED",
        phaseDeadlineAtMs: null,
        players: { P1: p1, P2: p2 },
        winnerSide,
      },
      events,
    };
  }

  const nextTurn = state.turn + 1;
  const nextMana = Math.min(BALANCE.MANA_CAP, nextTurn + 1);

  const prepNextTurnLane = (lane: PlayerLaneState): PlayerLaneState => {
    let next = drawTopCard({
      ...lane,
      mana: nextMana,
      maxMana: nextMana,
      activeQuizBuffs: [...lane.pendingQuizBuffs],
      pendingQuizBuffs: [],
      lastQuizResult: null,
      readyForCombat: false,
    });
    for (const unit of next.board) {
      if (unit.cardId === "hannah") {
        const healAmt = unit.isAwakened ? 2 : 1;
        const spiritAmt = unit.isAwakened ? 15 : 10;
        next = {
          ...next,
          heroHp: Math.min(next.heroMaxHp, next.heroHp + healAmt),
          spiritGauge: next.spiritGauge + spiritAmt,
        };
      }
    }
    return next;
  };

  const nextP1 = prepNextTurnLane(p1);
  const nextP2 = p2 ? prepNextTurnLane(p2) : null;

  const isQuiz = isQuizTurn(nextTurn, state.mode);
  if (isQuiz) {
    const nextQuizIdx = Math.min(
      state.currentQuizIndex + 1,
      Math.max(0, state.quizQuestions.length - 1)
    );
    const q = state.quizQuestions[nextQuizIdx];
    const relicPick = pickTurnRelic(state.rngState);
    const deadline = q
      ? computeQuizTiming(q.format, nextP1.activeQuizBuffs, nowMs).deadlineAtMs
      : nowMs + BALANCE.MCQ_4_TIMER_MS;

    return {
      nextState: {
        ...state,
        turn: nextTurn,
        phase: "QUIZ_CLASH",
        phaseIssuedAtMs: nowMs,
        phaseDeadlineAtMs: deadline,
        rngState: relicPick.nextRngState,
        currentQuizIndex: nextQuizIdx,
        currentRelic: relicPick.relicId,
        relicAwardedTo: null,
        players: { P1: nextP1, P2: nextP2 },
      },
      events,
    };
  }

  const cardDeadline =
    state.mode === "PVE" ? null : nowMs + BALANCE.CARD_PHASE_LIVE_TIMER_MS;

  return {
    nextState: {
      ...state,
      turn: nextTurn,
      phase: "CARD_PHASE",
      phaseIssuedAtMs: nowMs,
      phaseDeadlineAtMs: cardDeadline,
      currentRelic: null,
      relicAwardedTo: null,
      players: { P1: nextP1, P2: nextP2 },
    },
    events,
  };
}

function finalizeQuizPhase(
  state: BattleState,
  nowMs: number,
  events: BattleDomainEvent[]
): BattleState {
  const p1Res = state.players.P1.lastQuizResult;
  const p2Res = state.players.P2?.lastQuizResult ?? null;
  const award = resolveTurnRelicWinner(p1Res, p2Res);
  const relicId = state.currentRelic;

  let nextP1 = state.players.P1;
  let nextP2 = state.players.P2;

  if (relicId) {
    if (award === "P1") {
      nextP1 = applyRelicBonus(nextP1, relicId);
    } else if (award === "P2" && nextP2) {
      nextP2 = applyRelicBonus(nextP2, relicId);
    } else if (award === "TIE_BLESSING") {
      nextP1 = { ...nextP1, heroArmor: nextP1.heroArmor + 1, spiritGauge: nextP1.spiritGauge + 10 };
      if (nextP2) {
        nextP2 = { ...nextP2, heroArmor: nextP2.heroArmor + 1, spiritGauge: nextP2.spiritGauge + 10 };
      }
    }
  }

  events.push({
    type: "RELIC_AWARDED",
    turn: state.turn,
    detail: { award, relicId },
  });

  const cardDeadline =
    state.mode === "PVE" ? null : nowMs + BALANCE.CARD_PHASE_LIVE_TIMER_MS;

  return {
    ...state,
    phase: "CARD_PHASE",
    phaseIssuedAtMs: nowMs,
    phaseDeadlineAtMs: cardDeadline,
    relicAwardedTo: award,
    players: { P1: nextP1, P2: nextP2 },
  };
}

function submitAnswerForSide(
  state: BattleState,
  side: PlayerSide,
  choiceIndex: number | null,
  nowMs: number,
  events: BattleDomainEvent[]
): BattleState {
  const lane = side === "P1" ? state.players.P1 : state.players.P2;
  if (!lane || lane.lastQuizResult !== null) return state;
  const q = state.quizQuestions[state.currentQuizIndex];
  if (!q) return state;

  const grade = gradeQuizAnswer({
    question: q,
    choiceIndex,
    issuedAtMs: state.phaseIssuedAtMs,
    receivedAtMs: nowMs,
    currentCombo: lane.combo,
    activeBuffs: lane.activeQuizBuffs,
    hasSwordCarrier: lane.hasSwordCarrier,
  });

  const spiritMultiplier =
    lane.heroId === "messenger" && lane.isTransformed ? 1.5 : 1;
  const finalSpirit = Math.round(grade.spiritGain * spiritMultiplier);

  const updatedLane: PlayerLaneState = {
    ...lane,
    combo: grade.nextCombo,
    spiritGauge: lane.spiritGauge + finalSpirit,
    quizFastThisTurn: grade.speedTier === "FAST",
    activeQuizBuffs: [],
    lastQuizResult: grade,
    missedReferences: grade.missedScriptureRef
      ? [...lane.missedReferences, grade.missedScriptureRef]
      : lane.missedReferences,
  };

  events.push({
    type: "QUIZ_GRADED",
    turn: state.turn,
    side,
    detail: { isCorrect: grade.isCorrect, speedTier: grade.speedTier },
  });

  const nextState: BattleState = {
    ...state,
    players: {
      P1: side === "P1" ? updatedLane : state.players.P1,
      P2: side === "P2" ? updatedLane : state.players.P2,
    },
  };

  const p1Done = nextState.players.P1.lastQuizResult !== null;
  const p2Done =
    nextState.players.P2 === null ||
    nextState.players.P2.lastQuizResult !== null;

  if (p1Done && p2Done) {
    return finalizeQuizPhase(nextState, nowMs, events);
  }
  return nextState;
}

/**
 * Single unified pure battle reducer.
 */
export function step(
  state: BattleState,
  action: BattleAction,
  nowMs: number
): { nextState: BattleState; events: BattleDomainEvent[] } {
  const events: BattleDomainEvent[] = [];

  if (state.phase === "FINISHED") {
    return { nextState: state, events };
  }

  if (action.type === "PAUSE_FOR_WORSHIP") {
    if (state.phase === "PAUSED_WORSHIP") {
      return { nextState: state, events };
    }
    const remaining =
      state.phaseDeadlineAtMs !== null
        ? Math.max(1_000, state.phaseDeadlineAtMs - nowMs)
        : null;
    events.push({ type: "PAUSED_WORSHIP", turn: state.turn });
    return {
      nextState: {
        ...state,
        phase: "PAUSED_WORSHIP",
        pausedFromPhase: state.phase,
        pausedRemainingMs: remaining,
        phaseDeadlineAtMs: null,
      },
      events,
    };
  }

  if (action.type === "RESUME_FROM_WORSHIP") {
    if (state.phase !== "PAUSED_WORSHIP" || !state.pausedFromPhase) {
      return { nextState: state, events };
    }
    const restoredPhase = state.pausedFromPhase;
    const restoredDeadline =
      state.pausedRemainingMs !== null ? nowMs + state.pausedRemainingMs : null;
    let allowedMs: number = BALANCE.CARD_PHASE_LIVE_TIMER_MS;
    if (restoredPhase === "QUIZ_CLASH") {
      const q = state.quizQuestions[state.currentQuizIndex];
      const p1Allowed = q
        ? computeQuizTiming(q.format, state.players.P1.activeQuizBuffs, 0).allowedMs
        : BALANCE.MCQ_4_TIMER_MS;
      const p2Allowed =
        q && state.players.P2
          ? computeQuizTiming(q.format, state.players.P2.activeQuizBuffs, 0).allowedMs
          : 0;
      allowedMs = Math.max(p1Allowed, p2Allowed);
    }
    const restoredIssuedAt =
      restoredDeadline !== null ? Math.min(nowMs, restoredDeadline - allowedMs) : nowMs;
    events.push({ type: "RESUMED_WORSHIP", turn: state.turn });
    return {
      nextState: {
        ...state,
        phase: restoredPhase,
        pausedFromPhase: null,
        pausedRemainingMs: null,
        phaseIssuedAtMs: restoredIssuedAt,
        phaseDeadlineAtMs: restoredDeadline,
      },
      events,
    };
  }

  if (state.phase === "PAUSED_WORSHIP") {
    return { nextState: state, events };
  }

  if (action.type === "TICK") {
    if (state.phaseDeadlineAtMs === null || nowMs < state.phaseDeadlineAtMs) {
      return { nextState: state, events };
    }
    if (state.phase === "QUIZ_CLASH") {
      let next = state;
      if (next.players.P1.lastQuizResult === null) {
        next = submitAnswerForSide(next, "P1", null, nowMs, events);
      }
      if (next.players.P2 && next.players.P2.lastQuizResult === null) {
        next = submitAnswerForSide(next, "P2", null, nowMs, events);
      }
      return { nextState: next, events };
    }
    if (state.phase === "CARD_PHASE") {
      return advanceTurnOrFinish(state, nowMs, events);
    }
    return { nextState: state, events };
  }

  if (action.type === "SUBMIT_ANSWER") {
    if (state.phase !== "QUIZ_CLASH") {
      return { nextState: state, events };
    }
    const next = submitAnswerForSide(
      state,
      action.side,
      action.choiceIndex,
      nowMs,
      events
    );
    return { nextState: next, events };
  }

  if (state.phase !== "CARD_PHASE") {
    return { nextState: state, events };
  }

  const updateSide = (lane: PlayerLaneState): BattleState => ({
    ...state,
    players: {
      P1: action.side === "P1" ? lane : state.players.P1,
      P2: action.side === "P2" ? lane : state.players.P2,
    },
  });

  const targetLane =
    action.side === "P1" ? state.players.P1 : state.players.P2;
  if (!targetLane) return { nextState: state, events };

  if (action.type === "PLAY_CARD") {
    const card = CARD_MAP.get(action.cardId);
    if (!card) return { nextState: state, events };
    const handIdx = targetLane.hand.indexOf(action.cardId);
    if (handIdx === -1 || targetLane.board.length >= BALANCE.MAX_BOARD_SLOTS) {
      return { nextState: state, events };
    }
    const effectiveCost = Math.max(0, card.cost - targetLane.nextCardCostDiscount);
    if (targetLane.mana < effectiveCost) {
      return { nextState: state, events };
    }

    const isAwakened = targetLane.awakenedCardIds.includes(card.id);
    let atk = isAwakened ? card.awakenedAtk : card.baseAtk;
    let hp = isAwakened ? card.awakenedHp : card.baseHp;
    let hasShield = card.keyword === "Shield";

    // Daniel Inspire buff
    if (card.id === "daniel") {
      const threshold = isAwakened ? 1 : 2;
      if (targetLane.combo >= threshold) {
        atk += 2;
        hp += 2;
      }
    }
    // Worshipper Awakened aura on play
    if (targetLane.heroId === "worshipper" && targetLane.isTransformed) {
      atk += 2;
      hasShield = true;
    }
    // Servant-Builder Awakened board aura
    if (targetLane.heroId === "servant_builder" && targetLane.isTransformed) {
      atk += 1;
      hp += 1;
    }

    const newUnit: BoardUnit = {
      instanceId: `${action.side}-${card.id}-t${state.turn}-${targetLane.board.length}`,
      cardId: card.id,
      name: card.name,
      atk,
      tempAtkBonus: 0,
      hp,
      maxHp: hp,
      keyword: card.keyword,
      hasShield,
      isAwakened,
    };

    const nextHand = [...targetLane.hand];
    nextHand.splice(handIdx, 1);

    const nextBoard = [...targetLane.board];
    let nextLane: PlayerLaneState = {
      ...targetLane,
      mana: targetLane.mana - effectiveCost,
      nextCardCostDiscount: 0,
      hand: nextHand,
      board: [...nextBoard, newUnit],
    };

    // Card Battlecry & QuizBuff synergies
    const quizBuff = isAwakened ? card.awakenedQuizBuff : card.baseQuizBuff;
    nextLane.pendingQuizBuffs = addQuizBuff(nextLane.pendingQuizBuffs, quizBuff);

    const boss = BOSS_MAP.get(state.bossId);
    if (card.id === "david" && boss && boss.pveAtk >= 4) {
      nextLane = damageBossLane(nextLane, isAwakened ? 3 : 2);
    } else if (card.id === "esther") {
      if (isAwakened) {
        nextLane.board = nextLane.board.map((u) => ({ ...u, hasShield: true }));
      } else if (nextBoard[0]) {
        nextBoard[0] = { ...nextBoard[0], hasShield: true };
        nextLane.board = [...nextBoard, newUnit];
      }
    } else if (card.id === "paul" && isAwakened) {
      nextLane = drawTopCard({ ...nextLane, spiritGauge: nextLane.spiritGauge + 20 });
    } else if (card.id === "nehemiah") {
      const heal = isAwakened ? 4 : 3;
      nextLane.heroHp = Math.min(nextLane.heroMaxHp, nextLane.heroHp + heal);
      if (isAwakened) {
        nextLane.board = nextLane.board.map((u) => ({ ...u, hp: u.hp + 1, maxHp: u.maxHp + 1 }));
      }
    } else if (card.id === "moses") {
      const dmg = isAwakened ? 3 : 2;
      nextLane = damageBossLane(nextLane, dmg);
      if (isAwakened) {
        nextLane.heroHp = Math.min(nextLane.heroMaxHp, nextLane.heroHp + 2);
      }
    } else if (card.id === "ruth" && nextBoard[0]) {
      const heal = isAwakened ? 3 : 2;
      nextBoard[0] = {
        ...nextBoard[0],
        hp: Math.min(nextBoard[0].maxHp, nextBoard[0].hp + heal),
        atk: nextBoard[0].atk + (isAwakened ? 1 : 0),
      };
      nextLane.board = [...nextBoard, newUnit];
    } else if (card.id === "joshua" && isAwakened) {
      nextLane.board = nextLane.board.map((u) => ({ ...u, atk: u.atk + 1 }));
    } else if (card.id === "elijah" && nextLane.heldRelic !== null) {
      if (isAwakened) nextLane.bossShield = 0;
      nextLane = damageBossLane(nextLane, isAwakened ? 4 : 3);
    } else if (card.id === "mary") {
      nextLane.nextCardCostDiscount = 1;
      if (isAwakened) nextLane.spiritGauge += 10;
    }

    if (nextLane.heroId === "messenger" && nextLane.isTransformed) {
      nextLane = damageBossLane(nextLane, 1);
    }

    events.push({
      type: "CARD_PLAYED",
      turn: state.turn,
      side: action.side,
      detail: { cardId: card.id },
    });
    return { nextState: updateSide(nextLane), events };
  }

  if (action.type === "USE_HERO_POWER") {
    const hero = HERO_MAP.get(targetLane.heroId);
    if (!hero || targetLane.usedHeroPowerThisTurn) {
      return { nextState: state, events };
    }
    const cost =
      hero.id === "worshipper" && targetLane.isTransformed
        ? 0
        : hero.heroPowerCost;
    if (targetLane.mana < cost) {
      return { nextState: state, events };
    }

    let nextLane: PlayerLaneState = {
      ...targetLane,
      mana: targetLane.mana - cost,
      usedHeroPowerThisTurn: true,
    };

    if (hero.id === "worshipper" && nextLane.board[0]) {
      const first = nextLane.board[0];
      nextLane.board = [
        { ...first, tempAtkBonus: first.tempAtkBonus + 1, hp: first.hp + 1, maxHp: first.maxHp + 1 },
        ...nextLane.board.slice(1),
      ];
    } else if (hero.id === "intercessor") {
      nextLane.heroHp = Math.min(nextLane.heroMaxHp, nextLane.heroHp + 2);
    } else if (hero.id === "messenger") {
      nextLane = drawTopCard(nextLane);
      nextLane.pendingQuizBuffs = addQuizBuff(
        nextLane.pendingQuizBuffs,
        hero.heroPowerQuizBuff
      );
    } else if (
      hero.id === "servant_builder" &&
      nextLane.board.length < BALANCE.MAX_BOARD_SLOTS
    ) {
      nextLane.board = [
        ...nextLane.board,
        {
          instanceId: `${action.side}-beaver-t${state.turn}-${nextLane.board.length}`,
          cardId: "helper_beaver",
          name: { th: "บีเวอร์ผู้ช่วย", en: "Helper Beaver" },
          atk: 1,
          tempAtkBonus: 0,
          hp: 2,
          maxHp: 2,
          keyword: "Taunt",
          hasShield: false,
          isAwakened: false,
        },
      ];
    }

    events.push({ type: "HERO_POWER_USED", turn: state.turn, side: action.side });
    return { nextState: updateSide(nextLane), events };
  }

  if (action.type === "TRIGGER_TRANSFORM") {
    if (
      targetLane.isTransformed ||
      targetLane.spiritGauge < BALANCE.TRANSFORM_SPIRIT_THRESHOLD
    ) {
      return { nextState: state, events };
    }
    const nextLane: PlayerLaneState = {
      ...targetLane,
      spiritGauge: targetLane.spiritGauge - BALANCE.TRANSFORM_SPIRIT_THRESHOLD,
      isTransformed: true,
      transformTurnsLeft: BALANCE.TRANSFORM_DURATION_TURNS,
    };
    if (nextLane.heroId === "intercessor") {
      nextLane.heroHp = Math.min(nextLane.heroMaxHp, nextLane.heroHp + 4);
    }
    // Peter 2A gains Shield on Transform
    nextLane.board = nextLane.board.map((u) =>
      u.cardId === "peter" && u.isAwakened ? { ...u, hasShield: true } : u
    );

    events.push({
      type: "TRANSFORM_ACTIVATED",
      turn: state.turn,
      side: action.side,
    });
    return { nextState: updateSide(nextLane), events };
  }

  if (action.type === "READY_PHASE") {
    const updatedState = updateSide({ ...targetLane, readyForCombat: true });
    const p1Ready = updatedState.players.P1.readyForCombat;
    const p2Ready =
      updatedState.players.P2 === null || updatedState.players.P2.readyForCombat;

    if (p1Ready && p2Ready) {
      return advanceTurnOrFinish(updatedState, nowMs, events);
    }
    return { nextState: updatedState, events };
  }

  return { nextState: state, events };
}

/**
 * Pure Sunday Live Boss Raid round resolution (8 rounds, Unity Miracle >= 70%).
 */
export function computeRaidRoundOutcome(input: RaidRoundInput): RaidStepResult {
  const {
    round,
    bossCurrentHp,
    participants,
    submissions,
    correctIndex,
    upperRoomBonusPct = 0,
    amphitheaterBonusPct = 0,
  } = input;

  const submissionMap = new Map(submissions.map((s) => [s.userId, s]));
  const totalCount = Math.max(1, participants.length);
  let correctCount = 0;
  let rawDamage = 0;
  let totalTeamHeal = 0;

  const updatedParticipants = participants.map((p) => {
    const sub = submissionMap.get(p.userId);
    const isCorrect = sub !== undefined && sub.choiceIndex === correctIndex;
    if (isCorrect) {
      correctCount += 1;
      const base = BALANCE.RAID_BASE_QUIZ_DAMAGE;
      const cardDmg = p.isInterceding ? 2 : sub.cardDamage;
      rawDamage += base + cardDmg;
    } else if (sub && !p.isInterceding) {
      rawDamage += Math.floor(sub.cardDamage * 0.5);
    }
    if (sub) {
      totalTeamHeal += sub.teamHeal;
    }
    return {
      ...p,
      combo: isCorrect ? p.combo + 1 : 0,
    };
  });

  const correctRatio = correctCount / totalCount;
  const unityMiracleTriggered =
    correctRatio >= BALANCE.UNITY_MIRACLE_THRESHOLD;

  const dmgMultiplier =
    (unityMiracleTriggered ? BALANCE.UNITY_MIRACLE_MULTIPLIER : 1) *
    (1 + amphitheaterBonusPct / 100);
  const totalDamageDealt = Math.round(rawDamage * dmgMultiplier);
  const nextBossHp = Math.max(0, bossCurrentHp - totalDamageDealt);

  const avgHeal = Math.round(
    (totalTeamHeal / totalCount) * (1 + upperRoomBonusPct / 100)
  );
  const miracleHeal = unityMiracleTriggered ? 2 : 0;
  const bossAoE = 3;

  const nextParticipants = updatedParticipants.map((p) => {
    const netDelta = avgHeal + miracleHeal - bossAoE;
    const nextHp = Math.max(0, Math.min(p.maxHp, p.currentHp + netDelta));
    return {
      ...p,
      currentHp: nextHp,
      isInterceding: nextHp === 0,
    };
  });

  let outcome: RaidStepResult["outcome"] = "ONGOING";
  if (nextBossHp <= 0) {
    outcome = "VICTORY";
  } else if (round >= BALANCE.RAID_ROUNDS) {
    outcome = "ENDED";
  }

  return {
    nextBossHp,
    nextRound: outcome === "ONGOING" ? round + 1 : round,
    unityMiracleTriggered,
    correctRatio,
    totalDamageDealt,
    nextParticipants,
    outcome,
  };
}
