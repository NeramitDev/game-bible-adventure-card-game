# Plan.md — Bible Adventure: Game-1 (Pilot Slice v1 Canonical Execution Plan)

> **Canonical Execution Plan:** This file (`Game-1/Plan.md`) is the **single live execution plan** for both Antigravity and Claude Code CLI (`./AGENTS.md`, `./DESIGN.md`, `../docs/superpowers/specs/2026-11-26-sanctuary-core-mvp-design.md`). Earlier `../docs/superpowers/plans/*.md` files are archived brainstorming outputs.
> **Working Directory:** Run ALL commands from `Bible-Adventure/Game-1/`. Claim the `Owner` column in the tracker below before starting a task, and update checkboxes (`- [x]`) ONLY after all verification scripts for that task pass.

**Goal:** Deliver **Game-1 (Pilot Slice v1, 8–10 weeks)** of *Bible Adventure ("Sanctuary Core")*—a mobile-first bilingual (TH/EN) Web PWA with PvE Symbolic Trials, 1v1 Shared-Boss Clash Race, Sunday Live Boss Raid + 16:9 Projector Mode, 37-Hex Shared Church Island Lite (5 core merges), 3-state Sanctuary Window (`WORSHIP_LOCK` hard pause), lazy Bible version packs (`TH1971`/`ESV` defaults, Book Names & Refs only), Printable & Magic-Link Elder QR, and PDPA-hardened Leader/Auth controls.

**Tech Stack (Pinned):** Next.js `15.x` (`create-next-app@15`), React `19.x`, TypeScript (`strict: true`), Tailwind CSS `^4` (`@theme` in `src/app/globals.css`), PostgreSQL `16`, Drizzle ORM + `drizzle-kit` (migrations only—NEVER `drizzle-kit push`), Zod, Vitest (`node`, `jsdom`, `@testing-library/react`), Playwright, ESLint (domain purity rules), Framer Motion + 2D SVG, Docker Compose + Caddy.

## Global Constraints & Review Focus

- **Constraints:** `Asia/Bangkok` timezone & `weekKeyBkk(nowUtc)` (Monday ISO `YYYY-Www`); `3` Lamp Oil/day (`0` Oil for Sparring/Raid); zero full Bible text or copyrighted phrasing overrides; POST-body-only transient GPS (`<= 200m`, never logged); QR/PIN authoritative check-in; zero Biblical-vs-Biblical combat (`barriers` = Boss-owned `Taunt` units only); `WORSHIP_LOCK` immediate hard pause (`PAUSED_WORSHIP`); `APPROVED`-only questions; `npm run` scripts only; **NEVER `git commit` or `git push` unless explicitly requested by the user**.
- **Review Focus (Pinned Tests):**
  1. Clock tampering, `ELIMINATE_TWO` secrecy & `battle_matches.version` optimistic lock (**Task 4, Task 8**).
  2. Real-Postgres `FOR UPDATE` 37-hex concurrency (**Task 9**).
  3. Next.js 15 SSE (`globalThis`, `force-dynamic`, `20s` heartbeat, abort cleanup), Raid reboot rehydration & `WORSHIP_LOCK` hard pause/refund (**Task 7, 8, 9, 12**).
  4. Lazy Bible pack static-map allowlist (`400`) & client failed-fetch fallback (**Task 7, 10**).
  5. PDPA `ageGroup` consent, `5`-fail/15m IP+account PIN lockout, `>= 12`-char Leader passphrase, `weekKeyBkk()`, and `WORSHIP_LOCK` schedule overlap (**Task 3, 7**).

---

## Task Status Tracker (Single-Writer Lock via `Owner`)

