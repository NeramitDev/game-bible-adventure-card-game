import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type {
  AgeGroup,
  ApprovalStatus,
  BibleVersionCode,
  BattleMode,
  HeroArchetypeId,
  Locale,
  LocalizedText,
  MatchStatus,
  OverrideMode,
  QuestionType,
  QuizFormat,
  SanctuaryWindowStatus,
  ScriptureRef,
  UserRole,
} from "@/domain/shared/types";

export const churches = pgTable("churches", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  inviteCode: varchar("invite_code", { length: 24 }).notNull().unique(),
  latApprox: doublePrecision("lat_approx"),
  lngApprox: doublePrecision("lng_approx"),
  geofenceRadiusM: integer("geofence_radius_m").notNull().default(200),
  qrSecret: varchar("qr_secret", { length: 128 }).notNull(),
  overrideMode: varchar("override_mode", { length: 32 })
    .$type<OverrideMode>()
    .notNull()
    .default("AUTO"),
  overrideExpiresAt: timestamp("override_expires_at", { withTimezone: true }),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Bangkok"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sanctuarySchedules = pgTable("sanctuary_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: varchar("start_time", { length: 5 }).notNull(),
  endTime: varchar("end_time", { length: 5 }).notNull(),
  windowMode: varchar("window_mode", { length: 32 })
    .$type<Exclude<SanctuaryWindowStatus, "AT_HOME">>()
    .notNull(),
  labelI18n: jsonb("label_i18n").$type<LocalizedText>().notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    churchId: uuid("church_id")
      .notNull()
      .references(() => churches.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 16 }).$type<UserRole>().notNull().default("YOUTH"),
    displayName: varchar("display_name", { length: 48 }).notNull(),
    ageGroup: varchar("age_group", { length: 16 })
      .$type<AgeGroup>()
      .notNull()
      .default("UNDER_20"),
    parentalConsentAcceptedAt: timestamp("parental_consent_accepted_at", {
      withTimezone: true,
    }),
    pinHash: text("pin_hash").notNull(),
    sessionVersion: integer("session_version").notNull().default(1),
    pinFailedAttempts: integer("pin_failed_attempts").notNull().default(0),
    pinLockedUntil: timestamp("pin_locked_until", { withTimezone: true }),
    preferredLocale: varchar("preferred_locale", { length: 8 })
      .$type<Locale>()
      .notNull()
      .default("th"),
    preferredBibleVersion: varchar("preferred_bible_version", { length: 16 })
      .$type<BibleVersionCode>()
      .notNull()
      .default("TH1971"),
    avatarJson: jsonb("avatar_json")
      .$type<{ color: string; hair: string; badge: string }>()
      .notNull()
      .default({ color: "gold", hair: "short", badge: "bookmark" }),
    activeHeroId: varchar("active_hero_id", { length: 32 })
      .$type<HeroArchetypeId>()
      .notNull()
      .default("worshipper"),
    lampOil: integer("lamp_oil").notNull().default(3),
    lastOilResetDate: varchar("last_oil_reset_date", { length: 10 }).notNull(),
    lastActiveDate: varchar("last_active_date", { length: 10 }).notNull(),
    awakeningShards: integer("awakening_shards").notNull().default(0),
    swordCarrierUntil: timestamp("sword_carrier_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("users_church_display_name_idx").on(t.churchId, t.displayName)]
);

export const userCards = pgTable(
  "user_cards",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cardId: varchar("card_id", { length: 32 }).notNull(),
    isAwakened: boolean("is_awakened").notNull().default(false),
    deckSlot: integer("deck_slot"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.cardId] })]
);

