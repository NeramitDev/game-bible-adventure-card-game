import { describe, expect, it } from "vitest";
import {
  formatBookChapterHint,
  formatScriptureRef,
} from "@/domain/quiz/bible-pack";
import {
  gradeQuizAnswer,
  isQuizTurn,
  prepareClientQuestion,
  resolveTurnRelicWinner,
  selectMatchQuestions,
} from "@/domain/quiz/engine";
import type { BiblePack, QuestionRecord } from "@/domain/shared/types";
import packTh1971 from "@/content/bible-packs/TH1971.json";
import packEsv from "@/content/bible-packs/ESV.json";

const TH_PACK = packTh1971 as BiblePack;
const EN_PACK = packEsv as BiblePack;

const SAMPLE_MCQ: QuestionRecord = {
  id: "q-mcq-1",
  type: "QUIZ_CLASH",
  format: "MCQ_4",
  prompt: { th: "ใครสู้กับโกลิอัท?", en: "Who fought Goliath?" },
  options: [
    { th: "ซาอูล", en: "Saul" },
    { th: "ดาวิด", en: "David" },
    { th: "โยนาธาน", en: "Jonathan" },
    { th: "เอลีอับ", en: "Eliab" },
  ],
  correctIndex: 1,
  scriptureRef: { bookId: "1SA", chapter: 17, verseStart: 45, verseEnd: 50 },
  weekNumber: 1,
  weeklyFocusId: "focus-w1",
  approvalStatus: "APPROVED",
};

const SAMPLE_TF: QuestionRecord = {
  id: "q-tf-1",
  type: "QUIZ_CLASH",
  format: "TRUE_FALSE",
  prompt: { th: "มาระโกสั้นที่สุด", en: "Mark is the shortest Gospel." },
  options: [
    { th: "จริง", en: "True" },
    { th: "เท็จ", en: "False" },
  ],
  correctIndex: 0,
  scriptureRef: { bookId: "MRK", chapter: 1, verseStart: 1 },
  weekNumber: 4,
  weeklyFocusId: null,
  approvalStatus: "APPROVED",
};

