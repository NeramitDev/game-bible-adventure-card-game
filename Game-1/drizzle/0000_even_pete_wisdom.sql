CREATE TABLE "battle_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"mode" varchar(24) NOT NULL,
	"room_code" varchar(8),
	"version" integer DEFAULT 1 NOT NULL,
	"state_json" jsonb NOT NULL,
	"turn" integer DEFAULT 1 NOT NULL,
	"status" varchar(24) DEFAULT 'ACTIVE' NOT NULL,
	"winner_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "churches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"invite_code" varchar(24) NOT NULL,
	"lat_approx" double precision,
	"lng_approx" double precision,
	"geofence_radius_m" integer DEFAULT 200 NOT NULL,
	"qr_secret" varchar(128) NOT NULL,
	"override_mode" varchar(32) DEFAULT 'AUTO' NOT NULL,
	"override_expires_at" timestamp with time zone,
	"timezone" varchar(64) DEFAULT 'Asia/Bangkok' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "churches_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "elder_blessings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"elder_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"week_key" varchar(10) NOT NULL,
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "elders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"display_name" varchar(64) NOT NULL,
	"magic_token_hash" varchar(128) NOT NULL,
	"token_expires_at" timestamp with time zone,
	"encouragement_note_i18n" jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "elders_magic_token_hash_unique" UNIQUE("magic_token_hash")
);
--> statement-breakpoint
CREATE TABLE "island_tiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"island_id" uuid NOT NULL,
	"q" integer NOT NULL,
	"r" integer NOT NULL,
	"tile_type" varchar(32) NOT NULL,
	"merged_into" varchar(32),
	"contributor_ids_json" jsonb NOT NULL,
	"is_unity_halo" boolean DEFAULT false NOT NULL,
	"week_key" varchar(10) NOT NULL,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "islands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"wellbeing_score" integer DEFAULT 0 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "islands_church_id_unique" UNIQUE("church_id")
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"type" varchar(24) NOT NULL,
	"format" varchar(16) NOT NULL,
	"prompt_i18n" jsonb NOT NULL,
	"options_i18n" jsonb NOT NULL,
	"correct_index" integer NOT NULL,
	"book_id" varchar(8) NOT NULL,
	"chapter" integer NOT NULL,
	"verse_start" integer NOT NULL,
	"verse_end" integer,
	"week_number" integer,
	"weekly_focus_id" uuid,
	"submitted_by_elder_id" uuid,
	"approval_status" varchar(16) DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raid_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raid_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"current_hp" integer DEFAULT 20 NOT NULL,
	"max_hp" integer DEFAULT 20 NOT NULL,
	"is_interceding" boolean DEFAULT false NOT NULL,
	"combo" integer DEFAULT 0 NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"boss_id" varchar(32) NOT NULL,
	"max_hp" integer NOT NULL,
	"current_hp" integer NOT NULL,
	"current_round" integer DEFAULT 1 NOT NULL,
	"round_deadline_at" timestamp with time zone,
	"status" varchar(24) DEFAULT 'LOBBY' NOT NULL,
	"room_code" varchar(8) NOT NULL,
	"projector_token_hash" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sanctuary_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"church_id" uuid NOT NULL,
	"day_key" varchar(10) NOT NULL,
	"week_key" varchar(10) NOT NULL,
	"method" varchar(24) NOT NULL,
	"physical_bible_verified" boolean DEFAULT false NOT NULL,
	"checked_in_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sanctuary_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" varchar(5) NOT NULL,
	"end_time" varchar(5) NOT NULL,
	"window_mode" varchar(32) NOT NULL,
	"label_i18n" jsonb NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telemetry_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"user_id" uuid,
	"event_name" varchar(48) NOT NULL,
	"props_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_cards" (
	"user_id" uuid NOT NULL,
	"card_id" varchar(32) NOT NULL,
	"is_awakened" boolean DEFAULT false NOT NULL,
	"deck_slot" integer,
	CONSTRAINT "user_cards_user_id_card_id_pk" PRIMARY KEY("user_id","card_id")
);
--> statement-breakpoint
CREATE TABLE "user_seen_questions" (
	"user_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"week_key" varchar(10) NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_seen_questions_user_id_question_id_week_key_pk" PRIMARY KEY("user_id","question_id","week_key")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"role" varchar(16) DEFAULT 'YOUTH' NOT NULL,
	"display_name" varchar(48) NOT NULL,
	"age_group" varchar(16) DEFAULT 'UNDER_20' NOT NULL,
	"parental_consent_accepted_at" timestamp with time zone,
	"pin_hash" text NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"pin_failed_attempts" integer DEFAULT 0 NOT NULL,
	"pin_locked_until" timestamp with time zone,
	"preferred_locale" varchar(8) DEFAULT 'th' NOT NULL,
	"preferred_bible_version" varchar(16) DEFAULT 'TH1971' NOT NULL,
	"avatar_json" jsonb DEFAULT '{"color":"gold","hair":"short","badge":"bookmark"}'::jsonb NOT NULL,
	"active_hero_id" varchar(32) DEFAULT 'worshipper' NOT NULL,
	"lamp_oil" integer DEFAULT 3 NOT NULL,
	"last_oil_reset_date" varchar(10) NOT NULL,
	"last_active_date" varchar(10) NOT NULL,
	"awakening_shards" integer DEFAULT 0 NOT NULL,
	"sword_carrier_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_focus" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"week_key" varchar(10) NOT NULL,
	"week_number" integer NOT NULL,
	"title_i18n" jsonb NOT NULL,
	"scripture_ref" jsonb NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "battle_matches" ADD CONSTRAINT "battle_matches_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_matches" ADD CONSTRAINT "battle_matches_winner_user_id_users_id_fk" FOREIGN KEY ("winner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elder_blessings" ADD CONSTRAINT "elder_blessings_elder_id_elders_id_fk" FOREIGN KEY ("elder_id") REFERENCES "public"."elders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elder_blessings" ADD CONSTRAINT "elder_blessings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elders" ADD CONSTRAINT "elders_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "island_tiles" ADD CONSTRAINT "island_tiles_island_id_islands_id_fk" FOREIGN KEY ("island_id") REFERENCES "public"."islands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "islands" ADD CONSTRAINT "islands_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_weekly_focus_id_weekly_focus_id_fk" FOREIGN KEY ("weekly_focus_id") REFERENCES "public"."weekly_focus"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_submitted_by_elder_id_elders_id_fk" FOREIGN KEY ("submitted_by_elder_id") REFERENCES "public"."elders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raid_participants" ADD CONSTRAINT "raid_participants_raid_id_raids_id_fk" FOREIGN KEY ("raid_id") REFERENCES "public"."raids"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raid_participants" ADD CONSTRAINT "raid_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raids" ADD CONSTRAINT "raids_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctuary_checkins" ADD CONSTRAINT "sanctuary_checkins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctuary_checkins" ADD CONSTRAINT "sanctuary_checkins_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sanctuary_schedules" ADD CONSTRAINT "sanctuary_schedules_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_events" ADD CONSTRAINT "telemetry_events_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_events" ADD CONSTRAINT "telemetry_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_cards" ADD CONSTRAINT "user_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_seen_questions" ADD CONSTRAINT "user_seen_questions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_seen_questions" ADD CONSTRAINT "user_seen_questions_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_focus" ADD CONSTRAINT "weekly_focus_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "elder_blessings_unique_idx" ON "elder_blessings" USING btree ("elder_id","user_id","week_key");--> statement-breakpoint
CREATE UNIQUE INDEX "island_tiles_coord_idx" ON "island_tiles" USING btree ("island_id","q","r");--> statement-breakpoint
CREATE UNIQUE INDEX "raid_participants_unique_idx" ON "raid_participants" USING btree ("raid_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sanctuary_checkins_daily_idx" ON "sanctuary_checkins" USING btree ("user_id","day_key");--> statement-breakpoint
CREATE UNIQUE INDEX "users_church_display_name_idx" ON "users" USING btree ("church_id","display_name");