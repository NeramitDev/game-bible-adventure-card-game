# Bible Adventure — "Sanctuary Core" Web MVP Design Specification

- **Status:** Approved — Pilot Slice v1 (2026-11-27, Post-Opus Peer Review)
- **Date:** 2026-11-26 (Updated: 2026-11-27)
- **Target Pilot:** 10–20 church youth (ages 12–35, primarily 12–20) + church elders/adults + youth leaders
- **Timeline Target:** **8–10 weeks** for **Pilot Slice v1** (solo developer, 15+ yrs Web/Graphic/Church IT, Spec-Driven + Agentic Engineering via Antigravity & Claude Code CLI; includes parallel Pastor question review & a 1-week internal playtest)
- **Workspace:** `Bible-Adventure`
- **Primary Goal:** Prove concept in a 4–8 week church pilot that a game can re-ignite Gen Z youth's desire to read **physical paper Bibles**, attend **in-person Sunday worship & youth group**, and build **authentic youth & intergenerational relationships**—without inducing screen addiction or gambling habits—before committing to a full Mobile/Desktop application.

---

## 1. Intent, Goals, Non-Goals, Anti-Goals & Phased Scope

### 1.1 Why This Exists
Many Gen Z youth in local churches are deeply attached to mobile games yet rarely open a physical Bible or feel excited to engage in church community outside passive Sunday attendance. Standard Christian trivia apps fail because they feel like homework; standard gacha/idle RPGs fail spiritually because they hijack attention through FOMO, gambling dopamine, and endless grinding.

