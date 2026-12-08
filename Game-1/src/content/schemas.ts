import { z } from "zod";
import {
  BIBLE_VERSION_CODES,
  CANONICAL_BOOK_IDS,
} from "@/domain/shared/types";

const FORBIDDEN_VERSE_KEYS = new Set([
  "versetext",
  "fulltext",
  "verses",
  "passage",
  "passagetext",
  "scripturetext",
]);

const MAX_VERSE_CHECK_DEPTH = 20;

/**
 * Guards against storing full Scripture verse text in content catalogs or packs.
 */
export function assertNoForbiddenVerseKeys(
  value: unknown,
  path = "root",
  depth = 0,
): void {
  if (depth > MAX_VERSE_CHECK_DEPTH) {
    throw new Error(
      `Maximum nesting depth (${MAX_VERSE_CHECK_DEPTH}) exceeded at ${path}`,
    );
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertNoForbiddenVerseKeys(item, `${path}[${index}]`, depth + 1),
    );
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      const normalized = key.replace(/[_-]/g, "").toLowerCase();
      if (FORBIDDEN_VERSE_KEYS.has(normalized)) {
        throw new Error(
          `Forbidden verse-text field "${key}" detected at ${path}.${key}`,
        );
      }
      assertNoForbiddenVerseKeys(nested, `${path}.${key}`, depth + 1);
    }
  }
}

export const LocalizedTextSchema = z.object({
  th: z.string().min(1).max(220),
  en: z.string().min(1).max(220),
});

export const BookIdSchema = z.enum(CANONICAL_BOOK_IDS);

export const ScriptureRefSchema = z.object({
  bookId: BookIdSchema,
  chapter: z.number().int().min(1).max(150),
  verseStart: z.number().int().min(1).max(176),
  verseEnd: z.number().int().min(1).max(176).optional(),
});

export const QuizBuffTypeSchema = z.enum([
  "ELIMINATE_TWO",
  "EXTEND_TIMER",
  "REVEAL_SCRIPTURE_HINT",
  "SECOND_CHANCE",
  "DOUBLE_SPIRIT_NEXT",
]);

export const HeroArchetypeIdSchema = z.enum([
  "worshipper",
  "intercessor",
  "messenger",
  "servant_builder",
]);

export const HeroSchema = z.object({
  id: HeroArchetypeIdSchema,
  name: LocalizedTextSchema,
  role: LocalizedTextSchema,
  baseHp: z.number().int().min(10).max(40),
  heroPowerCost: z.number().int().min(0).max(5),
  heroPowerTitle: LocalizedTextSchema,
  heroPowerDesc: LocalizedTextSchema,
  heroPowerQuizBuff: QuizBuffTypeSchema.optional(),
  awakenedTitle: LocalizedTextSchema,
  awakenedDesc: LocalizedTextSchema,
});

export const HeroCatalogSchema = z.array(HeroSchema).length(4);

export const CardIdSchema = z.enum([
  "david",
  "esther",
  "daniel",
  "peter",
  "paul",
  "nehemiah",
  "moses",
  "ruth",
  "joshua",
  "hannah",
  "elijah",
  "mary",
]);

export const CardKeywordSchema = z.enum([
  "Battlecry",
  "Taunt",
  "Shield",
  "Heal",
  "Inspire",
  "Discover",
]);

export const CardSchema = z.object({
  id: CardIdSchema,
  name: LocalizedTextSchema,
  isStarter: z.boolean(),
  cost: z.number().int().min(1).max(7),
  baseAtk: z.number().int().min(0).max(10),
  baseHp: z.number().int().min(1).max(12),
  awakenedAtk: z.number().int().min(0).max(12),
  awakenedHp: z.number().int().min(1).max(14),
  keyword: CardKeywordSchema,
  baseDesc: LocalizedTextSchema,
  awakenedDesc: LocalizedTextSchema,
  baseQuizBuff: QuizBuffTypeSchema.optional(),
  awakenedQuizBuff: QuizBuffTypeSchema.optional(),
  scriptureRef: ScriptureRefSchema,
});

export const CardCatalogSchema = z.array(CardSchema).length(12);

export const BasicTileTypeSchema = z.enum([
  "prayer_tent",
  "worship_camp",
  "word_scroll",
  "fellowship_fire",
  "water_dam",
  "garden_plot",
]);