| Task | Scope Summary | Status | Owner | Verified Via |
|---|---|---|---|---|
| **Task 1** | Scaffold, Pinned Deps, ESLint Purity, Test PG & Schema | `[x]` | `Antigravity` | `typecheck, lint, test:unit (6/6), db:generate` |
| **Task 2** | 120 Bilingual Questions Seed & Pastor Review Gate | `[x]` | `Antigravity` | `typecheck, lint, test:unit (10/10)` |
| **Task 3** | Domain Types + Economy, `weekKeyBkk()`, Scheduler & Presence | `[x]` | `Antigravity` | `typecheck, lint, test:unit (15/15)` |
| **Task 4** | Domain: Quiz Clash (1/3/5 & Raid), 5 Lifelines & Pack Formatter | `[x]` | `Antigravity` | `typecheck, lint, test:unit (21/21)` |
| **Task 5** | Domain: Unified Battle Reducer `step(state, action, nowMs)` | `[x]` | `Antigravity` | `typecheck, lint, test:unit (26/26)` |
| **Task 6** | Domain: 37-Hex Shared Church Island Lite (5 Merges) | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (6 files / 31 tests PASS) |
| **Task 7** | Server: Hardened Auth/PDPA, Leader Bootstrap, SSE & Pack API | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (31/31), `test:int` (7/7) |
| **Task 8** | Server: Battle Service (`version` lock, Pause), Cipher & Deck | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (31/31), `test:int` (14/14) |
| **Task 9A** | Server: Transactional Island & Sanctuary Presence APIs | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (31/31), `test:int` (18/18) |
| **Task 9B** | Server: Boot-Rehydrating Raid Ticker, Elder QR & Leader APIs | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (31/31), `test:int` (22/22) |
| **Task 10A** | UI Foundation: Tokens, `<GameAsset>` Manifest, Auth, Tutorial & Dropdown | `[x]` | `Antigravity` | `assets:manifest`, `typecheck`, `lint`, `test:unit` (36/36), `test:int` (22/22) |
| **Task 10B** | UI Hub: 37-Hex Island SVG, Daily Cipher, Deck & Check-in | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (40/40), `test:int` (22/22) |
| **Task 11** | UI Combat: Arena (PvE/1v1), Raid Client & Dark 16:9 Projector | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (44/44), `test:int` (22/22), `build` |
| **Task 12** | UI/Ops: Elder Printable QR, Leader Panel, Playwright E2E & VPS | `[x]` | `Antigravity` | `typecheck`, `lint`, `test:unit` (44/44), `test:int` (22/22), `build`, `test:e2e` (1/1) |

---

### Task 1: Project Scaffold, Pinned Deps, ESLint Domain Purity, Test Postgres & Schema