describe("Task 4: Quiz Clash Engine, 5 Server Lifelines & Bible Pack Formatter", () => {
  it("enforces Quiz turns 1/3/5 for PvE/1v1 and every round (1..8) for Raid", () => {
    expect([1, 2, 3, 4, 5, 6].map((t) => isQuizTurn(t, "PVE"))).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
    expect([1, 2, 3, 4, 5, 6].map((t) => isQuizTurn(t, "PVP_SHARED_BOSS"))).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].every((r) => isQuizTurn(r, "RAID"))).toBe(true);
  });

  it("formats Scripture references and book-chapter hints in active TH1971 / ESV pack", () => {
    expect(
      formatScriptureRef(SAMPLE_MCQ.scriptureRef, TH_PACK)
    ).toBe("1 ซามูเอล 17:45-50");
    expect(
      formatScriptureRef(SAMPLE_MCQ.scriptureRef, EN_PACK)
    ).toBe("1 Samuel 17:45-50");
    expect(formatScriptureRef(SAMPLE_TF.scriptureRef, EN_PACK)).toBe("Mark 1:1");
    expect(
      formatBookChapterHint({ bookId: "DAN", chapter: 6, verseStart: 10 }, TH_PACK)
    ).toBe("ดาเนียล 6");
    expect(
      formatBookChapterHint({ bookId: "DAN", chapter: 6, verseStart: 10 }, EN_PACK)
    ).toBe("Daniel 6");
  });

  it("strips correctIndex and applies ELIMINATE_TWO / EXTEND_TIMER / REVEAL_SCRIPTURE_HINT server-side", () => {
    const res = prepareClientQuestion(
      SAMPLE_MCQ,
      ["ELIMINATE_TWO", "EXTEND_TIMER", "REVEAL_SCRIPTURE_HINT"],
      TH_PACK,
      "th",
      1_000_000,
      42
    );

    expect("correctIndex" in res.payload).toBe(false);
    expect(res.payload.maskedIndices).toHaveLength(2);
    expect(res.payload.maskedIndices).not.toContain(SAMPLE_MCQ.correctIndex);
    // 15s base + 5s EXTEND_TIMER = 20s
    expect(res.payload.deadlineAtMs).toBe(1_020_000);
    expect(res.payload.bookChapterHint).toBe("1 ซามูเอล 17");

    // Deterministic for same seed
    const res2 = prepareClientQuestion(
      SAMPLE_MCQ,
      ["ELIMINATE_TWO"],
      TH_PACK,
      "th",
      1_000_000,
      42
    );
    expect(res2.payload.maskedIndices).toEqual(res.payload.maskedIndices);

    // ELIMINATE_TWO degrades gracefully to +4s on TRUE_FALSE
    const tfRes = prepareClientQuestion(
      SAMPLE_TF,
      ["ELIMINATE_TWO"],
      EN_PACK,
      "en",
      1_000_000,
      42
    );
    expect(tfRes.payload.maskedIndices).toEqual([]);
    expect(tfRes.payload.deadlineAtMs).toBe(1_014_000);
    expect(tfRes.payload.bookChapterHint).toBeNull();
  });

  it("grades speed tiers, Spirit stacking, SECOND_CHANCE, and reference-only misses", () => {
    const fastDouble = gradeQuizAnswer({
      question: SAMPLE_MCQ,
      choiceIndex: 1,
      issuedAtMs: 1_000,
      receivedAtMs: 4_200, // 3200ms <= 5000ms FAST
      currentCombo: 1,
      activeBuffs: ["DOUBLE_SPIRIT_NEXT"],
      hasSwordCarrier: true,
    });

    // combo: 1 + 1 + 1 (DOUBLE_SPIRIT_NEXT) = 3; base = 20 + 15 + 5 = 40; *1.15*1.5 = 69
    expect(fastDouble.isCorrect).toBe(true);
    expect(fastDouble.speedTier).toBe("FAST");
    expect(fastDouble.nextCombo).toBe(3);
    expect(fastDouble.spiritGain).toBe(69);
    expect(fastDouble.missedScriptureRef).toBeNull();

    const missedProtected = gradeQuizAnswer({
      question: SAMPLE_TF,
      choiceIndex: 1,
      issuedAtMs: 1_000,
      receivedAtMs: 3_000,
      currentCombo: 4,
      activeBuffs: ["SECOND_CHANCE"],
      hasSwordCarrier: false,
    });
    expect(missedProtected.isCorrect).toBe(false);
    expect(missedProtected.nextCombo).toBe(4);
    expect(missedProtected.spiritGain).toBe(5);
    expect(missedProtected.missedScriptureRef).toEqual(SAMPLE_TF.scriptureRef);

    const timedOut = gradeQuizAnswer({
      question: SAMPLE_TF,
      choiceIndex: 0,
      issuedAtMs: 1_000,
      receivedAtMs: 11_500, // > 10s
      currentCombo: 3,
      activeBuffs: [],
      hasSwordCarrier: false,
    });
    expect(timedOut.isTimeout).toBe(true);
    expect(timedOut.isCorrect).toBe(false);
    expect(timedOut.nextCombo).toBe(0);
  });

  it("resolves Turn Relic winner with 300ms tie-blessing window", () => {
    const p1 = gradeQuizAnswer({
      question: SAMPLE_MCQ,
      choiceIndex: 1,
      issuedAtMs: 1_000,
      receivedAtMs: 4_000,
      currentCombo: 0,
      activeBuffs: [],
      hasSwordCarrier: false,
    });
    const p2Close = gradeQuizAnswer({
      question: SAMPLE_MCQ,
      choiceIndex: 1,
      issuedAtMs: 1_000,
      receivedAtMs: 4_250,
      currentCombo: 0,
      activeBuffs: [],
      hasSwordCarrier: false,
    });
    const p2Slower = gradeQuizAnswer({
      question: SAMPLE_MCQ,
      choiceIndex: 1,
      issuedAtMs: 1_000,
      receivedAtMs: 5_000,
      currentCombo: 0,
      activeBuffs: [],
      hasSwordCarrier: false,
    });

    expect(resolveTurnRelicWinner(p1, p2Close)).toBe("TIE_BLESSING");
    expect(resolveTurnRelicWinner(p1, p2Slower)).toBe("P1");
    expect(resolveTurnRelicWinner(p2Slower, p1)).toBe("P2");
  });

  it("selects only APPROVED questions, prioritizes unseen 70/30 focus mix, and falls back least-recently-seen", () => {
    const pool: QuestionRecord[] = [
      ...Array.from({ length: 6 }, (_, i) => ({
        ...SAMPLE_MCQ,
        id: `focus-${i}`,
        weeklyFocusId: "focus-w1",
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        ...SAMPLE_TF,
        id: `evergreen-${i}`,
        weeklyFocusId: null,
      })),
      {
        ...SAMPLE_MCQ,
        id: "pending-never-serve",
        approvalStatus: "PENDING",
      },
    ];

    const seenTimestamps = new Map<string, number>([
      ["focus-0", 100],
      ["focus-1", 500],
    ]);

    const picked = selectMatchQuestions({
      pool,
      activeFocusId: "focus-w1",
      seenTimestamps,
      count: 3,
      rngState: 99,
    });

    expect(picked.selected).toHaveLength(3);
    expect(picked.selected.some((q) => q.id === "pending-never-serve")).toBe(false);
    expect(picked.selected.some((q) => q.id === "focus-0" || q.id === "focus-1")).toBe(
      false
    );

    // Exhausted unseen fallback -> picks least-recently-seen ('focus-0' at 100 before 'focus-1' at 500)
    const allSeen = new Map<string, number>(
      pool
        .filter((q) => q.approvalStatus === "APPROVED")
        .map((q, idx) => [q.id, (idx + 1) * 100])
    );
    const fallback = selectMatchQuestions({
      pool,
      activeFocusId: "focus-w1",
      seenTimestamps: allSeen,
      count: 3,
      rngState: 77,
    });
    expect(fallback.selected).toHaveLength(3);
    expect(fallback.selected.some((q) => q.id === "focus-0")).toBe(true);
  });
});