export const MergedLandmarkTypeSchema = z.enum([
  "upper_room",
  "lighthouse_tower",
  "agape_feast_hall",
  "youth_cell_hub",
  "sanctuary_amphitheater",
]);

export const MergeRecipeSchema = z.object({
  id: MergedLandmarkTypeSchema,
  name: LocalizedTextSchema,
  ingredients: z.array(BasicTileTypeSchema).min(2).max(3),
  wellbeingBonus: z.number().int().min(1).max(30),
  xpReward: z.number().int().min(10).max(200),
  effectDesc: LocalizedTextSchema,
});

export const MergeCatalogSchema = z.array(MergeRecipeSchema).length(5);

export const BossIdSchema = z.enum([
  "goliath_of_doubt",
  "walls_of_fear",
  "storm_of_anxiety",
  "wilderness_fatigue",
]);

export const BossSchema = z.object({
  id: BossIdSchema,
  weekNumber: z.number().int().min(1).max(4),
  name: LocalizedTextSchema,
  pveHp: z.number().int().min(10).max(60),
  pveAtk: z.number().int().min(1).max(8),
  startingBarriers: z.number().int().min(0).max(2),
  barrierHp: z.number().int().min(0).max(8),
  mechanicDesc: LocalizedTextSchema,
});

export const BossCatalogSchema = z.array(BossSchema).length(4);

export const MascotIdSchema = z.enum([
  "chai_beaver",
  "eli_dove",
  "mimi_lamb",
  "toby_beaver",
]);

export const MascotSchema = z.object({
  id: MascotIdSchema,
  name: LocalizedTextSchema,
  species: z.enum(["beaver", "dove", "lamb"]),
  flavorDesc: LocalizedTextSchema,
});

export const MascotCatalogSchema = z.array(MascotSchema).length(4);

export const RelicIdSchema = z.enum([
  "shield_of_faith",
  "davids_sling",
  "oil_lamp",
  "scroll_of_wisdom",
]);

export const RelicSchema = z.object({
  id: RelicIdSchema,
  name: LocalizedTextSchema,
  effectDesc: LocalizedTextSchema,
});

export const RelicCatalogSchema = z.array(RelicSchema).length(4);

export const BibleVersionCodeSchema = z.enum(BIBLE_VERSION_CODES);

export const BiblePackManifestSchema = z.object({
  defaults: z.object({
    th: BibleVersionCodeSchema,
    en: BibleVersionCodeSchema,
  }),
  versions: z
    .array(
      z.object({
        code: BibleVersionCodeSchema,
        locale: z.enum(["th", "en"]),
        label: z.string().min(1).max(80),
        shortLabel: z.string().min(1).max(16),
      })
    )
    .length(4),
});

export const BookEntrySchema = z.object({
  name: z.string().min(1).max(60),
  abbr: z.string().min(1).max(20),
});

export const BiblePackSchema = z.object({
  versionCode: BibleVersionCodeSchema,
  locale: z.enum(["th", "en"]),
  displayName: z.string().min(1).max(80),
  refTemplate: z.string().min(3).max(40),
  books: z.record(BookIdSchema, BookEntrySchema),
});

export const QuestionSeedItemSchema = z
  .object({
    id: z.string().min(3).max(64),
    type: z.enum(["QUIZ_CLASH", "DAILY_CIPHER", "SERMON_ECHO"]),
    format: z.enum(["MCQ_4", "TRUE_FALSE"]),
    weekNumber: z.number().int().min(1).max(4).nullable(),
    prompt: LocalizedTextSchema,
    options: z.array(LocalizedTextSchema).min(2).max(4),
    correctIndex: z.number().int().min(0).max(3),
    scriptureRef: ScriptureRefSchema,
  })
  .superRefine((val, ctx) => {
    const expectedLen = val.format === "MCQ_4" ? 4 : 2;
    if (val.options.length !== expectedLen) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${val.format} requires exactly ${expectedLen} options`,
      });
    }
    if (val.correctIndex >= expectedLen) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `correctIndex ${val.correctIndex} out of range for ${val.format}`,
      });
    }
  });

export const QuestionSeedListSchema = z.array(QuestionSeedItemSchema);