**Files:** `package.json`, `tsconfig.json`, `next.config.ts` (`output: 'standalone'`), `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `drizzle.config.ts`, `docker-compose.test.yml`, `.env.example`, `src/app/globals.css`, `src/domain/shared/types.ts`, `src/content/{schemas.ts,balance.ts,heroes.json,cards.json,merges.json,bosses.json,mascots.json,relics.json}`, `src/content/bible-packs/{manifest,TH1971,THSV11,ESV,NIV}.json`, `src/i18n/{th,en}.json`, `src/server/db/{index.ts,schema.ts}`, `tests/setup-pg.ts`, `tests/content/catalogs.test.ts`

- [x] **Step 1:** Scaffold Next.js `15.x` + React `19.x` + Tailwind v4 (`@theme` tokens matching `./DESIGN.md` §2) + exact pinned `package.json` scripts:
  `typecheck`, `lint`, `test:unit`, `test:int`, `test:e2e`, `db:up`, `db:migrate`, `db:seed`, `prebuild`, `build`.
  Configure ESLint `no-restricted-imports` & `no-restricted-globals`/`syntax` on `src/domain/**` (forbidding `next`, `react`, `drizzle-orm`, `postgres`, `node:*`, `window`, `document`, `Math.random`, `Date.now`). Configure `vitest.config.ts` with `unit` (`node` + `jsdom`) and `int` (`fileParallelism: false`) projects + `tests/setup-pg.ts` asserting `DATABASE_URL` uses port `5433` and `_test` DB name.
- [x] **Step 2:** Write failing `tests/content/catalogs.test.ts` asserting `4` Heroes (`worshipper`, `intercessor`, `messenger`, `servant_builder`), `12` Cards (`8` starters + `4` unlockables), `5` Core Merges (`upper_room`, `lighthouse_tower`, `agape_feast_hall`, `youth_cell_hub`, `sanctuary_amphitheater`), `4` Bosses, `4` Mascots, `4` Relics (`relics.json`), and `4` Bible packs (`TH1971`, `THSV11`, `ESV`, `NIV`) pass Zod with zero full verse text.
- [x] **Step 3:** Run `npm run test:unit -- tests/content/catalogs.test.ts` → Expected: FAIL.
- [x] **Step 4:** Author `src/domain/shared/types.ts`, `schemas.ts`, `balance.ts`, all JSON catalogs, 4 book-name Bible packs, i18n JSONs, and `src/server/db/schema.ts` (including `users.ageGroup`, `users.parentalConsentAcceptedAt`, `users.sessionVersion`, `users.pinFailedAttempts`, `users.pinLockedUntil`, `UNIQUE(church_id, display_name)`, `userSeenQuestions`, `battleMatches.version`, `elders.magicTokenHash`, `raids.projectorTokenHash`).
- [x] **Step 5:** Run `npm run typecheck && npm run lint && npm run test:unit -- tests/content/catalogs.test.ts` and generate initial SQL migration (`npx drizzle-kit generate`) → Expected: PASS.

---

### Task 2: 4-Week Bilingual Question Bank (120 Qs) & Pastor Review Gate

**Files:** `src/content/questions-seed.json`, `src/server/db/seed.ts`, `docs/PASTOR_CONTENT_REVIEW.md`, `tests/content/questions-seed.test.ts`

- [x] **Step 1:** Write failing `tests/content/questions-seed.test.ts` asserting exact count **`120`** bilingual `{ th, en }` questions (`80` `QUIZ_CLASH` + `28` `DAILY_CIPHER` across Weeks 1–4 *"Anchored"* + `12` Evergreen `QUIZ_CLASH`), both `MCQ_4` (~65%) and `TRUE_FALSE` (~35%), every `bookId` present in all 4 Bible packs, and zero full verse quotes / prompts `> 220` chars.
- [x] **Step 2:** Run `npm run test:unit -- tests/content/questions-seed.test.ts` → Expected: FAIL.
- [x] **Step 3:** Author `questions-seed.json` (`ESV`-aligned EN → `TH1971`-aligned translation-neutral TH), idempotent `src/server/db/seed.ts` (marking seeded questions `APPROVED` once Pastor sign-off checklist passes; defaulting new Elder submissions to `PENDING`), and `docs/PASTOR_CONTENT_REVIEW.md`.
- [x] **Step 4:** Run `npm run test:unit -- tests/content/questions-seed.test.ts` → Expected: PASS.

---

### Task 3: Domain Engine — Contracts, Economy, `weekKeyBkk()`, Scheduler & Presence

**Files:** `src/domain/shared/time.ts`, `src/domain/economy/lamp-oil.ts`, `src/domain/sanctuary/{scheduler.ts,presence.ts}`, `tests/domain/economy-sanctuary.test.ts`

- [x] **Step 0 (Contracts):** Define and export all economy & sanctuary types/interfaces in `src/domain/shared/types.ts` (`OverrideMode`, `SanctuaryWindowStatus`, `SanctuaryScheduleRule`, `LampOilState`, `LatLng`) before writing tests.
- [x] **Step 1:** Write failing `tests/domain/economy-sanctuary.test.ts` covering `weekKeyBkk(nowUtc)` (Sun `23:59 ICT` vs Mon `00:00 ICT`), `16:59/17:00 UTC` Lamp Oil reset, Grace Return (`>= 3` days), expired overrides, `WORSHIP_LOCK` beating overlapping `SANCTUARY_OPEN` (Review Focus #5), `<= 200m` Haversine, and 5-min rotating PIN (`HMAC-TOTP`).
- [x] **Step 2:** Run `npm run test:unit -- tests/domain/economy-sanctuary.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement pure modules (`time.ts`, `lamp-oil.ts`, `scheduler.ts`, `presence.ts`).
- [x] **Step 4:** Run `npm run lint && npm run test:unit -- tests/domain/economy-sanctuary.test.ts` → Expected: PASS.

---

### Task 4: Domain Engine — Quiz Clash (Turns 1/3/5 & Raid), 5 Lifelines & Pack Formatter

**Files:** `src/domain/quiz/{engine.ts,bible-pack.ts}`, `tests/domain/quiz.test.ts`

- [x] **Step 0 (Contracts):** Export `QuizBuffType`, `QuestionRecord`, `ClientQuestionPayload`, `QuizGradeResult`, and `TurnRelicAward` in `src/domain/shared/types.ts`.
- [x] **Step 1:** Write failing `tests/domain/quiz.test.ts` covering `MCQ_4` (`15s`/`<= 5s` FAST) vs `TRUE_FALSE` (`10s`/`<= 3.5s` FAST), server-side `ELIMINATE_TWO` masking + `+4s` degradation on `TRUE_FALSE` with zero `correctIndex` leakage (Review Focus #1), all 5 `QuizBuff` behaviors, `300ms` `TIE_BLESSING`, `APPROVED`-only enforcement, `seenQuestionIds` exclusion with least-recently-seen fallback, and `70/30` focus weighting.
- [x] **Step 2:** Run `npm run test:unit -- tests/domain/quiz.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement `quiz/engine.ts` and `quiz/bible-pack.ts` with deterministic Mulberry32 PRNG.
- [x] **Step 4:** Run `npm run lint && npm run test:unit -- tests/domain/quiz.test.ts` → Expected: PASS.

---

### Task 5: Domain Engine — Unified Pure Battle Reducer (`step()`)

**Files:** `src/domain/battle/engine.ts`, `tests/domain/battle.test.ts`

- [x] **Step 0 (Contracts):** Export `BattleState` (including `rngState: number`, `pausedFromPhase`, `pausedRemainingMs`), `BattleAction` (`SUBMIT_ANSWER | PLAY_CARD | USE_HERO_POWER | TRIGGER_TRANSFORM | READY_PHASE | PAUSE_FOR_WORSHIP | RESUME_FROM_WORSHIP | TICK`), `BattleDomainEvent`, `RaidState`, and `RaidStepResult` in `src/domain/shared/types.ts`.
- [x] **Step 1:** Write failing `tests/domain/battle.test.ts` covering `8`-card deck validation, Mana curve (`2..7`), Quiz strictly on Turns `1, 3, 5` for PvE/1v1 vs every round (`8`) for Raid, simultaneous **1v1 Shared-Boss Clash Race** (zero Biblical-vs-Biblical combat; `barriers` = Boss-owned only), no summoning sickness, `Taunt`, Transform (`100` Spirit, 2 turns), QuizBuff grants, `{ type: 'TICK' }` deterministic advance using `state.rngState`, `{ type: 'PAUSE_FOR_WORSHIP' }` freezing `pausedRemainingMs` (with `{ type: 'TICK' }` no-op while `PAUSED_WORSHIP`), and 15-player Raid 8-round victory/loss math.
- [x] **Step 2:** Run `npm run test:unit -- tests/domain/battle.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement pure reducer `step(state, action, nowMs)` and `computeRaidRoundOutcome(...)`.
- [x] **Step 4:** Run `npm run lint && npm run test:unit -- tests/domain/battle.test.ts` → Expected: PASS.

---

### Task 6: Domain Engine — 37-Hex Shared Church Island Lite

**Files:** `src/domain/island/engine.ts`, `tests/domain/island.test.ts`

- [x] **Step 0 (Contracts):** Export `BasicTileType`, `MergedLandmarkType`, `IslandTileState`, `MergeHint`, and `IslandPlaceResult` using canonical `lowercase(enum)` IDs.
- [x] **Step 1:** Write failing `tests/domain/island.test.ts` covering `37`-hex axial bounds, `(0,0)` Spring protection, `2` placements/player/`weekKeyBkk`, all `5` BFS merges returning consumed neighbor hexes to open meadow, Cross-Player Unity Halo (`+50%`), and Silhouette Hints.
- [x] **Step 2:** Run `npm run test:unit -- tests/domain/island.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement `island/engine.ts`.
- [x] **Step 4:** Run `npm run lint && npm run test:unit -- tests/domain/island.test.ts` → Expected: PASS.

---

### Task 7: Server Foundation — Hardened Auth/PDPA, Leader Bootstrap, `globalThis` SSE & Pack API

**Files:** `src/server/auth/{pin.ts,session.ts,csrf.ts,guards.ts}`, `scripts/bootstrap-leader.ts`, `src/server/realtime/{broadcaster.ts,sse.ts}`, `src/server/services/telemetry.ts`, `src/app/api/{auth/{join,login,logout,reset-pin},me/{route,preferences},content/bible-pack/[versionCode]}/route.ts`, `tests/server/auth-and-packs.test.ts`

- [x] **Step 1:** Write failing real-Postgres tests (`tests/server/auth-and-packs.test.ts`) covering:
  - Youth join (`ageGroup: 'UNDER_20'` enforces PDPA consent), `UNIQUE(church_id, display_name)` (`409`), IP+account PIN lockout (`5` account fails / `10` IP fails → `429` for 15m), Leader `>= 12`-char passphrase bootstrap (`bootstrap-leader.ts`), `sessionVersion` invalidation on PIN reset, CSRF `Origin`/`Host` `403`, and route-level session verification (never Edge middleware). (Review Focus #5)
  - `GET /api/content/bible-pack/[versionCode]` using static import map (`TH1971`, `THSV11`, `ESV`, `NIV`), returning `ETag`/`304` and `400` on invalid codes. (Review Focus #4)
  - `globalThis` SSE (`force-dynamic`, `nodejs`, `no-cache, no-transform`, initial `snapshot`, `20s` heartbeat, `request.signal` abort unsubscribe) & telemetry event emissions (`session_start`, `session_heartbeat`, `session_end`). (Review Focus #3)
- [x] **Step 2:** Run `npm run db:up && npm run db:migrate && npm run test:int -- tests/server/auth-and-packs.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement auth, `bootstrap-leader.ts`, CSRF, `globalThis` SSE, telemetry, and static-map pack API.
- [x] **Step 4:** Run `npm run test:int -- tests/server/auth-and-packs.test.ts` → Expected: PASS.

---

### Task 8: Gameplay Backend Services — Optimistic Lock Battle, Lazy Clock, `WORSHIP_LOCK` Pause & Cipher

**Files:** `src/server/services/{battle,cipher}.ts`, `src/app/api/{battles/{route,[id]/route,[id]/answer,[id]/action,[id]/abandon,[id]/events},cipher/today,me/{deck,cards/[id]/awaken}}/route.ts`, `tests/server/battle-and-cipher.test.ts`

- [x] **Step 1:** Write failing real-Postgres tests (`tests/server/battle-and-cipher.test.ts`) covering concurrent P1/P2 `POST` conflict retry on `battle_matches.version` (Review Focus #1), lazy `TICK` phase advance, `WORSHIP_LOCK` hard pause freezing timer + blocking actions (`423`) + `abandon` clamping Oil refund `min(3, oil + 1)` (`0` on Sparring) (Review Focus #3), `APPROVED`-only & `user_seen_questions` selection + telemetry emissions, daily Cipher, and Deck/Awakening atomicity.
- [x] **Step 2:** Run `npm run test:int -- tests/server/battle-and-cipher.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement `BattleService`, `CipherService`, and battle/cipher/deck routes (`await params`, `await cookies()`).
- [x] **Step 4:** Run `npm run test:int -- tests/server/battle-and-cipher.test.ts` → Expected: PASS.

---

### Task 9A: Community Backend — Transactional Island & Presence APIs

**Files:** `src/server/services/{island,sanctuary}.ts`, `src/app/api/{island/{route,place,events},sanctuary/{status,checkin}}/route.ts`, `tests/server/island-sanctuary.test.ts`

- [x] **Step 1:** Write failing real-Postgres tests (`tests/server/island-sanctuary.test.ts`) covering concurrent `Promise.all` hex placements (`FOR UPDATE` yielding 1 merge + meadow recycling — Review Focus #2), `POST` JSON-body GPS arrival pulse with zero raw-body/Zod GPS logging on error, rotating QR/PIN verification, `WORSHIP_LOCK` rejection, and `island_tile_placed`/`island_merge_triggered`/`sanctuary_checkin_completed` telemetry.
- [x] **Step 2:** Run `npm run test:int -- tests/server/island-sanctuary.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement `IslandService`, `SanctuaryService`, and routes.
- [x] **Step 4:** Run `npm run test:int -- tests/server/island-sanctuary.test.ts` → Expected: PASS.

---

### Task 9B: Community Backend — Boot-Rehydrating Raid Ticker, Elder QR & Leader APIs

**Files:** `src/instrumentation.ts`, `src/server/services/{raid,elder,leader}.ts`, `src/app/api/{elder/[token]/{route,note,question},elders/scan,raids/{route,[id]/join,[id]/round-action,[id]/events},leader/{schedules,override,questions/import,bible-verify/[userId],elders/print-cards,reset-pin,telemetry}}/route.ts`, `tests/server/raid-elder-leader.test.ts`

- [x] **Step 1:** Write failing real-Postgres tests (`tests/server/raid-elder-leader.test.ts`) covering `instrumentation.ts` `register()` calling `rehydrateActiveRaidsOnBoot()` (`NEXT_RUNTIME === 'nodejs'` + `globalThis` guard), latecomer `+150 HP` scaling, Unity Miracle, `WORSHIP_LOCK` Raid pause, `projectorToken` gating, signed Printed Elder QR (requires `SANCTUARY_OPEN` + daily check-in + `3`/week cap) vs SHA-256 hashed `/elder/[token]` magic link, and Leader CSV/JSON importer rejecting full verse text (`PENDING` → `APPROVED` flow).
- [x] **Step 2:** Run `npm run test:int -- tests/server/raid-elder-leader.test.ts` → Expected: FAIL.
- [x] **Step 3:** Implement `RaidService`, `ElderService`, `LeaderService`, `src/instrumentation.ts`, and routes.
- [x] **Step 4:** Run `npm run test:int -- tests/server/raid-elder-leader.test.ts` → Expected: PASS.

---

### Task 10A: UI Foundation — Tokens, `<GameAsset>` Manifest, Auth/PDPA, Tutorial & Dropdown

**Files:** `scripts/build-asset-manifest.ts`, `src/app/{manifest.ts,layout.tsx,globals.css,(auth)/{join,login}/page.tsx}`, `src/components/shared/{GameAsset,LocaleToggle,BibleVersionDropdown,FirstTimeTutorialModal,SanctuaryBanner,WorshipLockScreen,SabbathRestModal}.tsx`, `src/components/svg/{heroes,cards,bosses,tiles,mascots,relics}/*`, `tests/ui/{game-asset,bible-version-dropdown}.test.tsx`

- [x] **Step 1:** Write failing `jsdom` + `@testing-library/react` tests covering `<GameAsset>` build-time manifest lookup (`<img>` `object-contain` when custom asset exists, SVG placeholder fallback otherwise, build script failure if custom file `> 60KB`), `BibleVersionDropdown` lazy fetch/cache/`PATCH /api/me/preferences` + failed-fetch fallback (Review Focus #4), and PDPA `< 20` consent toggle on Join.
- [x] **Step 2:** Run `npm run test:unit -- tests/ui/` → Expected: FAIL.
- [x] **Step 3:** Implement `build-asset-manifest.ts` (`prebuild`), Tailwind v4 `@theme` tokens (`--color-parchment`, etc.), Google Fonts (`Plus Jakarta Sans, Noto Sans Thai`, `Prompt`, `JetBrains Mono` `subsets: ['latin','thai']`), `<GameAsset>`, SVG placeholders, Auth/PDPA/Tutorial, and `BibleVersionDropdown`.
- [x] **Step 4:** Run `npm run typecheck && npm run lint && npm run test:unit -- tests/ui/` → Expected: PASS.

---

### Task 10B: UI Hub — 37-Hex Island SVG, Daily Cipher, Deck & QR Check-in

**Files:** `src/app/{page.tsx,cipher/page.tsx,deck/page.tsx,checkin/page.tsx}`, `src/components/island/{HexIslandMap,MascotBuilders,MergeSilhouetteTooltip}.tsx`, `tests/ui/island-cipher.test.tsx`

- [x] **Step 1:** Write failing `jsdom` tests (`tests/ui/island-cipher.test.tsx`) covering 37-hex Silhouette Hint selection, `WORSHIP_LOCK` screen blocking interactive actions, `0`-Oil Sabbath Rest modal, and Daily Cipher untimed submission.
- [x] **Step 2:** Run `npm run test:unit -- tests/ui/island-cipher.test.tsx` → Expected: FAIL.
- [x] **Step 3:** Implement `HexIslandMap`, `MascotBuilders`, `MergeSilhouetteTooltip`, Home Hub (`force-dynamic`), Daily Cipher, 8-card Deck/Awakening editor, and QR + optional GPS Arrival Check-in page.
- [x] **Step 4:** Run `npm run typecheck && npm run test:unit -- tests/ui/island-cipher.test.tsx` → Expected: PASS.

---

### Task 11: UI Combat — Arena (PvE/1v1 Shared-Boss), Raid Client & Dark 16:9 Projector

**Files:** `src/app/{arena,battle/[id],raid/[id],projector/[raidId]}/page.tsx`, `src/components/battle/{BattleArena,QuizClashPanel,QuizLifelineBar,TurnRelicBanner,HeroPortrait,CardView,PostMatchStudyList}.tsx`, `tests/ui/battle-arena.test.tsx`

- [x] **Step 1:** Write failing `jsdom` tests (`tests/ui/battle-arena.test.tsx`) covering `CardView` generic `2:3` TCG anatomy (no full verse text), `QuizClashPanel` rendering server-masked `ELIMINATE_TWO` disabled choices cleanly, `PostMatchStudyList` formatting refs in active `BiblePack`, and `/projector/[raidId]` rejecting missing `projectorToken`.
- [x] **Step 2:** Run `npm run test:unit -- tests/ui/battle-arena.test.tsx` → Expected: FAIL.
- [x] **Step 3:** Implement Arena Lobby (`PvE` + `1v1 Shared-Boss` + `0`-Oil Sparring), `BattleArena`, `QuizClashPanel`, `QuizLifelineBar`, Transform VFX, `/raid/[id]` (`Interceding Spirit`), and Dark High-Contrast (`#121622`, `32–72px`) 16:9 `/projector/[raidId]`.
- [x] **Step 4:** Run `npm run typecheck && npm run test:unit -- tests/ui/battle-arena.test.tsx && npm run build` → Expected: PASS.

---

### Task 12: Elder Printable QR, Leader Panel, Playwright E2E, Playtest Gate & VPS Deploy

**Files:** `src/app/{elder/[token],leader}/page.tsx`, `Game-1/{Dockerfile,docker-compose.yml,Caddyfile}`, `scripts/backup-db.sh`, `docs/DEPLOYMENT.md`, `tests/e2e/pilot-flows.spec.ts`

- [x] **Step 1:** Build WCAG AAA `/elder/[token]` (`>= 20px`, `#2B2118` espresso ink only, `Referrer-Policy: no-referrer`) and `/leader` (including `@media print` A4 `2×4` `85×55mm` Printable Elder QR Cards, schedule CRUD, 1-tap `WORSHIP_LOCK`, rotating Check-in QR/PIN, Physical Bible approval, CSV/JSON importer, Raid + tokenized Projector launcher, PIN reset, telemetry summary).
- [x] **Step 2:** Write & run Playwright E2E (`tests/e2e/pilot-flows.spec.ts`) with fake clock: Youth join + PDPA → Bible dropdown (`TH1971` → `ESV`) → Cipher → Island tile → PvE Quiz Turns 1/3/5 (`ELIMINATE_TWO`) → `09:45 WORSHIP_LOCK` hard pause + resume/refund → `SANCTUARY_OPEN` Raid + tokenized `/projector/[raidId]` + Elder QR (Review Focus #3).
- [x] **Step 3:** Author `Dockerfile` (`output: 'standalone'`, explicit `COPY --from=builder /app/public ./public` and `.next/static`), `docker-compose.yml` (`replicas: 1` pinned), `Caddyfile` (`flush_interval -1`, gzip off for `text/event-stream`, token redaction on `/elder/*` & `/projector/*`), `scripts/backup-db.sh` (`pg_dump`), and `docs/DEPLOYMENT.md` (with 1-week internal Playtest & Balance Gate checklist).
- [x] **Step 4:** Run full verification suite: `npm run typecheck && npm run lint && npm run test:unit && npm run test:int && npm run build && npm run test:e2e` → Expected: ALL PASS.