export const elders = pgTable("elders", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  displayName: varchar("display_name", { length: 64 }).notNull(),
  magicTokenHash: varchar("magic_token_hash", { length: 128 }).notNull().unique(),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  encouragementNoteI18n: jsonb("encouragement_note_i18n").$type<LocalizedText>(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const elderBlessings = pgTable(
  "elder_blessings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    elderId: uuid("elder_id")
      .notNull()
      .references(() => elders.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekKey: varchar("week_key", { length: 10 }).notNull(),
    scannedAt: timestamp("scanned_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("elder_blessings_unique_idx").on(t.elderId, t.userId, t.weekKey),
  ]
);

export const weeklyFocus = pgTable("weekly_focus", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  weekKey: varchar("week_key", { length: 10 }).notNull(),
  weekNumber: integer("week_number").notNull(),
  titleI18n: jsonb("title_i18n").$type<LocalizedText>().notNull(),
  scriptureRef: jsonb("scripture_ref").$type<ScriptureRef>().notNull(),
  isActive: boolean("is_active").notNull().default(false),
});

export const questions = pgTable("questions", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 24 }).$type<QuestionType>().notNull(),
  format: varchar("format", { length: 16 }).$type<QuizFormat>().notNull(),
  promptI18n: jsonb("prompt_i18n").$type<LocalizedText>().notNull(),
  optionsI18n: jsonb("options_i18n").$type<LocalizedText[]>().notNull(),
  correctIndex: integer("correct_index").notNull(),
  bookId: varchar("book_id", { length: 8 }).notNull(),
  chapter: integer("chapter").notNull(),
  verseStart: integer("verse_start").notNull(),
  verseEnd: integer("verse_end"),
  weekNumber: integer("week_number"),
  weeklyFocusId: uuid("weekly_focus_id").references(() => weeklyFocus.id, {
    onDelete: "set null",
  }),
  submittedByElderId: uuid("submitted_by_elder_id").references(() => elders.id, {
    onDelete: "set null",
  }),
  approvalStatus: varchar("approval_status", { length: 16 })
    .$type<ApprovalStatus>()
    .notNull()
    .default("PENDING"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const userSeenQuestions = pgTable(
  "user_seen_questions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    weekKey: varchar("week_key", { length: 10 }).notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionId, t.weekKey] })]
);

export const islands = pgTable("islands", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" })
    .unique(),
  wellbeingScore: integer("wellbeing_score").notNull().default(0),
  xp: integer("xp").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const islandTiles = pgTable(
  "island_tiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    islandId: uuid("island_id")
      .notNull()
      .references(() => islands.id, { onDelete: "cascade" }),
    q: integer("q").notNull(),
    r: integer("r").notNull(),
    tileType: varchar("tile_type", { length: 32 }).notNull(),
    mergedInto: varchar("merged_into", { length: 32 }),
    contributorIdsJson: jsonb("contributor_ids_json").$type<string[]>().notNull(),
    isUnityHalo: boolean("is_unity_halo").notNull().default(false),
    weekKey: varchar("week_key", { length: 10 }).notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("island_tiles_coord_idx").on(t.islandId, t.q, t.r)]
);

export const battleMatches = pgTable("battle_matches", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  mode: varchar("mode", { length: 24 }).$type<BattleMode>().notNull(),
  roomCode: varchar("room_code", { length: 8 }),
  version: integer("version").notNull().default(1),
  stateJson: jsonb("state_json").$type<Record<string, unknown>>().notNull(),
  turn: integer("turn").notNull().default(1),
  status: varchar("status", { length: 24 })
    .$type<MatchStatus>()
    .notNull()
    .default("ACTIVE"),
  winnerUserId: uuid("winner_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const raids = pgTable("raids", {
  id: uuid("id").defaultRandom().primaryKey(),
  churchId: uuid("church_id")
    .notNull()
    .references(() => churches.id, { onDelete: "cascade" }),
  bossId: varchar("boss_id", { length: 32 }).notNull(),
  maxHp: integer("max_hp").notNull(),
  currentHp: integer("current_hp").notNull(),
  currentRound: integer("current_round").notNull().default(1),
  roundDeadlineAt: timestamp("round_deadline_at", { withTimezone: true }),
  status: varchar("status", { length: 24 })
    .$type<"LOBBY" | "ACTIVE" | "PAUSED_WORSHIP" | "VICTORY" | "ENDED">()
    .notNull()
    .default("LOBBY"),
  roomCode: varchar("room_code", { length: 8 }).notNull(),
  projectorTokenHash: varchar("projector_token_hash", { length: 128 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const raidParticipants = pgTable(
  "raid_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    raidId: uuid("raid_id")
      .notNull()
      .references(() => raids.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currentHp: integer("current_hp").notNull().default(20),
    maxHp: integer("max_hp").notNull().default(20),
    isInterceding: boolean("is_interceding").notNull().default(false),
    combo: integer("combo").notNull().default(0),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("raid_participants_unique_idx").on(t.raidId, t.userId)]
);

export const sanctuaryCheckins = pgTable(
  "sanctuary_checkins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    churchId: uuid("church_id")
      .notNull()
      .references(() => churches.id, { onDelete: "cascade" }),
    dayKey: varchar("day_key", { length: 10 }).notNull(),
    weekKey: varchar("week_key", { length: 10 }).notNull(),
    method: varchar("method", { length: 24 })
      .$type<"QR_PIN" | "QR_WITH_GPS">()
      .notNull(),
    physicalBibleVerified: boolean("physical_bible_verified").notNull().default(false),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("sanctuary_checkins_daily_idx").on(t.userId, t.dayKey)]
);

export const telemetryEvents = pgTable(
  "telemetry_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    churchId: uuid("church_id")
      .notNull()
      .references(() => churches.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    eventName: varchar("event_name", { length: 48 }).notNull(),
    propsJson: jsonb("props_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("telemetry_events_lookup_idx").on(
      t.churchId,
      t.userId,
      t.eventName,
      t.createdAt,
    ),
  ],
);
