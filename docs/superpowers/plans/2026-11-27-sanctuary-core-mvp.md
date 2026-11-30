# Bible Adventure — Pilot Slice v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the 8–10 week **Pilot Slice v1** mobile-first bilingual (TH/EN) Web MVP of *Bible Adventure ("Sanctuary Core")*—delivering PvE Trials, 1v1 Shared-Boss Clash Race, Sunday Live Boss Raid + 16:9 Projector Mode, 37-Hex Shared Church Island Lite (5 core merges), scheduled 3-state Sanctuary Window (`WORSHIP_LOCK` hard pause), on-demand Bible version packs (`TH1971`/`ESV` defaults, Book Names & Refs only), Printable & Magic-Link Elder QR, and hardened Leader/Auth controls.

**Architecture:** Pure deterministic TypeScript domain engines (`src/domain/*`) execute via unified state reducers (`step(state, action | { type: 'TICK' }, nowMs, seed)`) with zero Next.js/React/DB dependencies for Vitest coverage and native Mobile/PC portability. Next.js 15 App Router APIs + PostgreSQL (Drizzle ORM) enforce server Turn Clocks, optimistic `version` locking, `FOR UPDATE` island transactions, PIN rate limits, and `globalThis` SSE streaming (`force-dynamic`, `nodejs`, Caddy `flush_interval -1`).

**Tech Stack:** Next.js 15 (App Router), TypeScript (strict), Tailwind CSS, PostgreSQL, Drizzle ORM, Zod, Vitest (`node` + `jsdom` + `@testing-library/react`), Playwright, Framer Motion + 2D SVG, Docker Compose + Caddy.

**Spec:** `docs/superpowers/specs/2026-11-26-sanctuary-core-mvp-design.md`

## Global Constraints

- Timezone: `Asia/Bangkok`; canonical weekly bucket `weekKeyBkk(nowUtc)` (Monday-start ISO week `YYYY-Www`).
- Hard daily cap of `3` Lamp Oil per player (`00:00 ICT` reset, non-stackable, non-purchasable); Friendly Sparring and Sunday Raid cost `0` Oil.
- Zero full Bible verse text or copyrighted translation phrasing overrides in DB, seeds, Bible packs (`TH1971`, `ESV`, `THSV11`, `NIV` store Book Names & Reference Formatters only), or API payloads.
- Browser GPS (`<= 200m`) is sent strictly via `POST` JSON body (never URL query strings), verified transiently in memory, and never stored or logged; Rotating Church QR/PIN is the authoritative indoor proof.
- Biblical figures NEVER attack each other: Live 1v1 races to defeat a **Shared Symbolic Boss**, never Biblical-vs-Biblical combat.
- `WORSHIP_LOCK` immediately hard-pauses active matches (`PAUSED_WORSHIP`), allowing post-service resume or `1` Oil refund on abandon.
- `src/domain/*` must contain pure TypeScript only (zero imports from `next`, `react`, `drizzle-orm`, or browser APIs).
- **Git rule:** Do NOT run `git commit` or `git push` automatically after tasks; commit only when explicitly requested by the user.

## Review Focus

1. **Client Clock Tampering, Quiz Key Leakage & Battle Race Conditions:** Forged timestamps, inspecting `ELIMINATE_TWO` payloads, or concurrent P1/P2 `POST` requests must not spoof speed bonuses, reveal `correctIndex`, or corrupt `state_json` → pinned by server masking tests in **Task 4** and `battle_matches.version` optimistic-lock concurrency tests against real Postgres in **Task 8**.
2. **Concurrent 37-Hex Merge Races:** Simultaneous tile placements on adjacent hexes must not yield duplicate merges → pinned by real-Postgres `FOR UPDATE` concurrency tests in **Task 9**.
3. **SSE Disconnects, Reboot Recovery & Mid-Match `WORSHIP_LOCK`:** Dropping church Wi-Fi, restarting the container mid-Raid, or crossing into `09:45 WORSHIP_LOCK` mid-match must resync via SSE snapshot, rehydrate Raid ticker from Postgres, and hard-pause matches → pinned in **Task 7, Task 8, Task 9, and Task 12** (Playwright fake clock).
4. **Bible Version Dropdown Failures & Injection:** Invalid `versionCode` path inputs or offline errors when switching `TH1971` ↔ `ESV` / `THSV11` / `NIV` must return `400` server-side and retain the previous working pack client-side → pinned in **Task 7 & Task 10**.
5. **Minor Safety, Overlapping Schedules & `weekKeyBkk()` Boundaries:** PIN brute force (`5` fails → `15m` lock), duplicate `displayName`, missing PDPA parental consent (`< 20` yrs), `16:59/17:00 UTC` ICT midnight, and overlapping `SANCTUARY_OPEN`/`WORSHIP_LOCK` rules → pinned in **Task 3 & Task 7**.

