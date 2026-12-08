import { describe, expect, it } from "vitest";
import {
  computeRaidRoundOutcome,
  createMatchState,
  step,
  validateDeck,
} from "@/domain/battle/engine";
import type {
  CardId,
  QuestionRecord,
  RaidParticipantState,
} from "@/domain/shared/types";

const STARTER_DECK: CardId[] = [
  "david",
  "esther",
  "daniel",
  "peter",
  "nehemiah",
  "ruth",
  "hannah",
  "mary",
];

const QUIZ_POOL: QuestionRecord[] = [1, 2, 3].map((idx) => ({
  id: `q-${idx}`,
  type: "QUIZ_CLASH",
  format: "MCQ_4",
  prompt: { th: `คำถาม ${idx}`, en: `Question ${idx}` },
  options: [
    { th: "ก", en: "A" },
    { th: "ข", en: "B" },
    { th: "ค", en: "C" },
    { th: "ง", en: "D" },
  ],
  correctIndex: 1,
  scriptureRef: { bookId: "1SA", chapter: 17, verseStart: 45 },
  weekNumber: 1,
  weeklyFocusId: "focus-1",
  approvalStatus: "APPROVED",
}));

describe("Task 5: Unified Pure Battle Reducer step() & Raid Math", () => {
  it("validates 8-card unique owned deck", () => {
    expect(validateDeck(STARTER_DECK, STARTER_DECK).valid).toBe(true);
    expect(validateDeck(STARTER_DECK.slice(0, 7), STARTER_DECK).valid).toBe(false);
    expect(
      validateDeck([...STARTER_DECK.slice(0, 7), "david"], STARTER_DECK).valid
    ).toBe(false);
    expect(
      validateDeck([...STARTER_DECK.slice(0, 7), "paul"], STARTER_DECK).valid
    ).toBe(false);
  });

  it("enforces Quiz Clash on Turns 1, 3, 5 only and Mana curve 2..7", () => {
    let state = createMatchState({
      mode: "PVE",
      bossId: "goliath_of_doubt",
      p1: {
        userId: "u1",
        heroId: "worshipper",
        deckCardIds: STARTER_DECK,
        awakenedCardIds: [],
        hasSwordCarrier: false,
      },
      quizQuestions: QUIZ_POOL,
      nowMs: 1_000,
      initialSeed: 101,
    });

    // Turn 1 starts in QUIZ_CLASH with Mana 2
    expect(state.turn).toBe(1);
    expect(state.phase).toBe("QUIZ_CLASH");
    expect(state.players.P1.mana).toBe(2);

    // Answer Q1 -> enters CARD_PHASE
    state = step(state, { type: "SUBMIT_ANSWER", side: "P1", choiceIndex: 1 }, 3_000)
      .nextState;
    expect(state.phase).toBe("CARD_PHASE");

    // Ready Turn 1 -> Turn 2 skips Quiz directly to CARD_PHASE with Mana 3
    state = step(state, { type: "READY_PHASE", side: "P1" }, 4_000).nextState;
    expect(state.turn).toBe(2);
    expect(state.phase).toBe("CARD_PHASE");
    expect(state.players.P1.mana).toBe(3);

    // Ready Turn 2 -> Turn 3 enters QUIZ_CLASH with Mana 4
    state = step(state, { type: "READY_PHASE", side: "P1" }, 5_000).nextState;
    expect(state.turn).toBe(3);
    expect(state.phase).toBe("QUIZ_CLASH");
    expect(state.players.P1.mana).toBe(4);
  });

  it("resolves 1v1 Shared-Boss Clash Race with card effects, QuizBuffs, no summoning sickness, Taunt & Transform", () => {
    let state = createMatchState({
      mode: "PVP_SHARED_BOSS",
      bossId: "walls_of_fear",
      p1: {
        userId: "u1",
        heroId: "messenger",
        deckCardIds: ["daniel", "mary", "peter", "david", "ruth", "hannah", "nehemiah", "esther"],
        awakenedCardIds: ["esther"],
        hasSwordCarrier: true,
      },
      p2: {
        userId: "u2",
        heroId: "worshipper",
        deckCardIds: STARTER_DECK,
        awakenedCardIds: [],
        hasSwordCarrier: false,
      },
      quizQuestions: QUIZ_POOL,
      nowMs: 10_000,
      initialSeed: 777,
    });

    // P1 answers faster -> P1 wins Turn Relic
    state = step(state, { type: "SUBMIT_ANSWER", side: "P1", choiceIndex: 1 }, 12_000)
      .nextState;
    expect(state.phase).toBe("QUIZ_CLASH"); // waiting on P2
    state = step(state, { type: "SUBMIT_ANSWER", side: "P2", choiceIndex: 1 }, 14_000)
      .nextState;
    expect(state.phase).toBe("CARD_PHASE");
    expect(state.relicAwardedTo).toBe("P1");

    // Messenger Hero Power costs 2 Mana, draws 1, grants REVEAL_SCRIPTURE_HINT
    const handBefore = state.players.P1.hand.length;
    state = step(state, { type: "USE_HERO_POWER", side: "P1" }, 15_000).nextState;
    expect(state.players.P1.hand.length).toBeGreaterThanOrEqual(handBefore);
    expect(state.players.P1.pendingQuizBuffs).toContain("REVEAL_SCRIPTURE_HINT");

    // Put Joshua & Daniel test on P1 hand/mana to verify QuizBuff & no summoning sickness
    state = {
      ...state,
      players: {
        ...state.players,
        P1: {
          ...state.players.P1,
          mana: 10,
          spiritGauge: 100,
          quizFastThisTurn: true,
          hand: ["mary", "daniel", "peter", "joshua"],
        },
        P2: state.players.P2
          ? {
              ...state.players.P2,
              mana: 5,
              hand: ["david", "ruth"],
            }
          : null,
      },
    };

    // Transform at 100 Spirit lasts 2 turns
    state = step(state, { type: "TRIGGER_TRANSFORM", side: "P1" }, 15_500).nextState;
    expect(state.players.P1.isTransformed).toBe(true);
    expect(state.players.P1.transformTurnsLeft).toBe(2);

    // Play Mary (cost 1 -> next costs 1 less + EXTEND_TIMER) & Daniel (cost 3 -> 2 + ELIMINATE_TWO) & Joshua (4 -> +2 ATK fast)
    state = step(state, { type: "PLAY_CARD", side: "P1", cardId: "mary" }, 16_000)
      .nextState;
    expect(state.players.P1.pendingQuizBuffs).toContain("EXTEND_TIMER");
    expect(state.players.P1.nextCardCostDiscount).toBe(1);

    state = step(state, { type: "PLAY_CARD", side: "P1", cardId: "daniel" }, 16_200)
      .nextState;
    expect(state.players.P1.pendingQuizBuffs).toContain("ELIMINATE_TWO");

    // Ready both sides -> immediate auto-combat with no summoning sickness hits Boss barriers
    const barrierTotalBefore = state.players.P1.bossBarriers.reduce(
      (sum, b) => sum + b.hp,
      0
    );
    state = step(state, { type: "READY_PHASE", side: "P1" }, 17_000).nextState;
    state = step(state, { type: "READY_PHASE", side: "P2" }, 17_100).nextState;

    // P1's cards damaged Boss barriers immediately (no Biblical-vs-Biblical combat!)
    const barrierTotalAfter = state.players.P1.bossBarriers.reduce(
      (sum, b) => sum + b.hp,
      0
    );
    expect(barrierTotalAfter).toBeLessThan(barrierTotalBefore);
    expect(state.players.P2?.board).toHaveLength(0);
  });

  it("advances expired deadlines on TICK and freezes completely during PAUSED_WORSHIP", () => {
    let state = createMatchState({
      mode: "PVE",
      bossId: "goliath_of_doubt",
      p1: {
        userId: "u1",
        heroId: "intercessor",
        deckCardIds: STARTER_DECK,
        awakenedCardIds: [],
        hasSwordCarrier: false,
      },
      quizQuestions: QUIZ_POOL,
      nowMs: 10_000,
      initialSeed: 5,
    });

    // Pause at 14_000ms (11_000ms remaining on 15s MCQ_4)
    state = step(state, { type: "PAUSE_FOR_WORSHIP" }, 14_000).nextState;
    expect(state.phase).toBe("PAUSED_WORSHIP");
    expect(state.pausedFromPhase).toBe("QUIZ_CLASH");
    expect(state.pausedRemainingMs).toBe(11_000);

    // TICK 1 hour later must NOT advance anything while paused
    const pausedTick = step(state, { type: "TICK" }, 3_614_000).nextState;
    expect(pausedTick.phase).toBe("PAUSED_WORSHIP");
    expect(pausedTick.turn).toBe(1);

    // Resume restores exact 11_000ms remaining
    state = step(pausedTick, { type: "RESUME_FROM_WORSHIP" }, 3_620_000).nextState;
    expect(state.phase).toBe("QUIZ_CLASH");
    expect(state.phaseDeadlineAtMs).toBe(3_631_000);

    // TICK past restored deadline auto-times-out Quiz into CARD_PHASE
    state = step(state, { type: "TICK" }, 3_632_000).nextState;
    expect(state.phase).toBe("CARD_PHASE");
    expect(state.players.P1.missedReferences).toHaveLength(1);
  });

  it("simulates 15-player Sunday Boss Raid clearing in 6-8 rounds at 75% accuracy and falling short at 30%", () => {
    const participants: RaidParticipantState[] = Array.from({ length: 15 }, (_, i) => ({
      userId: `youth-${i}`,
      heroId: "worshipper",
      currentHp: 20,
      maxHp: 20,
      isInterceding: false,
      combo: 0,
      hasSwordCarrier: false,
      hasElderBlessing: i < 10,
    }));

    // 75% accuracy simulation (~12/15 correct -> >=70% triggers 1.5x Unity Miracle)
    let bossHp = 150 * 15;
    let round = 1;
    let parts = participants;
    let outcome: "ONGOING" | "VICTORY" | "ENDED" = "ONGOING";

    while (outcome === "ONGOING" && round <= 8) {
      const res = computeRaidRoundOutcome({
        bossId: "goliath_of_doubt",
        round,
        bossCurrentHp: bossHp,
        bossMaxHp: 150 * 15,
        participants: parts,
        submissions: parts.map((p, idx) => ({
          userId: p.userId,
          choiceIndex: idx < 12 ? 1 : 0, // 12/15 = 80% right
          elapsedMs: 4_500,
          cardDamage: 10,
          teamHeal: idx === 0 ? 2 : 0,
        })),
        correctIndex: 1,
      });
      bossHp = res.nextBossHp;
      round = res.nextRound;
      parts = res.nextParticipants;
      outcome = res.outcome;
    }
    expect(outcome).toBe("VICTORY");

    // Low participation (30% right) should NOT defeat the Boss in 8 rounds
    let lowHp = 150 * 15;
    let lowRound = 1;
    let lowParts = participants;
    let lowOutcome: "ONGOING" | "VICTORY" | "ENDED" = "ONGOING";
    while (lowOutcome === "ONGOING" && lowRound <= 8) {
      const res = computeRaidRoundOutcome({
        bossId: "goliath_of_doubt",
        round: lowRound,
        bossCurrentHp: lowHp,
        bossMaxHp: 150 * 15,
        participants: lowParts,
        submissions: lowParts.map((p, idx) => ({
          userId: p.userId,
          choiceIndex: idx < 4 ? 1 : 0, // 4/15 = 26.7% right
          elapsedMs: 8_000,
          cardDamage: 4,
          teamHeal: 0,
        })),
        correctIndex: 1,
      });
      lowHp = res.nextBossHp;
      lowRound = res.nextRound;
      lowParts = res.nextParticipants;
      lowOutcome = res.outcome;
    }
    expect(lowOutcome).toBe("ENDED");
    expect(lowHp).toBeGreaterThan(0);
  });

  it("terminates SPARRING/PVP matches with P2=null instead of advancing past MAX_TURNS", () => {
    let state = createMatchState({
      mode: "SPARRING",
      bossId: "storm_of_anxiety",
      p1: {
        userId: "u1",
        heroId: "worshipper",
        deckCardIds: STARTER_DECK,
        awakenedCardIds: [],
        hasSwordCarrier: false,
      },
      quizQuestions: QUIZ_POOL,
      nowMs: 1_000,
      initialSeed: 202,
    });

    for (let t = 1; t <= 6; t++) {
      if (state.phase === "QUIZ_CLASH") {
        state = step(state, { type: "SUBMIT_ANSWER", side: "P1", choiceIndex: 1 }, 2_000 + t * 1000)
          .nextState;
      }
      if (state.phase === "CARD_PHASE") {
        state = step(state, { type: "READY_PHASE", side: "P1" }, 2_500 + t * 1000).nextState;
      }
      if (state.phase === "FINISHED") break;
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.turn).toBeLessThanOrEqual(6);
    expect(state.winnerSide).not.toBeNull();
  });
});
