import { BALANCE } from "@/content/balance";
import { shuffleWithRng } from "@/domain/shared/rng";
import {
  formatBookChapterHint,
  resolveLocalizedText,
} from "@/domain/quiz/bible-pack";
import type {
  BattleMode,
  BiblePack,
  ClientQuestionPayload,
  Locale,
  QuestionRecord,
  QuizBuffType,
  QuizFormat,
  QuizGradeResult,
  QuizSpeedTier,
  TurnRelicAward,
} from "@/domain/shared/types";

export function isQuizTurn(turn: number, mode: BattleMode | "RAID"): boolean {
  if (mode === "RAID") {
    return turn >= 1 && turn <= BALANCE.RAID_ROUNDS;
  }
  return (BALANCE.QUIZ_TURNS as readonly number[]).includes(turn);
}

export function computeQuizTiming(
  format: QuizFormat,
  activeBuffs: readonly QuizBuffType[],
  issuedAtMs: number
): { allowedMs: number; deadlineAtMs: number; fastThresholdMs: number } {
  const baseMs =
    format === "MCQ_4"
      ? BALANCE.MCQ_4_TIMER_MS
      : BALANCE.TRUE_FALSE_TIMER_MS;
  const fastThresholdMs =
    format === "MCQ_4"
      ? BALANCE.MCQ_4_FAST_MS
      : BALANCE.TRUE_FALSE_FAST_MS;

  let bonusMs = 0;
  if (activeBuffs.includes("EXTEND_TIMER")) {
    bonusMs += BALANCE.EXTEND_TIMER_BONUS_MS;
  }
  if (format === "TRUE_FALSE" && activeBuffs.includes("ELIMINATE_TWO")) {
    bonusMs += BALANCE.TRUE_FALSE_ELIMINATE_TWO_BONUS_MS;
  }

  const allowedMs = baseMs + bonusMs;
  return {
    allowedMs,
    deadlineAtMs: issuedAtMs + allowedMs,
    fastThresholdMs,
  };
}

/**
 * Prepares a sanitized Quiz question payload for the client:
 * strips correctIndex and deterministically computes ELIMINATE_TWO masks server-side.
 */
export function prepareClientQuestion(
  question: QuestionRecord,
  activeBuffs: readonly QuizBuffType[],
  pack: BiblePack,
  locale: Locale,
  issuedAtMs: number,
  rngState: number
): { payload: ClientQuestionPayload; nextRngState: number } {
  const { deadlineAtMs } = computeQuizTiming(
    question.format,
    activeBuffs,
    issuedAtMs
  );

  let maskedIndices: number[] = [];
  let nextRngState = rngState;

  if (question.format === "MCQ_4" && activeBuffs.includes("ELIMINATE_TWO")) {
    const wrongIndices = question.options
      .map((_, idx) => idx)
      .filter((idx) => idx !== question.correctIndex);
    const shuffled = shuffleWithRng(wrongIndices, rngState);
    maskedIndices = shuffled.shuffled.slice(0, 2).sort((a, b) => a - b);
    nextRngState = shuffled.nextRngState;
  }

  const bookChapterHint = activeBuffs.includes("REVEAL_SCRIPTURE_HINT")
    ? formatBookChapterHint(question.scriptureRef, pack)
    : null;

  return {
    payload: {
      id: question.id,
      format: question.format,
      prompt: resolveLocalizedText(question.prompt, locale),
      options: question.options.map((opt) => resolveLocalizedText(opt, locale)),
      maskedIndices,
      bookChapterHint,
      activeBuffs: [...activeBuffs],
      issuedAtMs,
      deadlineAtMs,
    },
    nextRngState,
  };
}

export function gradeQuizAnswer(input: {
  question: QuestionRecord;
  choiceIndex: number | null;
  issuedAtMs: number;
  receivedAtMs: number;
  currentCombo: number;
  activeBuffs: readonly QuizBuffType[];
  hasSwordCarrier: boolean;
}): QuizGradeResult {
  const {
    question,
    choiceIndex,
    issuedAtMs,
    receivedAtMs,
    currentCombo,
    activeBuffs,
    hasSwordCarrier,
  } = input;

  const { allowedMs, fastThresholdMs } = computeQuizTiming(
    question.format,
    activeBuffs,
    issuedAtMs
  );
  const elapsedMs = Math.max(0, receivedAtMs - issuedAtMs);
  const isTimeout = choiceIndex === null || elapsedMs > allowedMs;
  const isCorrect = !isTimeout && choiceIndex === question.correctIndex;

  if (isCorrect) {
    const hasDoubleSpirit = activeBuffs.includes("DOUBLE_SPIRIT_NEXT");
    const speedTier: QuizSpeedTier =
      elapsedMs <= fastThresholdMs ? "FAST" : "NORMAL";
    const nextCombo = currentCombo + 1 + (hasDoubleSpirit ? 1 : 0);
    const comboBonus = Math.min(
      nextCombo * BALANCE.SPIRIT_COMBO_STEP,
      BALANCE.SPIRIT_COMBO_CAP
    );
    const fastBonus = speedTier === "FAST" ? BALANCE.SPIRIT_FAST_BONUS : 0;
    const rawSpirit = BALANCE.SPIRIT_BASE_CORRECT + comboBonus + fastBonus;
    const spiritGain = Math.round(
      rawSpirit *
        (hasSwordCarrier ? BALANCE.SWORD_CARRIER_SPIRIT_MULT : 1) *
        (hasDoubleSpirit ? BALANCE.DOUBLE_SPIRIT_MULT : 1)
    );

    return {
      questionId: question.id,
      isCorrect: true,
      isTimeout: false,
      elapsedMs,
      speedTier,
      nextCombo,
      spiritGain,
      missedScriptureRef: null,
      consumedBuffs: [...activeBuffs],
    };
  }

  const protectedCombo = activeBuffs.includes("SECOND_CHANCE")
    ? currentCombo
    : 0;

  return {
    questionId: question.id,
    isCorrect: false,
    isTimeout,
    elapsedMs,
    speedTier: "MISS",
    nextCombo: protectedCombo,
    spiritGain: BALANCE.SPIRIT_WRONG_CONSOLATION,
    missedScriptureRef: question.scriptureRef,
    consumedBuffs: [...activeBuffs],
  };
}

