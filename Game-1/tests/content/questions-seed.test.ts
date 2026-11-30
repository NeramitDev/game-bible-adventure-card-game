import { describe, expect, it } from "vitest";
import {
  QuestionSeedListSchema,
  assertNoForbiddenVerseKeys,
} from "@/content/schemas";
import { CANONICAL_BOOK_IDS } from "@/domain/shared/types";
import questionsSeedJson from "@/content/questions-seed.json";

describe("Game-1 4-Week Anchored + Evergreen Bilingual Question Seed", () => {
  it("contains zero forbidden verse-text fields and parses exactly 120 valid questions", () => {
    assertNoForbiddenVerseKeys(questionsSeedJson);
    const items = QuestionSeedListSchema.parse(questionsSeedJson);
    expect(items).toHaveLength(120);

    const uniqueIds = new Set(items.map((q) => q.id));
    expect(uniqueIds.size).toBe(120);
  });

  it("matches exact 4-week + evergreen breakdown (20 Quiz + 7 Cipher per week, 12 Evergreen)", () => {
    const items = QuestionSeedListSchema.parse(questionsSeedJson);

    for (const week of [1, 2, 3, 4] as const) {
      const weekItems = items.filter((q) => q.weekNumber === week);
      expect(weekItems.filter((q) => q.type === "QUIZ_CLASH")).toHaveLength(20);
      expect(weekItems.filter((q) => q.type === "DAILY_CIPHER")).toHaveLength(7);
    }

    const evergreen = items.filter((q) => q.weekNumber === null);
    expect(evergreen).toHaveLength(12);
    expect(evergreen.every((q) => q.type === "QUIZ_CLASH")).toBe(true);
  });

  it("maintains ~65% MCQ_4 / ~35% TRUE_FALSE mix and balanced answer distributions", () => {
    const items = QuestionSeedListSchema.parse(questionsSeedJson);
    const mcq = items.filter((q) => q.format === "MCQ_4");
    const tf = items.filter((q) => q.format === "TRUE_FALSE");

    expect(mcq.length).toBeGreaterThanOrEqual(72);
    expect(mcq.length).toBeLessThanOrEqual(84);
    expect(tf.length).toBeGreaterThanOrEqual(36);
    expect(tf.length).toBeLessThanOrEqual(48);

    for (const item of tf) {
      expect(item.options).toEqual([
        { th: "จริง", en: "True" },
        { th: "เท็จ", en: "False" },
      ]);
    }

    const trueCount = tf.filter((q) => q.correctIndex === 0).length;
    const falseCount = tf.filter((q) => q.correctIndex === 1).length;
    expect(trueCount).toBeGreaterThanOrEqual(Math.floor(tf.length * 0.35));
    expect(falseCount).toBeGreaterThanOrEqual(Math.floor(tf.length * 0.35));

    for (const idx of [0, 1, 2, 3]) {
      expect(mcq.filter((q) => q.correctIndex === idx).length).toBeGreaterThanOrEqual(12);
    }
  });

  it("uses valid canonical bookIds and contains no literal ellipsis verse-quote blocks", () => {
    const items = QuestionSeedListSchema.parse(questionsSeedJson);
    for (const item of items) {
      expect(CANONICAL_BOOK_IDS).toContain(item.scriptureRef.bookId);
      expect(item.prompt.en).not.toContain("...");
      expect(item.prompt.th).not.toContain("...");
    }
  });
});