---

## File Structure Map

```text
bible-adventure/
├── docker-compose.yml / docker-compose.test.yml / Dockerfile / Caddyfile
├── scripts/bootstrap-leader.ts & docs/{DEPLOYMENT.md,PASTOR_CONTENT_REVIEW.md}
├── src/
│   ├── domain/
│   │   ├── shared/{types.ts,time.ts}             # LocalizedText, BibleVersionCode, weekKeyBkk()
│   │   ├── economy/lamp-oil.ts                  # Daily 3-oil ICT reset, Sabbath rest, Grace return, Shards
│   │   ├── sanctuary/{scheduler.ts,presence.ts} # 3-state window, Haversine, HMAC-TOTP 5-min PIN
│   │   ├── quiz/{engine.ts,bible-pack.ts}       # Turns 1/3/5 Quiz, MCQ_4/TF, 5 QuizBuffs, pack book-names
│   │   ├── battle/engine.ts                     # Unified step(state, action|TICK, nowMs, seed) reducer
│   │   └── island/engine.ts                     # 37-hex axial math, 5 BFS merges, meadow recycling, Halo
│   ├── content/                                 # Zod schemas, balance.ts, JSON catalogs, bible-packs/
│   ├── i18n/                                    # th.json, en.json, useLocale.ts
│   ├── server/
│   │   ├── db/{index.ts,schema.ts,seed.ts}
│   │   ├── auth/{pin.ts,session.ts,csrf.ts,guards.ts}
│   │   ├── realtime/{broadcaster.ts,sse.ts}     # globalThis singleton + force-dynamic SSE helper
│   │   └── services/{telemetry,battle,cipher,island,sanctuary,raid,elder,leader}.ts
│   └── app/                                     # PWA pages + /api/* + /elder/[token] + /leader + /projector/[raidId]
└── tests/{content,domain,server,ui,e2e}/
```

---

### Task 1: Project Scaffold, Test Postgres, Drizzle Schema & Lazy Book-Name Catalogs

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `drizzle.config.ts`, `docker-compose.test.yml`, `.env.example`
- Create: `src/domain/shared/types.ts`, `src/content/schemas.ts`, `src/content/balance.ts`
- Create: `src/content/{heroes,cards,merges,bosses,mascots,relics}.json`
- Create: `src/content/bible-packs/{manifest,TH1971,THSV11,ESV,NIV}.json`
- Create: `src/i18n/{th,en}.json`, `src/server/db/{index.ts,schema.ts}`
- Test: `tests/content/catalogs.test.ts`

**Interfaces:**
- Produces:
  - `LocalizedText = { th: string; en: string }`, `BibleVersionCode = 'TH1971' | 'THSV11' | 'ESV' | 'NIV'`
  - `DEFAULT_BIBLE_VERSION = { th: 'TH1971', en: 'ESV' }`
  - `BiblePackSchema` (book names `Record<BookId, { name: string; abbr: string }>` + `refTemplate` only — zero verse text!)
  - Drizzle tables (`schema.ts`): `churches`, `sanctuarySchedules`, `users` (`UNIQUE(churchId, displayName)`, `pinFailedAttempts`, `pinLockedUntil`, `parentalConsentAcceptedAt`, `preferredLocale`, `preferredBibleVersion`), `userCards`, `userSeenQuestions`, `elders`, `elderBlessings`, `weeklyFocus`, `questions`, `islands`, `islandTiles`, `raids`, `raidParticipants`, `battleMatches` (`version` int), `sanctuaryCheckins`, `telemetryEvents`.