export function resolveTurnRelicWinner(
  p1: QuizGradeResult | null,
  p2: QuizGradeResult | null
): TurnRelicAward {
  const p1Ok = p1 !== null && p1.isCorrect;
  const p2Ok = p2 !== null && p2.isCorrect;

  if (!p1Ok && !p2Ok) return "NONE";
  if (p1Ok && !p2Ok) return "P1";
  if (!p1Ok && p2Ok) return "P2";

  if (p1 && p2) {
    const diff = Math.abs(p1.elapsedMs - p2.elapsedMs);
    if (diff <= BALANCE.TIE_WINDOW_MS) {
      return "TIE_BLESSING";
    }
    return p1.elapsedMs < p2.elapsedMs ? "P1" : "P2";
  }

  return "NONE";
}

function orderByUnseenThenLeastRecent(
  candidates: readonly QuestionRecord[],
  seenTimestamps: ReadonlyMap<string, number>,
  rngState: number
): { ordered: QuestionRecord[]; nextRngState: number } {
  const unseen = candidates.filter((q) => !seenTimestamps.has(q.id));
  const seen = candidates
    .filter((q) => seenTimestamps.has(q.id))
    .sort((a, b) => (seenTimestamps.get(a.id) ?? 0) - (seenTimestamps.get(b.id) ?? 0));

  const shuffledUnseen = shuffleWithRng(unseen, rngState);
  return {
    ordered: [...shuffledUnseen.shuffled, ...seen],
    nextRngState: shuffledUnseen.nextRngState,
  };
}

/**
 * Selects APPROVED questions for a match:
 * - Strictly excludes PENDING questions.
 * - Prioritizes unseen questions and targets ~70% Weekly Focus / 30% Evergreen.
 * - Falls back to least-recently-seen when the weekly pool is exhausted.
 */
export function selectMatchQuestions(input: {
  pool: readonly QuestionRecord[];
  activeFocusId: string | null;
  seenTimestamps: ReadonlyMap<string, number>;
  count: number;
  rngState: number;
}): { selected: QuestionRecord[]; nextRngState: number } {
  const { pool, activeFocusId, seenTimestamps, count, rngState } = input;
  const approved = pool.filter((q) => q.approvalStatus === "APPROVED");

  if (!activeFocusId) {
    const allOrdered = orderByUnseenThenLeastRecent(
      approved,
      seenTimestamps,
      rngState
    );
    return {
      selected: allOrdered.ordered.slice(0, count),
      nextRngState: allOrdered.nextRngState,
    };
  }

  const focusPool = approved.filter((q) => q.weeklyFocusId === activeFocusId);
  const otherPool = approved.filter((q) => q.weeklyFocusId !== activeFocusId);

  const orderedFocus = orderByUnseenThenLeastRecent(
    focusPool,
    seenTimestamps,
    rngState
  );
  const orderedOther = orderByUnseenThenLeastRecent(
    otherPool,
    seenTimestamps,
    orderedFocus.nextRngState
  );

  const targetFocus = Math.min(
    orderedFocus.ordered.length,
    Math.round(count * BALANCE.WEEKLY_FOCUS_WEIGHT)
  );
  const targetOther = Math.min(
    orderedOther.ordered.length,
    count - targetFocus
  );

  const selected: QuestionRecord[] = [
    ...orderedFocus.ordered.slice(0, targetFocus),
    ...orderedOther.ordered.slice(0, targetOther),
  ];

  // Fill any shortfall if one bucket lacked enough questions
  if (selected.length < count) {
    const usedIds = new Set(selected.map((q) => q.id));
    const remaining = [
      ...orderedFocus.ordered.slice(targetFocus),
      ...orderedOther.ordered.slice(targetOther),
    ].filter((q) => !usedIds.has(q.id));
    selected.push(...remaining.slice(0, count - selected.length));
  }

  return {
    selected,
    nextRngState: orderedOther.nextRngState,
  };
}