**Core Thesis:** A mobile-first Web RPG can serve as a **bridge and conversation starter**—never a replacement for God or Scripture—if its mechanics structurally require:
1. Opening a **physical paper Bible** (zero full Bible verse text inside the app).
2. Showing up **physically at church** (Rotating Church QR Check-in + GPS Arrival Pulse, Sunday Live Boss Raid, cross-player Island Merging).
3. Talking **face-to-face with peers and older church members** (Elder's Blessing QR).
4. Putting the phone **down** (hard daily play cap + scheduled quiet windows with hard-pause during worship/sermon).

### 1.2 Spiritual Guardrail
> **Quiz knowledge ≠ spiritual intimacy.** Answering Bible trivia fast proves memory, not relationship with God. Therefore, the game never scores or ranks "faithfulness." It uses Quiz Clash solely to spark curiosity, points players to `Book Chapter:Verse` in their paper Bible when they miss, and routes real spiritual mentoring to physical youth group discussions and elders. **Biblical figures NEVER fight or attack each other**—all combat targets symbolic spiritual/life trials.

### 1.3 Phased Scope (Pilot Slice v1 → Phase 1.5 → Phase 2+)

- **Pilot Slice v1 (In Scope — 8–10 Weeks):**
  - **Battles:** PvE Symbolic Trials, **Live 1v1 Shared-Boss Clash Race** (two players race to damage the same symbolic boss via Quiz Clash & Biblical Card synergy—zero Biblical-vs-Biblical combat), and **Sunday Live Boss Raid + 16:9 Projector Mode**.
  - **Physical Bible Loop:** Daily Paper Bible Cipher (1/day), Sunday Physical Bible Check-in (`Sword Carrier` buff), and **Lazy-Loaded Bible Version Dropdown** (`TH1971` default `th`, `ESV` default `en`, plus `THSV11`, `NIV` — **Book Names & Reference Formatters only**).
  - **Shared Church Island Lite:** 37-hex shared grid, 6 Basic Tiles (`2 placements/player/week`), **5 Core Merge Recipes** with consumed-hex meadow recycling, Silhouette Hints, Cross-Player Unity Halo, and Mascot Builders.
  - **Church Presence & Elders:** 3-state Scheduled Sanctuary Window (`AT_HOME | SANCTUARY_OPEN | WORSHIP_LOCK` with hard pause) + Manual Override, Rotating Church QR Check-in + optional POST-body GPS Arrival Pulse, **Elder Blessing QR (Leader-Printable QR Cards primary + optional 1-page `/elder/[token]` Magic Link)**, Leader Control Panel & Telemetry.
- **Phase 1.5 (Deferred until Pilot Week-2 Signal):**
  - Timberborn Weekly Water & Drought cycle, 4-Week Island Seasons + Hall of Fame archiving, 3-tile Meta-Merge (*Shining City on a Hill*), Pokémon GO Sanctuary Catch minigame, Async Ghost AI Policy, `TNCV` & `KJV` packs.
- **Phase 2+ (Post-Pilot Validation):**
  - Monopoly Journey Board, duplicate card trading, Multi-church Guild Wars, consented Guest Artist/Pastor Heroes, native Mobile/Desktop application port.

### 1.4 Anti-Goals (Failure Conditions Even If Code Works)
- **No Paid or Gambling-Style Gacha:** No real-money currency, no loot-box slot animations, no variable-ratio microtransaction hooks.
- **No Endless Grind:** No infinite dungeon auto-farming or RNG rune stat rolling.
- **No Guilt-Trip Streaks:** Missing days never resets progress, kills characters, or breaks a punish-streak counter.
- **No Full Bible Text or Copyrighted Verse Quotes In-App:** Displaying full verses defeats the physical Bible objective and violates translation copyrights (`ESV`, `THSV11`, `NIV`).
- **No Worship/Sermon Distraction:** Transitioning into `WORSHIP_LOCK` immediately hard-pauses active matches so gameplay never leaks into worship or the sermon.
- **No Demonic/Scary Imagery or Biblical-vs-Biblical PvP:** Biblical figures are honored as Tactical Cards supporting Youth Heroes against symbolic life trials—never pitted against one another.

---

## 2. Prove-Concept Go/No-Go Criteria & Pilot Telemetry `[Proposed Call — User to confirm]`

To decide objectively after a **4–8 week church pilot (10–20 youth)** whether to invest in a full Mobile/Desktop application, the MVP tracks first-party server-side events (`telemetry_events`) with zero third-party ad/analytics SDKs. *(Note: Online Daily Ciphers cannot cryptographically prove paper vs. web lookup; Physical Bible impact is therefore measured primarily via Sunday Physical Bible Check-ins, Leader observation, and the anonymous end-of-pilot survey.)*

| Dimension | Metric (4–8 Week Pilot) | Go Threshold | Investigation / No-Go Signal |
|---|---|---|---|
| **1. Healthy Retention & Anti-Addiction** | Weekly active youth (≥ 3 days/week) & daily session length | ≥ 60% active ≥ 3 days/wk; ≥ 80% active sessions ≤ 15 min/day | < 30% retention by Week 4, or youth complain of forced grinding |
| **2. Physical Bible Engagement** | Sunday Physical Bible Check-in & Daily Cipher engagement | ≥ 40% bring paper Bible on Sunday by Week 4; ≥ 50% complete ≥ 3 Ciphers/wk | Youth report guessing Ciphers without opening paper Bibles |
| **3. Church & Intergenerational Pull** | Sunday Live Boss Raid attendance & Elder Blessing scans | ≥ 70% of attending youth join Sunday Raid; ≥ 1.5 Elder scans/attending youth/Sunday | Elders drop off or youth scan silently without conversation |
| **4. Fun & Spiritual Impact** | End-of-pilot anonymous survey (1–5 scale) | ≥ 4.0/5 "Enjoyable game" AND ≥ 3.8/5 "Helped me read Bible / connect at church" | High fun score with low spiritual score = game-only trap; low fun = gameplay rework |

### Tracked First-Party Telemetry Events
`session_start`, `lamp_oil_spent`, `sabbath_cap_reached`, `battle_started`, `battle_paused_worship`, `battle_completed`, `quiz_answered`, `cipher_completed`, `physical_bible_verified`, `island_tile_placed`, `island_merge_triggered`, `sanctuary_checkin_completed`, `elder_blessing_scanned`, `raid_joined`, `raid_completed`.

---

## 3. Approaches Considered & Architecture Decision Records (ADRs)

### 3.1 Approach Comparison
| Approach | Scope in Web MVP | Tradeoffs | Verdict |
|---|---|---|---|
| **1. Sanctuary Core — Pilot Slice v1** | PvE + 1v1 Shared-Boss Clash + Sunday Raid/Projector + 37-Hex Island (5 merges) + QR Check-in + Printed/Magic Elder QR + Scheduled `WORSHIP_LOCK` + Lazy `TH1971`/`ESV` Book Packs | Ships clean, bug-free MVP in **8–10 weeks**; covers competitive & cooperative youth; Phase 1.5 adds Drought/Seasons/Catch once validated | **Selected** |
| **2. Full Approach 1 All-at-Once** | Pilot Slice + Drought + Seasons/HoF + Ghost AI + Catch + 6 full phrasing packs | 5–6 months solo; high risk of unpolished edge cases and pastor-review bottleneck | Deferred (via Phase 1.5) |
| **3. Arena & Raid Only** | Card Quiz Clash + Raid (no Shared Island) | Misses cooperative spatial building for non-competitive youth | Rejected |

### 3.2 Architecture Decision Records (ADRs for Post-MVP Native Porting)

#### `ADR-01`: Single Unified Pure Reducer (`src/domain/battle/engine.ts`)
- **Context:** Post-MVP may become a native Mobile/Desktop game (Unity/C#, Godot/GDScript, Flutter/Dart, React Native). Splitting match transitions across ad-hoc service methods breaks replayability and cross-language porting.
- **Decision:** All domain logic (`src/domain/*`) is pure TypeScript with zero `next`, `react`, `drizzle-orm`, or browser imports. Battle & Raid state transitions execute through a **single deterministic reducer**:
  `step(state, action | { type: 'TICK' }, nowMs, seed) -> { nextState, domainEvents }`
- **Consequences & Porting Path:** Vitest validates every turn, lifeline, timeout, and damage invariant independently. Native clients can either call the authoritative API or port the single `step()` state machine 1:1 using the Vitest suite as conformance vectors.

#### `ADR-02`: Data-Driven Content Definitions (JSON + Zod)
- **Context:** Hero archetypes, 12+ Biblical cards, weekly bosses, merge recipes, mascots, and questions will expand every 1–2 months.
- **Decision:** All static game catalog data is stored as typed JSON records validated by Zod schemas (`src/content/*`). Card effects use declarative effect descriptors rather than hardcoded switch blocks per card ID.
- **Consequences & Porting Path:** Content creators/church leaders add cards/questions without touching engine logic; native clients consume identical JSON catalogs.

#### `ADR-03`: Server-Authoritative Turn Clock, Deadlines & Optimistic Concurrency
- **Context:** Quiz speed tiers, 15s/10s deadlines, Lamp Oil balances, and concurrent P1/P2 `POST` requests during Live 1v1 cannot trust client clocks or unprotected read-modify-write DB updates.
- **Decision:**
  1. **Lazy Turn Clock + Single Raid Ticker:** Every battle API read or write first applies `step(state, { type: 'TICK' }, serverNowMs, seed)` so expired Quiz/Card phases advance deterministically even if a client drops Wi-Fi. Sunday Raids additionally run one in-process ticker that **rehydrates active `ACTIVE` raids from PostgreSQL on server boot**.
  2. **Optimistic Concurrency Control:** `battle_matches` includes an integer `version` column; mutations execute `UPDATE ... WHERE id = $1 AND version = $2`, retrying cleanly on conflict so P1 and P2 actions never overwrite each other.
- **Consequences & Porting Path:** Zero stuck matches on Wi-Fi drops, zero lost actions, and zero state corruption on VPS restarts.

#### `ADR-04`: Tech Stack & Deployment Topology
- **Context:** Solo developer (15+ yrs Web/Graphic/Church IT) building with AI coding agents (Antigravity + Claude Code CLI) for a 10–20 person pilot on a VPS.
- **Decision:** **Next.js 15 (App Router) + TypeScript (strict) + Tailwind CSS (PWA)** + **PostgreSQL + Drizzle ORM + Zod** + **Vitest (`jsdom` + real Postgres integration) + Playwright**, styled via **2D Clean SVG + CSS/Framer Motion**, deployed via Docker Compose (App + Postgres + Caddy TLS) with automated `pg_dump` backup cron.

#### `ADR-05`: Real-Time Transport (Next.js 15 SSE + Caddy Configuration)
- **Context:** Sunday Live Boss Raid (10–20 players + 16:9 Projector Mode) and Live 1v1 need live updates over unstable church Wi-Fi.
- **Decision:** Use **Server-Sent Events (`GET /api/.../events`)** + **REST POST** wrapped behind an abstract `RealtimeBroadcaster` interface, adhering strictly to 3 Next.js 15 / Caddy requirements:
  1. Store the in-memory `RealtimeBroadcaster` singleton on `globalThis` (prevents Next.js dev HMR from creating duplicate disconnected buses).
  2. Every SSE route handler exports `export const dynamic = 'force-dynamic'` and `export const runtime = 'nodejs'`.
  3. Caddy reverse proxy sets `flush_interval -1` on SSE routes so events never stall in reverse-proxy buffers.
  4. On connect/reconnect, the stream immediately emits a full `snapshot` event from PostgreSQL.
- **Consequences & Porting Path:** Reliable auto-reconnecting real-time in one Node.js process; swappable to Redis Pub/Sub + WebSockets post-MVP.

#### `ADR-06`: Anti-Addiction & Ethical Economy
- **Decision:** Enforce a hard **3 Lamp Oil/day cap** (reset at `00:00 Asia/Bangkok`, non-stackable, non-purchasable), **Sabbath Rest Mode** at `0` Oil (allowing zero-reward Friendly Sparring at church or Sunday Raid), deterministic **Awakening Shards** upgrades instead of slot-machine gacha, and **Grace Welcome-Back** after ≥ 3 days away instead of punishing streak resets.

#### `ADR-07`: Authoritative QR Presence, Canonical `weekKeyBkk()` & 3-State Sanctuary Window
- **Context:** Client-submitted GPS coordinates can be spoofed, URL query parameters leak into proxy logs, and weekly limits fail if "week" boundaries drift between Monday ISO vs. Sunday.
- **Decision:**
  1. **Canonical Week Key:** Define one shared pure function `weekKeyBkk(nowUtc: Date): string` returning the **Monday-start ISO week (`YYYY-Www`) in `Asia/Bangkok`** for all tile caps, elder scans, seen-question filters, and weekly focuses.
  2. **3-State Sanctuary Window:** Resolves to `AT_HOME` | `SANCTUARY_OPEN` | `WORSHIP_LOCK` (overlapping schedules favor `WORSHIP_LOCK`; manual override with optional expiration beats recurring schedule).
  3. **Authoritative QR + Transient POST-Only GPS Arrival Pulse:** Rotating 5-min Church QR/PIN (`HMAC-TOTP`) is the authoritative indoor check-in proof. Browser GPS (`<= 200m` Haversine) is an optional arrival cue sent **strictly in a `POST` JSON body** (never URL query strings) and verified in memory without persistence or logging.

#### `ADR-08`: Frictionless Role-Based Auth & Minor Safety (PDPA Hardened)
- **Context:** Pilot includes minors aged 12–19 (`PDPA` compliance) alongside adults and seniors.
- **Decision:**
  - **Youth (`YOUTH`):** Join via `Church Invite Code + Unique Display Name (UNIQUE(church_id, display_name)) + 6-digit PIN` (Node `crypto.scrypt` + per-user salt). Enforces **PIN rate-limiting & lockout** (`5` consecutive failed attempts → `15 min` lockout + Leader reset option). First-time onboarding for users `< 20` years old displays a **PDPA Parental Consent Notice** logging `parental_consent_accepted_at`.
  - **Cookies & CSRF:** HTTP-only HMAC-signed session cookie (`SameSite=Lax`, `Secure` in prod) + `Origin`/`Host` header verification on all state-mutating endpoints.
  - **Elder (`ELDER`):** Primary UX is a **Leader-Printable Weekly Elder QR Card** (zero phone battery/browser friction). Optional `/elder/[personalToken]` 1-page Magic Link allows tech-comfortable elders to post weekly encouragement notes or suggest quiz questions without logging in.
  - **Leader (`LEADER`):** Bootstrapped via CLI seed/bootstrap script (`scripts/bootstrap-leader.ts`) with strong passphrase/PIN.

#### `ADR-09`: Respectful Theological Framing & Minor Social Safety
- **Decision:** Biblical figures are Tactical Cards supporting Youth Heroes; bosses are symbolic trials (*Doubt*, *Anxiety*, *Fear*, *Fatigue*); Mascot Builders are friendly animals. Zero open free-text chat, zero DMs, zero public profiles—only preset encouraging emotes and Leader-reviewed Elder notes.

#### `ADR-10`: Game-Design Synthesis Matrix
| Source Game | Adopted in Pilot Slice v1 | Deferred (Phase 1.5/2) or Rejected |
|---|---|---|
| **Hearthstone** | Hero + 2-Mana Hero Power, Mana Curve, Keywords (`Battlecry`, `Taunt`, `Shield`, `Heal`, `Inspire`, `Discover`) | Rejected: 30-card decks, 15-min matches |
| **Marvel Snap** | **6-Turn / ~2.5-Min match**, 8-card deck, simultaneous card plays | Rejected: Snap cube betting |
| **Quiz RPG: Mystic Wiz** | Quiz answer fuels Spirit & Combo, speed tiebreaker | Fixed question memorization via **Turns 1/3/5 + `user_seen_questions`** |
| **Summoners War** | **Awakening / Transform** & **2A starter parity** | Rejected: Endless rune RNG & auto-repeat |
| **TerraScape** | **37-Hex Grid + 5 Core Merge Recipes**, meadow recycling, silhouette hints | Phase 1.5: 3-tile Meta-Merge; Rejected: negative scores |
| **Timberborn** | **Wellbeing Score + Sabbath Rest + Beaver Mascots** | Phase 1.5: Weekly Drought cycle |
| **Pokémon GO!** | **Church Presence Check-in + Co-op Boss Raid** | Phase 1.5: Sanctuary Catch minigame; Rejected: `GPS_ONLY` security |
| **Finch / Sky** | Grace Return (zero streak guilt) + Elder face-to-face blessing | — |
| **Monopoly GO!** | — | Phase 2: Journey board, sticker exchange; Rejected: x100 casino dice & Shutdowns |

#### `ADR-11`: Bilingual TH/EN Localization & Copyright-Safe Lazy Bible Version Packs
- **Context:** Youth carry different physical Bibles (**`TH1971`** default for Thai, **`ESV`** default for English, plus optional `THSV11`, `NIV`). Quoting translation-specific verses creates copyright risk and an unsustainable `N × 120` phrasing maintenance burden.
- **Decision:**
  - All UI copy, catalogs, and questions use `LocalizedText = { th: string; en: string }` (default `th`).
  - **On-Demand Bible Version Packs (`TH1971`, `ESV`, `THSV11`, `NIV`):** Each pack (`src/content/bible-packs/[code].json`) stores **ONLY canonical Book Names, abbreviations, and reference formatting rules** (e.g., `"1 ซามูเอล"` vs `"1 Samuel"`), fetched lazily when switching the **Bible Version Dropdown** (`GET /api/content/bible-pack/[versionCode]`, cached via `ETag`) and saved to `users.preferred_bible_version`.
  - Questions are researched in English (`ESV`-aligned concepts) and localized into translation-neutral Thai (`TH1971`-aligned concepts) focusing on events, people, and meaning—zero copyrighted verse text or translation-specific wording traps.

---

## 4. Portable Game Mechanics & Rules Specification

### 4.1 Heroes / Titans & 12 Biblical Figure Cards

#### 4 Starter Youth Hero Archetypes
Every Hero starts with **20 Max HP**, a **Hero Power (Cost: 2 Mana, 1/turn)**, and **Transform (Awakened Form)** unlocked at **100 Spirit Gauge** (lasts **2 turns**).

| Archetype | Role | Hero Power (2 Mana) | Transform: Awakened Form (100 Spirit, 2 Turns) |
|---|---|---|---|
| **Worshipper** *(ผู้สรรเสริญ)* | Tempo / Buff | **Song of Courage:** Friendly card gains `+1 ATK / +1 HP` this turn. | **Radiant Praise:** All friendly cards gain `+2 ATK` and `Shield` on play; Hero Power costs `0` Mana. |
| **Intercessor** *(ผู้อธิษฐานเผื่อ)* | Control / Heal | **Prayer Shield:** Restore `2 HP` to your Hero or a friendly card. | **Watchtower Grace:** Restore `4 HP` immediately; Hero takes `-1` damage from all hits for 2 turns. |
| **Messenger** *(ผู้ประกาศพระคำ)* | Combo / Quiz | **Sharp Recall:** Draw 1 card AND apply `REVEAL_SCRIPTURE_HINT` to your next Quiz Clash. | **Voice of Truth:** Quiz Combo multiplies Spirit gain by `1.5x`; playing a card deals `1` direct damage to the Boss. |
| **Servant-Builder** *(ผู้รับใช้ก่อสร้าง)* | Board / Defense | **Reinforce:** Summon a `1/2 Helper Beaver` token on your board. | **Master Builder:** Friendly board gains `+1/+1` aura; heal `2 HP` at turn end. |

#### 12 Biblical Figure Cards (8 Day-1 Starters + 4 Unlockables)
`[Builder/Designer Call]` New players start on Day 1 with **8 Starter Cards unlocked immediately** (*David, Esther, Daniel, Peter, Nehemiah, Ruth, Hannah, Mary*) so weekday joiners can form an 8-card deck right away. The remaining **4 Heroic Cards** (*Paul, Moses, Joshua, Elijah*) unlock via Daily Cipher milestones, PvE Boss clears, Sunday Check-ins, or Awakening Shards.

| # | Figure | Cost | Base ATK/HP | Keyword | Base Effect (Combat + Quiz Synergy) | Awakened (2A) Upgrade | Ref |
|---|---|---|---|---|---|---|---|
| 1 | **David (ดาวิด)** | 2 | 2/2 | `Battlecry` | Deal `2` dmg if Boss/target ATK ≥ 4 (Giant Slayer) | `3/2`, Giant Slayer deals `3` dmg | 1 Sam 17:45–50 |
| 2 | **Esther (เอสเธอร์)** | 3 | 1/4 | `Shield` | Give another friendly card `Shield` | `2/5`, `Shield` all allies + `SECOND_CHANCE` | Est 4:14–16 |
| 3 | **Daniel (ดาเนียล)** | 3 | 2/3 | `Inspire` | Combo ≥ 2 → `+2/+2`; `Battlecry`: `ELIMINATE_TWO` | `3/4`, Combo ≥ 1 → `+2/+2` + `ELIMINATE_TWO` | Dan 6:10–22 |
| 4 | **Peter (เปโตร)** | 2 | 2/3 | `Taunt` | Boss attacks Peter first | `3/4`, gains `Shield` on Hero Transform | Matt 16:18 |
| 5 | **Paul (เปาโล)** *(Unlock)* | 4 | 3/4 | `Inspire` | Turn end: `+15 Spirit` | `4/5`, `+20 Spirit`, draw 1 + `DOUBLE_SPIRIT_NEXT` | Phil 4:13 |
| 6 | **Nehemiah (เนหะมีย์)** | 3 | 1/5 | `Taunt` | `Battlecry`: Restore `3 HP` to Hero | `2/6`, restore `4 HP` + `+1 HP` to allies | Neh 4:14–18 |
| 7 | **Moses (โมเสส)** *(Unlock)* | 5 | 3/5 | `Battlecry` | Deal `2` dmg to Boss + `2` to enemy barriers | `4/6`, deals `3` dmg + heals Hero `2 HP` | Exod 14:21 |
| 8 | **Ruth (นางรูธ)** | 1 | 1/2 | `Heal` | `Battlecry`: Heal an ally `2 HP` | `2/3`, heal `3 HP` + `+1 ATK` | Ruth 1:16 |
| 9 | **Joshua (โยชูวา)** *(Unlock)* | 4 | 4/3 | `Battlecry` | If answered within 6s, `+2 ATK` this turn | `5/4`, `+1 ATK` to all allies on play | Josh 1:9 |
| 10 | **Hannah (นางฮันนาห์)** | 2 | 1/3 | `Heal` | Turn start: Heal Hero `1 HP` & `+10 Spirit` | `2/4`, heal `2 HP` & `+15 Spirit` | 1 Sam 1:27 |
| 11 | **Elijah (เอลียาห์)** *(Unlock)* | 5 | 4/4 | `Battlecry` | If holding a Turn Relic, deal `3` dmg to Boss | `5/5`, deals `4` dmg + breaks Boss Shield | 1 Kgs 18:36–38 |
| 12 | **Mary (มารีย์)** | 1 | 1/2 | `Inspire` | `Battlecry`: Next card costs `1` less + `EXTEND_TIMER` | `1/3`, costs `1` less + `+10 Spirit` + `EXTEND_TIMER` | Luke 1:38 |

---

### 4.2 Unified Battle Reducer, Shared-Boss 1v1 & Quiz Clash Rules

```mermaid
stateDiagram-v2
    [*] --> MatchInit : "Draw 3, HP=20, Mana=2, Boss=Shared"
    MatchInit --> TurnStart : "Turns 1..6 (Mana = min(7, Turn+1))"
    TurnStart --> QuizClash : "Turns 1, 3, 5 ONLY (3 Qs/Match)"
    TurnStart --> CardPhase : "Turns 2, 4, 6 (Direct Tactical Play)"
    QuizClash --> CardPhase : "MCQ_4 (15s) or TRUE_FALSE (10s) + Relic Award"
    CardPhase --> CombatPhase : "Simultaneous Card Play / Hero Power / Transform"
    CombatPhase --> BossPhase : "Units & Hero Strike Shared Boss/Barriers"
    BossPhase --> TurnEnd : "Boss Counterattacks Taunts -> Hero"
    TurnEnd --> WorshipPaused : "If WORSHIP_LOCK starts mid-match"
    TurnEnd --> TurnStart : "If Turn < 6 and Hero HP > 0 and Boss HP > 0"
    TurnEnd --> MatchFinished : "Boss HP <= 0 or Turn == 6 or Hero HP <= 0"
```

#### Core Combat Rules (~2.5-Minute Matches)
- **Quiz Cadence (Fixes Question Exhaustion & Pacing):** Quiz Clash runs on **Turns 1, 3, and 5** (`3` questions per match → max `9` questions across 3 daily Oil). Paired with `user_seen_questions`, players never exhaust or repeat the weekly focus pool in 1–2 days!
- **Simultaneous CardPhase & No Summoning Sickness:** Both players (in 1v1 Shared-Boss Clash Race) commit cards/Hero Power/Transform concurrently (`20s` cap in 1v1; untimed in PvE). Newly played cards attack immediately in the same turn's `CombatPhase` (auto-resolved left-to-right: enemy `Taunt` barriers first, then Symbolic Boss).
- **1v1 Shared-Boss Clash Race (Theologically Safe PvP):** Both youth fight **side-by-side against separate instances/lanes of the same Shared Symbolic Boss** (max `6` turns). On Quiz Turns `1, 3, 5`, they compete directly for the **Turn Relic** (faster accurate player wins it; within `300ms` server-tie window both get a minor Blessing). Whoever defeats the Boss fastest—or deals higher net Boss damage by Turn 6—wins the Friendly Clash! **Biblical cards never hit another player's cards.**
- **Sunday Live Boss Raid (0 Oil — Exact Balance Model):**
  - `BossMaxHP = 150 * activePlayerCount` (latecomers joining mid-raid add `+150` to `BossMaxHP` and `BossCurrentHP`).
  - **8 Synchronized Rounds:** Quiz Clash every round (`20s`) + 1 Card/Hero action. Each correct answer deals `12` base damage + card/hero damage (`8–14` avg), multiplied by `1.5x` **Unity Miracle** when `>= 70%` of the room answers correctly (`~22–30 dmg/player/round`, totaling `176–240 * N` over 8 rounds—comfortably clearing `150 * N` with teamwork while remaining tense if accuracy drops).
  - Boss counterattacks (`3–4` AoE dmg/round, reduced by Elder Blessing `+10 HP`, Shields, and heals). Players at `0 HP` enter **Interceding Spirit** support mode until healed.

#### Quiz Formats & 5 Server-Authoritative `QuizBuff` Modifiers
- **`MCQ_4`:** 4 choices (`A/B/C/D`), `15s` base server timer (`FAST <= 5000ms`).
- **`TRUE_FALSE`:** 2 choices (`True/จริง`, `False/เท็จ`), `10s` base server timer (`FAST <= 3500ms`).
- **Spirit Gain:** `20 + min(combo * 5, 20) + (FAST ? 5 : 0)` (`* 1.15` Sword Carrier; `* 1.5` `DOUBLE_SPIRIT_NEXT`). Incorrect/timeout logs **only `scriptureRef`** to `missedReferences[]` (never full verse text).
- **5 `QuizBuff` Types (Applied to Next Quiz Turn):**
  - `ELIMINATE_TWO` (*Daniel*): Server masks 2 wrong indices before sending options (never exposes `correctIndex`); converts to `+4s` on `TRUE_FALSE`.
  - `EXTEND_TIMER` (*Mary*): Adds `+5000ms` to server deadline.
  - `REVEAL_SCRIPTURE_HINT` (*Messenger*): Displays Book & Chapter hint (formatted in user's active Bible Version Pack).
  - `SECOND_CHANCE` (*Esther 2A*): Preserves `combo` across 1 wrong/timeout answer.
  - `DOUBLE_SPIRIT_NEXT` (*Paul 2A*): `1.5x` Spirit & `+1` bonus Combo on next correct answer.

---

### 4.3 Physical Bible Loop & Selectable Bible Version Packs

> **Hard Invariant:** No DB table, seed file, version pack, or API payload may store or transmit full Bible verse text.

1. **Bible Version Dropdown + Lazy Asset Loading (`ADR-11`):**
   - Defaults: **`TH1971`** (Thai) and **`ESV`** (English); optional **`THSV11`**, **`NIV`**.
   - Client loads only the active pack on boot; switching the dropdown fetches `GET /api/content/bible-pack/[versionCode]` (ETag + memory cached) and saves via `PATCH /api/me/preferences`.
   - Packs contain **Book Names, abbreviations, and reference formatters only**—zero copyrighted verse text.
2. **Weekly Bible Focus & Anti-Repeat:** `70%` from active Weekly Focus, `30%` evergreen; `user_seen_questions` ensures no repeat questions within the same `weekKeyBkk()`.
3. **Daily Paper Bible Cipher (1/day, Untimed):** Reference formatted in user's chosen Bible version + translation-neutral meaning/context question → grants `1 Basic Island Tile` + Awakening Shards.
4. **Sunday Physical Bible Check-in:** Leader quick-approves paper Bibles brought to church → grants 7-day `"Sword Carrier"` buff (`+15%` Spirit charge + golden bookmark icon).

---

### 4.4 Shared Church Island Lite (37-Hex TerraScape Merge + Mascots)

One persistent **37-hex Axial Coordinate Grid** (`|q| <= 3, |r| <= 3, |q + r| <= 3`) per church, with center `(0, 0)` as the permanent **Sanctuary Spring**. *(Weekly Drought & 4-Week Seasons/HoF are deferred to Phase 1.5.)*
- **6 Basic Tiles (Max `2` placements/player/`weekKeyBkk`):** `PRAYER_TENT`, `WORSHIP_CAMP`, `WORD_SCROLL`, `FELLOWSHIP_FIRE`, `WATER_DAM` (`+4 Wellbeing` & future Drought prep), `GARDEN_PLOT`.
- **5 Core Merge Recipes (Consumed neighbor hexes revert immediately to open meadow):**
  1. `PRAYER_TENT + WORSHIP_CAMP` → **Upper Room** (`+10 Wellbeing`, `+5%` Raid Healing)
  2. `WORD_SCROLL + PRAYER_TENT` → **Lighthouse Tower** (`+10 Wellbeing`, reveals 1 Cipher book hint/wk)
  3. `FELLOWSHIP_FIRE + GARDEN_PLOT` → **Agape Feast Hall** (`+12 Wellbeing`, `+5` group Shards/wk)
  4. `WORD_SCROLL + FELLOWSHIP_FIRE` → **Youth Cell Hub** (`+10 Wellbeing`, `+1` Card Shard/wk)
  5. `WORSHIP_CAMP + FELLOWSHIP_FIRE` → **Sanctuary Amphitheater** (`+12 Wellbeing`, `+10%` Raid Damage)
- **Cross-Player Unity Halo:** Merges using tiles from **≥ 2 different youth** gain a golden Halo (`+50%` Wellbeing).
- **Silhouette Hints & Mascots:** Adjacent partial matches show TerraScape ghost previews; 2D SVG **Mascot Builders** (*Chai the Dam Beaver*, *Eli the Dove*, *Mimi the Lamb*, *Toby the Carpenter Beaver*) work on built tiles and enter **Sabbath Rest** when a player's daily `3` Lamp Oil reaches `0`.

---

### 4.5 Sanctuary Window Scheduler, Check-in & Elder's Blessing

1. **3-State Sanctuary Window (`Asia/Bangkok`):**
   - `AT_HOME` (default off-hours: Daily PvE, Daily Cipher, Island allowed; Raid/Check-in dormant).
   - `SANCTUARY_OPEN` (e.g., Sun `08:30–09:45`, `11:30–13:30`, Sat `13:00–17:00`: unlocks Church Check-in, Raid, 0-Oil Friendly Sparring).
   - `WORSHIP_LOCK` (e.g., Sun `09:45–11:30` or Leader `FORCE_WORSHIP_LOCK`): **Hard-pauses any active match** (`PAUSED_WORSHIP`, resumable post-service or refundable for `1` Oil) and displays a calm *"Worship in Progress"* focus screen.
   - Evaluation: Non-expired Manual Override > Recurring Schedule (`WORSHIP_LOCK` beats `SANCTUARY_OPEN` on overlap) > `AT_HOME`.
2. **Authoritative QR Check-in + POST-Only GPS Arrival Pulse:**
   - Primary indoor verification is the **5-min Rotating Church QR / 6-digit PIN** (`HMAC-TOTP`).
   - Browser GPS (`<= 200m` Haversine) acts strictly as an optional Arrival Pulse submitted via `POST` JSON body—never query params, never persisted.
3. **Elder's Blessing (Printed QR Card Primary + Optional Magic Link):**
   - `/leader` generates printable weekly **Elder Blessing QR Cards** (zero mobile friction for seniors), plus an optional 1-page `/elder/[token]` Magic Link for elders who want to write a weekly note or suggest 1 quiz question. Youth scan up to `3` unique elders per `weekKeyBkk` (`+10 HP` Raid shield + elder's note).

---

### 4.6 4-Week Pilot Curriculum (`src/content/questions-seed.json`)
~120 bilingual (`{ th, en }`) questions modeled on **"Anchored: Real Faith for a Digital Generation"** (`20 Quiz Clash + 7 Ciphers` × 4 weeks + `>= 12` Evergreen; ~65% `MCQ_4`, ~35% `TRUE_FALSE`), reviewed by the Pastor via `docs/PASTOR_CONTENT_REVIEW.md` before pilot launch:
- **Week 1 — Identity:** Psalm 139:13–16, Eph 2:10, 1 Sam 16–17 (*Goliath of Doubt*)
- **Week 2 — Courage:** Daniel 1, 3, 6; Esther 4; Josh 1:9 (*Walls of Fear*)
- **Week 3 — Community:** Acts 2:42–47, Eccl 4:9–12, Neh 4 (*Storm of Anxiety*)
- **Week 4 — Active Faith:** 1 Tim 4:12, Mark, Acts 9, Ruth 1 (*Wilderness Fatigue*)

---

## 5. System Architecture & Data Model

### 5.1 Module Layout
```text
src/
├── domain/                 # Pure TypeScript (zero Next/React/DB imports)
│   ├── shared/{types.ts,time.ts}         # LocalizedText, BibleVersionCode, weekKeyBkk()
│   ├── economy/lamp-oil.ts               # 3/day ICT reset, Sabbath rest, Grace return, Shards
│   ├── sanctuary/{scheduler.ts,presence.ts} # 3-state window, Haversine, HMAC-TOTP PIN
│   ├── quiz/{engine.ts,bible-pack.ts}    # MCQ_4/TF, 5 QuizBuffs, pack book-name overlay
│   ├── battle/engine.ts                  # Unified step(state, action|TICK, nowMs, seed) reducer
│   └── island/engine.ts                  # 37-hex axial math, 5 BFS merges, meadow recycling
├── content/                # Zod-validated JSON catalogs + lazy bible-packs/
├── i18n/                   # th.json, en.json
├── server/                 # Drizzle DB, scrypt auth + rate-limit, globalThis SSE, services + Raid ticker
└── app/                    # Mobile PWA + /elder/[token] + /leader + /projector/[raidId]
```

### 5.2 PostgreSQL / Drizzle Schema Summary
- `churches`: `id`, `name`, `invite_code`, `lat_approx`, `lng_approx`, `geofence_radius_m`, `qr_secret`, `override_mode` (`AUTO|FORCE_OPEN|FORCE_WORSHIP_LOCK|FORCE_AT_HOME`), `override_expires_at`, `timezone` (`Asia/Bangkok`).
- `sanctuary_schedules`: `id`, `church_id`, `day_of_week`, `start_time`, `end_time`, `window_mode` (`SANCTUARY_OPEN|WORSHIP_LOCK`), `label_i18n`, `is_enabled`.
- `users`: `id`, `church_id`, `role` (`YOUTH|LEADER`), `display_name` (`UNIQUE(church_id, display_name)`), `pin_hash`, `pin_failed_attempts`, `pin_locked_until`, `parental_consent_accepted_at`, `preferred_locale` (`th|en`), `preferred_bible_version` (`TH1971|THSV11|ESV|NIV`), `avatar_json`, `active_hero_id`, `lamp_oil`, `last_oil_reset_date`, `last_active_date`, `awakening_shards`, `sword_carrier_until`.
- `user_cards`: `user_id`, `card_id`, `is_awakened`, `deck_slot` (`0–7` nullable).
- `user_seen_questions`: `user_id`, `question_id`, `week_key`, `seen_at` (`UNIQUE(user_id, question_id, week_key)`).
- `elders` & `elder_blessings`: `id`, `church_id`, `display_name`, `magic_token`, `encouragement_note`; `elder_blessings` unique `(elder_id, user_id, week_key)`.
- `weekly_focus` & `questions`: `format` (`MCQ_4|TRUE_FALSE`), `prompt_i18n`, `options_i18n`, `correct_index`, `book_id`, `chapter`, `verse_ref` *(never full verse text)*, `approval_status`.
- `islands` & `island_tiles`: `islands` (`id`, `church_id`, `wellbeing_score`, `xp`); `island_tiles` (`id`, `island_id`, `q`, `r`, `tile_type`, `merged_into`, `contributor_ids_json`, `is_unity_halo`). *(Phase 1.5 migrates to `island_seasons` + `island_weekly_cycles`.)*
- `battle_matches`: `id`, `mode` (`PVE|PVP_SHARED_BOSS|SPARRING`), `room_code`, `version` (integer optimistic lock), `state_json`, `turn`, `status` (`ACTIVE|PAUSED_WORSHIP|FINISHED|ABANDONED`), `winner_user_id`.
- `raids` & `raid_participants`: `max_hp`, `current_hp`, `current_round`, `round_deadline_at`, `status`; participant `current_hp`, `is_interceding`, `combo`.
- `sanctuary_checkins` & `telemetry_events`: zero raw lat/lng columns.

---

## 6. Post-MVP Porting & What's Left to the Builder
- **Porting:** `src/domain/battle/engine.ts` (`step()`) and `src/content/*.json` transfer cleanly to C#/Dart/GDScript or run on the same Node/Postgres backend behind WebSockets.
- **Builder Deliverables (Implementation Plan):** Exact Drizzle migrations, Leader bootstrap CLI, SVG component assets, Docker + Caddy (`flush_interval -1`) + `pg_dump` backup cron, real-Postgres & `jsdom` tests, Playwright E2E with fake clocks, and Pastor Review / Playtest checklists.