- [ ] **Step 1: Scaffold Next.js 15 + strict TypeScript + Vitest (`jsdom` & `node` projects) + Drizzle + Playwright + `docker-compose.test.yml` (Postgres 16 on port `5433` for real concurrency tests)**
  - Install dependencies (`next`, `react`, `drizzle-orm`, `postgres`, `zod`, `framer-motion`, `qrcode`, `lucide-react`, `vitest`, `@vitest/coverage-v8`, `@testing-library/react`, `jsdom`, `@playwright/test`, `drizzle-kit`, `tsx`).
- [ ] **Step 2: Write failing catalog & invariant test (`tests/content/catalogs.test.ts`)**
  - Assert `4` Heroes, `12` Biblical Cards (`8` starters + `4` unlockables), `5` Core Merges, `4` Bosses, `4` Mascots, and all `4` Bible packs (`TH1971`, `THSV11`, `ESV`, `NIV`) pass Zod validation with zero verse-text keys or quotes.
- [ ] **Step 3: Run `npx vitest run tests/content/catalogs.test.ts`** → Expected: FAIL.
- [ ] **Step 4: Author `types.ts`, `schemas.ts`, `balance.ts`, JSON catalogs, 4 book-name Bible packs, i18n JSONs, and `src/server/db/schema.ts`**
- [ ] **Step 5: Verify `npx vitest run tests/content/catalogs.test.ts && npx drizzle-kit generate && npx tsc --noEmit`** → Expected: PASS + SQL migration generated.

---

### Task 2: 4-Week Bilingual Question Bank, Leader Bootstrap & Pastor Review Gate

**Files:**
- Create: `src/content/questions-seed.json`, `src/server/db/seed.ts`, `scripts/bootstrap-leader.ts`
- Create: `docs/PASTOR_CONTENT_REVIEW.md`
- Test: `tests/content/questions-seed.test.ts`

**Interfaces:**
- Consumes: `QuestionSeedSchema`, `db`, `schema`
- Produces: Idempotent `seedDatabase()` & CLI `npx tsx scripts/bootstrap-leader.ts` creating initial church + leader account + 4-week *"Anchored"* bilingual bank (`~120` questions: `20 Quiz + 7 Ciphers` × 4 weeks + `>= 12` Evergreen; ~65% `MCQ_4`, ~35% `TRUE_FALSE`, zero full verse text).

- [ ] **Step 1: Write failing test (`tests/content/questions-seed.test.ts`)**
  - Assert `>= 112` valid `{ th, en }` questions, both `MCQ_4` and `TRUE_FALSE` formats represented, every `bookId` maps to all 4 Bible packs, and zero prompt/option exceeds `220` chars or contains full verse quote markers.
- [ ] **Step 2: Run `npx vitest run tests/content/questions-seed.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Research English study passages & author `questions-seed.json` (ESV-aligned EN → TH1971-aligned translation-neutral TH), `seed.ts`, `bootstrap-leader.ts`, and `docs/PASTOR_CONTENT_REVIEW.md`** (so Pastor review begins in Week 1 parallel to coding!).
- [ ] **Step 4: Run `npx vitest run tests/content/questions-seed.test.ts`** → Expected: PASS.

---

### Task 3: Domain Engine — Economy, Canonical `weekKeyBkk()`, 3-State Scheduler & Presence

**Files:**
- Create: `src/domain/shared/time.ts`, `src/domain/economy/lamp-oil.ts`, `src/domain/sanctuary/{scheduler.ts,presence.ts}`
- Test: `tests/domain/economy-sanctuary.test.ts`

**Interfaces:**
- Consumes: `BALANCE`
- Produces:
  - `weekKeyBkk(nowUtc: Date): string` (`YYYY-Www`, Monday-start ISO week in `Asia/Bangkok`)
  - `resolveDailyLampOil(...)`, `spendLampOil(...)` (`0` Oil for `SPARRING`/`RAID`, `1` for `PVE`/`PVP_SHARED_BOSS`)
  - `evaluateSanctuaryWindow(...)` → `'AT_HOME' | 'SANCTUARY_OPEN' | 'WORSHIP_LOCK'`
  - `haversineMeters(a, b)`, `generateRotatingPin(secret, nowUtc)`, `verifyRotatingPin(secret, pin, nowUtc)`

- [ ] **Step 1: Write failing tests (`tests/domain/economy-sanctuary.test.ts`)**
  - Test `weekKeyBkk` around Sunday `23:59 ICT` vs Monday `00:00 ICT` across year boundaries.
  - Test `resolveDailyLampOil` at `16:59:59 UTC` vs `17:00:00 UTC` (`00:00 ICT`) and Grace Return (`>= 3` days).
  - Test `evaluateSanctuaryWindow`: expired overrides fall back, `WORSHIP_LOCK` beats overlapping `SANCTUARY_OPEN`, weekday off-hours return `AT_HOME`. (Pins Review Focus #5)
  - Test `haversineMeters` (`<= 200m`) and `verifyRotatingPin` (5-min window + previous window grace).
- [ ] **Step 2: Run `npx vitest run tests/domain/economy-sanctuary.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement `time.ts`, `lamp-oil.ts`, `scheduler.ts`, `presence.ts` (zero Next/DB imports).**
- [ ] **Step 4: Run `npx vitest run tests/domain/economy-sanctuary.test.ts`** → Expected: PASS.

---

### Task 4: Domain Engine — Quiz Clash (Turns 1/3/5), 5 Lifelines & Bible Pack Resolver

**Files:**
- Create: `src/domain/quiz/engine.ts`, `src/domain/quiz/bible-pack.ts`
- Test: `tests/domain/quiz.test.ts`

**Interfaces:**
- Consumes: `QuestionRecord`, `BiblePack`, `weekKeyBkk`
- Produces:
  - `prepareClientQuestion(question, activeBuffs, pack, locale, issuedAtMs, rngSeed): ClientQuestionPayload` *(strips `correctIndex`, applies server-side `ELIMINATE_TWO`)*
  - `gradeQuizAnswer(input): QuizGradeResult`
  - `resolveTurnRelicWinner(p1, p2): { winner: 'P1' | 'P2' | 'TIE_BLESSING' | 'NONE' }`
  - `selectMatchQuestions(pool, activeFocusId, seenQuestionIds, count, rngSeed): QuestionRecord[]`
  - `formatScriptureRef(ref, pack, locale): string`

- [ ] **Step 1: Write failing tests (`tests/domain/quiz.test.ts`)**
  - Test `MCQ_4` (`15s`, FAST `<= 5s`) vs `TRUE_FALSE` (`10s`, FAST `<= 3.5s`).
  - Test `ELIMINATE_TWO` deterministically masks 2 wrong indices server-side, never exposes `correctIndex` in `ClientQuestionPayload`, and degrades to `+4000ms` on `TRUE_FALSE`. (Pins Review Focus #1)
  - Test `EXTEND_TIMER` (`+5s`), `REVEAL_SCRIPTURE_HINT` (formatted in active `BiblePack`), `SECOND_CHANCE` (preserves combo), `DOUBLE_SPIRIT_NEXT` (`1.5x` Spirit + `+1` bonus combo), and `300ms` `TIE_BLESSING` window.
  - Test `selectMatchQuestions` excludes `seenQuestionIds` first and targets `70%` Weekly Focus weighting.
- [ ] **Step 2: Run `npx vitest run tests/domain/quiz.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement `quiz/engine.ts` and `quiz/bible-pack.ts` using seeded Mulberry32 PRNG.**
- [ ] **Step 4: Run `npx vitest run tests/domain/quiz.test.ts`** → Expected: PASS.

---

### Task 5: Domain Engine — Unified Pure Battle Reducer (`step()`)

**Files:**
- Create: `src/domain/battle/engine.ts`
- Test: `tests/domain/battle.test.ts`

**Interfaces:**
- Consumes: `HeroArchetype`, `BiblicalCard`, `BossDefinition`, `QuizGradeResult`, `QuizBuffType`
- Produces:
  - `validateDeck(cardIds, ownedCardIds): { valid: boolean; reason?: string }`
  - `createMatchState(input): BattleState`
  - `step(state: BattleState, action: BattleAction | { type: 'TICK' }, nowMs: number, seed: number): { nextState: BattleState; events: BattleDomainEvent[] }`
  - `computeRaidRoundOutcome(raidState, participantActions, answers): RaidStepResult` *(verifies `~22–30 dmg/player/round`, `1.5x` Unity Miracle at `>= 70%`, Boss AoE, Interceding Spirit)*

- [ ] **Step 1: Write failing tests (`tests/domain/battle.test.ts`)**
  - Test `8`-card deck validation & Mana curve (`Turn 1=2` .. `Turn 6=7`).
  - Test Quiz triggers **only on Turns 1, 3, and 5**; Turns 2, 4, 6 skip straight to `CardPhase`.
  - Test simultaneous `CardPhase` for **1v1 Shared-Boss Clash Race** (both players' Biblical cards strike their Shared Boss lane—zero Biblical-vs-Biblical targeting!), **no summoning sickness**, `Taunt` barrier priority, Hero Transform at `100` Spirit (lasts 2 turns), and `Daniel`/`Esther`/`Paul`/`Mary`/`Messenger` QuizBuff grants.
  - Test `{ type: 'TICK' }` auto-advances expired Quiz (`15s`/`10s`) or Card (`20s`) deadlines deterministically, and `{ type: 'PAUSE_FOR_WORSHIP' }` transitions state cleanly to `PAUSED_WORSHIP` preserving turn/HP.
  - Test `computeRaidRoundOutcome` wins a simulated 15-player (`2,250 HP`) Boss Raid in 6–8 rounds at ~75% quiz accuracy and loses if participation collapses.
- [ ] **Step 2: Run `npx vitest run tests/domain/battle.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement `src/domain/battle/engine.ts` cleanly as a single pure reducer `step()`.**
- [ ] **Step 4: Run `npx vitest run tests/domain/battle.test.ts`** → Expected: PASS.

---

### Task 6: Domain Engine — 37-Hex Shared Church Island Lite

**Files:**
- Create: `src/domain/island/engine.ts`
- Test: `tests/domain/island.test.ts`

**Interfaces:**
- Consumes: `MergeRecipe` (`5` Pilot Slice recipes), `BALANCE`
- Produces:
  - `isValidIslandHex(q, r): boolean`
  - `placeTileAndResolveMerges(grid, input, recipes): IslandPlaceResult`
  - `getMergeSilhouetteHints(grid, q, r, recipes): MergeHint[]`
  - `computeWellbeingScore(grid): number`

- [ ] **Step 1: Write failing tests (`tests/domain/island.test.ts`)**
  - Test `37`-hex axial bounds + `(0,0)` Sanctuary Spring rejection + `2` placements/player/`weekKeyBkk` limit.
  - Test all `5` Core Merge Recipes via BFS adjacency, verifying consumed neighbor hexes **immediately revert to empty meadow** and Cross-Player **Unity Halo** (`+50%` Wellbeing) activates only when `contributors.size >= 2`.
  - Test `getMergeSilhouetteHints` returns missing-tile previews on adjacent empty hexes.
- [ ] **Step 2: Run `npx vitest run tests/domain/island.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement `src/domain/island/engine.ts`.**
- [ ] **Step 4: Run `npx vitest run tests/domain/island.test.ts`** → Expected: PASS.

---

### Task 7: Server Foundation — Hardened Auth, `globalThis` SSE, Telemetry & Lazy Bible-Pack API

**Files:**
- Create: `src/server/auth/{pin.ts,session.ts,csrf.ts,guards.ts}`
- Create: `src/server/realtime/{broadcaster.ts,sse.ts}`
- Create: `src/server/services/telemetry.ts`
- Create: `src/app/api/auth/{join,login,logout,reset-pin}/route.ts`, `src/app/api/me/{route.ts,preferences/route.ts}`
- Create: `src/app/api/content/bible-pack/[versionCode]/route.ts`
- Test: `tests/server/auth-and-packs.test.ts`

**Interfaces:**
- Consumes: `db`, `schema`, `BiblePackSchema`, `resolveDailyLampOil`
- Produces: Rate-limited `scrypt` auth + PDPA consent enforcement, CSRF Origin guard, `globalThis`-backed `RealtimeBroadcaster` (`dynamic = 'force-dynamic'`, `runtime = 'nodejs'`), lazy `/api/content/bible-pack/[versionCode]`.

- [ ] **Step 1: Write failing tests against real Test Postgres (`tests/server/auth-and-packs.test.ts`)**
  - Test Youth join enforces `parentalConsentAccepted` for age `< 20`, enforces `UNIQUE(church_id, display_name)` (`409`), seeds `8` starter cards, defaults to `th` + `TH1971`, and rejects `5` bad PIN attempts with `429` for `15 min`. (Pins Review Focus #5)
  - Test CSRF Origin mismatch returns `403` on mutating endpoints.
  - Test `GET /api/content/bible-pack/[versionCode]` returns `200 + ETag` (`304` on match) for allowlisted versions (`TH1971`, `THSV11`, `ESV`, `NIV`) and `400` on invalid/path-traversal inputs. (Pins Review Focus #4)
  - Test `globalThis` broadcaster survives simulated module reload and SSE emits initial `snapshot` event. (Pins Review Focus #3)
- [ ] **Step 2: Run `npx vitest run tests/server/auth-and-packs.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement auth, CSRF, `globalThis` SSE, telemetry, and profile/pack API routes.**
- [ ] **Step 4: Run `npx vitest run tests/server/auth-and-packs.test.ts`** → Expected: PASS.

---

### Task 8: Gameplay Backend Services — Optimistic-Locked Battle, Lazy Turn Clock, `WORSHIP_LOCK` Pause & Cipher

**Files:**
- Create: `src/server/services/{battle,cipher}.ts`
- Create: `src/app/api/battles/{route.ts,[id]/route.ts,[id]/answer/route.ts,[id]/action/route.ts,[id]/abandon/route.ts,[id]/events/route.ts}`
- Create: `src/app/api/cipher/today/route.ts`, `src/app/api/me/{deck,cards/[id]/awaken}/route.ts`
- Test: `tests/server/battle-and-cipher.test.ts`

**Interfaces:**
- Consumes: `step()`, `prepareClientQuestion`, `selectMatchQuestions`, `evaluateSanctuaryWindow`, `weekKeyBkk`, `RealtimeBroadcaster`
- Produces: Authoritative PvE + 1v1 Shared-Boss Clash APIs with `version` optimistic lock, lazy `TICK`, `PAUSED_WORSHIP` handling, `user_seen_questions` recording, Cipher & Deck/Awakening APIs.

- [ ] **Step 1: Write failing real-Postgres integration tests (`tests/server/battle-and-cipher.test.ts`)**
  - Test concurrent P1/P2 `POST` submissions trigger `version` conflict retry and preserve both actions cleanly without last-write-wins data loss. (Pins Review Focus #1)
  - Test lazy `TICK` advances an expired 15s Quiz phase automatically on next read/action.
  - Test transition into `WORSHIP_LOCK` pauses active match (`PAUSED_WORSHIP`), blocks actions (`423`), and `POST /api/battles/[id]/abandon` refunds `1` Lamp Oil. (Pins Review Focus #3)
  - Test `user_seen_questions` prevents serving duplicate questions to the same user within `weekKeyBkk()`.
  - Test `POST /api/cipher/today` enforces 1/day + `PUT /api/me/deck` requires 8 unique owned cards + atomic Awakening Shards deduction.
- [ ] **Step 2: Run `npx vitest run tests/server/battle-and-cipher.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement `BattleService`, `CipherService`, and all route handlers.**
- [ ] **Step 4: Run `npx vitest run tests/server/battle-and-cipher.test.ts`** → Expected: PASS.

---

### Task 9: Community Backend Services — Transactional Island, Presence, Raid Ticker, Elders & Leader Panel

**Files:**
- Create: `src/server/services/{island,sanctuary,raid,elder,leader}.ts`
- Create: `src/app/api/island/{route.ts,place/route.ts,events/route.ts}`
- Create: `src/app/api/sanctuary/{status,checkin}/route.ts`
- Create: `src/app/api/elder/[token]/{route.ts,note/route.ts,question/route.ts}`, `src/app/api/elders/scan/route.ts`
- Create: `src/app/api/raids/{route.ts,[id]/join/route.ts,[id]/round-action/route.ts,[id]/events/route.ts}`
- Create: `src/app/api/leader/{schedules,override,questions/import,bible-verify/[userId],elders/print-cards,reset-pin,telemetry}/route.ts`
- Test: `tests/server/community-and-raid.test.ts`

**Interfaces:**
- Consumes: `placeTileAndResolveMerges`, `computeRaidRoundOutcome`, `verifyRotatingPin`, `haversineMeters`, `RealtimeBroadcaster`
- Produces: Transaction-safe Island, QR + POST-GPS Check-in, boot-rehydrating Raid ticker, Printable + Magic-Link Elder APIs, and Leader management endpoints.

- [ ] **Step 1: Write failing real-Postgres tests (`tests/server/community-and-raid.test.ts`)**
  - Test concurrent `Promise.all` hex placements inside `db.transaction` (`FOR UPDATE` on `islands`) yield **exactly 1 merge** with clean meadow recycling. (Pins Review Focus #2)
  - Test `POST /api/sanctuary/checkin` requires valid rotating PIN, reads optional GPS strictly from `POST` JSON body (never logs/persists coords), and rejects during `WORSHIP_LOCK`.
  - Test `RaidService.rehydrateActiveRaidsOnBoot()` resumes an interrupted `ACTIVE` raid from DB, scales `BossMaxHP` on latecomer join (`+150`), triggers `1.5x` Unity Miracle at `>= 70%`, and transitions `0 HP` heroes to `is_interceding`. (Pins Review Focus #3)
  - Test Elder printable QR verification + `3`/week scan cap + Leader CSV/JSON importer rejecting full-verse-text violations.
- [ ] **Step 2: Run `npx vitest run tests/server/community-and-raid.test.ts`** → Expected: FAIL.
- [ ] **Step 3: Implement all 5 services, boot-time Raid ticker initializer, and API routes.**
- [ ] **Step 4: Run `npx vitest run tests/server/community-and-raid.test.ts`** → Expected: PASS.

---

### Task 10: Mobile-First Bilingual PWA UI — Onboarding, Tutorial, Bible Dropdown, Island Hub & Cipher

**Files:**
- Create: `src/app/{manifest.ts,layout.tsx,page.tsx}`
- Create: `src/app/(auth)/{join,login}/page.tsx`
- Create: `src/components/shared/{LocaleToggle,BibleVersionDropdown,FirstTimeTutorialModal,SanctuaryBanner,WorshipLockScreen,SabbathRestModal}.tsx`
- Create: `src/components/island/{HexIslandMap,MascotBuilders,MergeSilhouetteTooltip}.tsx`
- Create: `src/components/svg/*`
- Create: `src/app/{cipher,deck,checkin}/page.tsx`
- Test: `tests/ui/bible-version-dropdown.test.tsx`

**Interfaces:**
- Consumes: `/api/auth/*`, `/api/me*`, `/api/content/bible-pack/[versionCode]`, `/api/island*`, `/api/cipher/today`, `/api/sanctuary/*`
- Produces: Mobile PWA with PDPA consent + 3-step visual tutorial, lazy-loading `BibleVersionDropdown`, interactive 37-hex SVG Island, Cipher, Deck editor, and QR/GPS Check-in.

- [ ] **Step 1: Write failing `jsdom` + `@testing-library/react` test (`tests/ui/bible-version-dropdown.test.tsx`)**
  - Assert switching `LocaleToggle` updates default suggestion (`TH1971` ↔ `ESV`), `BibleVersionDropdown` lazy-fetches `/api/content/bible-pack/[versionCode]` once (caching on repeat switches), persists via `PATCH /api/me/preferences`, and preserves previous working pack + shows inline error banner if fetch fails. (Pins Review Focus #4)
- [ ] **Step 2: Run `npx vitest run tests/ui/bible-version-dropdown.test.tsx`** → Expected: FAIL.
- [ ] **Step 3: Implement PWA layout, auth + PDPA + 3-step tutorial, lazy Bible dropdown, 37-hex SVG Island + Mascots, Cipher, Deck, and Check-in.**
- [ ] **Step 4: Run `npx vitest run tests/ui/bible-version-dropdown.test.tsx && npx tsc --noEmit`** → Expected: PASS.

---

### Task 11: Battle Arena UI (PvE & 1v1 Shared-Boss), Sunday Raid Client & 16:9 Projector Mode

**Files:**
- Create: `src/app/{arena,battle/[id],raid/[id],projector/[raidId]}/page.tsx`
- Create: `src/components/battle/{BattleArena,QuizClashPanel,QuizLifelineBar,TurnRelicBanner,HeroPortrait,CardView,PostMatchStudyList}.tsx`

**Interfaces:**
- Consumes: `/api/battles/*` (SSE), `/api/raids/*` (SSE), active `BiblePack` context
- Produces: PvE + 1v1 Shared-Boss Clash UI, Turns 1/3/5 Quiz HUD with 5 Lifelines, Turn Relic steal, Transform VFX, Post-Match Study Refs, Sunday Raid client, and 16:9 Projector display.

- [ ] **Step 1: Build Arena Lobby (`PvE` Boss selector, `Live 1v1 Shared-Boss` 4-char Room Code + Friendly Sparring toggle).**
- [ ] **Step 2: Build `BattleArena`, `QuizClashPanel` (`MCQ_4` 15s / `TRUE_FALSE` 10s + server-synced countdown), `QuizLifelineBar`, Transform animation, and `PostMatchStudyList` (Scripture refs formatted in active `BiblePack` only).**
- [ ] **Step 3: Build `/raid/[id]` (including Interceding Spirit UI when at `0 HP`) and `/projector/[raidId]` (16:9 Boss HP, Unity Miracle meter, Elder question credit, SSE reconnect banner).**
- [ ] **Step 4: Run `npx tsc --noEmit && npm run build`** → Expected: PASS cleanly.

---

### Task 12: Elder Printable QR & Magic Link, Leader Panel, Playwright E2E & VPS Deploy

**Files:**
- Create: `src/app/elder/[token]/page.tsx`, `src/app/leader/page.tsx`
- Create: `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `scripts/backup-db.sh`, `docs/DEPLOYMENT.md`
- Create: `tests/e2e/pilot-flows.spec.ts`

**Interfaces:**
- Consumes: `/api/elder/*`, `/api/leader/*`, full Next.js + Postgres stack
- Produces: Printable Elder QR sheet (`/leader`) + optional `/elder/[token]` 1-page Magic Link, Leader Panel, fake-clock Playwright E2E suite, playtest/balance checklist, and VPS Docker + Caddy (`flush_interval -1`) + `pg_dump` cron.

- [ ] **Step 1: Build `/elder/[token]` (1-page, large TH/EN contrast, QR + note + 1-question form) and `/leader` (printable Elder QR card sheet, schedule CRUD, 1-tap `WORSHIP_LOCK` override, rotating Check-in QR/PIN, Physical Bible approval, CSV/JSON importer, Raid launcher, PIN reset, telemetry summary).**
- [ ] **Step 2: Write & run Playwright E2E suite (`tests/e2e/pilot-flows.spec.ts`) using Playwright clock mocking:**
  - Youth onboarding (PDPA consent + PIN) → switch Bible Version Dropdown (`TH1971` → `ESV`) → Daily Cipher → place Island tile.
  - PvE Battle (Quiz on Turns 1/3/5 with `ELIMINATE_TWO`, `TRUE_FALSE` + `MCQ_4`, Transform, Study Refs).
  - Fake-clock transition into `09:45 WORSHIP_LOCK` pauses active match (`PAUSED_WORSHIP`) and shows calm focus screen; `SANCTUARY_OPEN` launches Sunday Raid + `/projector/[raidId]` + Elder printed/magic QR flow. (Pins Review Focus #3)
- [ ] **Step 3: Create `Dockerfile`, `docker-compose.yml`, `Caddyfile` (with `flush_interval -1` for SSE), `scripts/backup-db.sh` (`pg_dump` pre-migration & nightly cron), and `docs/DEPLOYMENT.md` (including 1-week internal Playtest Gate checklist before Sunday pilot).**
- [ ] **Step 4: Run full verification suite:**
  - Run: `npx vitest run && npx tsc --noEmit && npm run build && npx playwright test` → Expected: ALL PASS.
