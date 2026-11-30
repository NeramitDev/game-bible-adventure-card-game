# AGENTS.md — Bible Adventure: Game-1 (Sanctuary Core Pilot Slice v1)

Single Source of Truth for AI coding agents (**Antigravity** and **Claude Code CLI** via `CLAUDE.md -> @AGENTS.md`). Always run sessions with working directory `Bible-Adventure/Game-1/`.

## 1. Source-of-Truth Documentation & Scope Fence
Read the matching sections before writing or editing code:
- **Execution Plan (CANONICAL):** `./Plan.md` *(Earlier `../docs/superpowers/plans/*.md` are design-phase archives; `Game-1/Plan.md` is the single live source of truth. Always claim the `Owner` column before starting a task.)*
- **Design Spec (EN / TH):** `../docs/superpowers/specs/2026-11-26-sanctuary-core-mvp-design.md` (TH: `.th.md`)
- **Visual & UX Spec:** `./DESIGN.md`

**Stop-and-Ask & Scope Fence:**
- NEVER implement Phase 1.5 / Phase 2 features (Weekly Drought, 4-Week Island Seasons/HoF, Meta-Merge, Sanctuary Catch minigame, Async Ghost AI, `KJV`/`TNCV`, Monopoly Board).
- NEVER weaken or alter assertions in a test to make it pass.
- NEVER edit `DESIGN.md` or Spec files without asking the user first.
- NEVER add npm dependencies outside the pinned stack without user approval.
- If a spec requirement is ambiguous or contradicts an invariant, STOP and ask the user.

## 2. Pinned Tech Stack & Commands
- **App:** Next.js `15.x` (`create-next-app@15`, TypeScript `strict: true`), Tailwind CSS `^4` (`@theme` tokens in `src/app/globals.css`), Framer Motion + 2D SVG
- **Data:** PostgreSQL 16 + Drizzle ORM + Zod
- **Testing:** Vitest (`node` + `jsdom` + `@testing-library/react`, `fileParallelism: false` for real-Postgres server tests via `docker-compose.test.yml` port `5433`), Playwright
- **Package Manager:** `npm` (`package-lock.json` — never swap to bun/pnpm). Run ONLY `npm run` scripts defined in `package.json`: `test:unit`, `test:int`, `test:e2e`, `typecheck`, `lint`, `build`, `db:up`, `db:migrate`, `db:seed`.
- **Database Safety:** ALWAYS use `drizzle-kit migrate`. **NEVER run `drizzle-kit push`** (risks destructive column drops). Test setup MUST assert `DATABASE_URL` points to port `5433` and a DB name ending in `_test`.

## 3. Non-Negotiable Domain & Safety Invariants
1. **Pure Domain Engine (`src/domain/*`):**
   - Enforced by ESLint `no-restricted-imports` (`next`, `react`, `drizzle-orm`, `postgres`, `node:*` forbidden) and `no-restricted-globals`/`syntax` (`window`, `document`, `Math.random`, `Date.now` forbidden).
   - Battle & Raid transitions execute through ONE unified deterministic reducer storing `rngState` inside `BattleState`:
     `step(state: BattleState, action: BattleAction | { type: 'TICK' }, nowMs: number) -> { nextState: BattleState; domainEvents: BattleDomainEvent[] }`.
   - Canonical weekly key: `weekKeyBkk(nowUtc)` (Monday-start ISO week `YYYY-Www` in `Asia/Bangkok`).
2. **Zero Full Bible Text & Copyright Safety:**
   - Never store, seed, log, or transmit full Bible verse text or copyrighted phrasing overrides.
   - Lazy Bible packs (`TH1971`, `ESV`, `THSV11`, `NIV`; defaults `TH1971` for `th`, `ESV` for `en`) contain ONLY canonical Book Names, abbreviations, and reference formatters, loaded via static import map in `GET /api/content/bible-pack/[versionCode]` (`ETag`, strict allowlist `400` otherwise).
3. **Theology, Question Pool & Anti-Addiction:**
   - Biblical figures NEVER attack each other: Live 1v1 races against a **Shared Symbolic Boss**; `barriers` are exclusively Boss-owned `Taunt` units.
   - Quiz cadence: **PvE / 1v1 = Turns 1, 3, and 5 only (3/match); Sunday Raid = every round (8 rounds)**. Only `approval_status = 'APPROVED'` questions may be served; `user_seen_questions` filters weekly repeats with least-recently-seen fallback if a user exhausts the weekly pool.
   - Hard `3` Lamp Oil/day cap (`00:00 Asia/Bangkok` reset, non-stackable, non-purchasable); Friendly Sparring and Sunday Raid cost `0` Oil.
   - **`WORSHIP_LOCK` Hard Pause:** Immediately transitions active matches/raids to `PAUSED_WORSHIP` (not waiting for `TurnEnd`), freezes `remainingMs` deadlines so `{ type: 'TICK' }` does not advance while paused, and allows post-service resume OR abandon with `min(3, oil + 1)` refund (`0` refund for `0`-Oil Sparring).
4. **Minor Safety & Privacy (Ages 12–35, primarily 12–20, PDPA):**
   - Never persist or log raw GPS coordinates (`lat`, `lng`). Send optional GPS arrival pulse strictly in `POST` JSON body (`<= 200m` Haversine); **never log raw request bodies or Zod parse input payloads** on `/api/sanctuary/*`. Rotating Church QR/PIN (`HMAC-TOTP`, 5-min window) is the authoritative indoor proof.
   - Auth: Youth (`ageGroup: 'UNDER_20' | 'ADULT'`, `< 20` requires PDPA parent/guardian consent notice) use `UNIQUE(church_id, display_name)` + 6-digit PIN (`crypto.scrypt` + per-user salt, rate-limited per IP + account: `5` account fails / `10` IP fails → `15m` lockout); Leaders require a `>= 12`-char passphrase.
   - Sessions & Tokens: `HttpOnly; SameSite=Lax` signed cookie containing `sessionVersion` (incremented on PIN reset/role change for instant revocation); CSRF `Origin`/`Host` check on all mutations; verify sessions inside route handlers/Server Components (never Edge middleware with Node crypto).
   - Printed Elder QR encodes a read-only signed `(elderId, weekKeyBkk)` + 4-char weekly backup code (scannable ONLY during `SANCTUARY_OPEN` after daily check-in); `/elder/[token]` magic tokens are stored SHA-256 hashed with `Referrer-Policy: no-referrer`; `/projector/[raidId]` requires a leader-issued `projectorToken`; Caddy redacts `/elder/*` and `/projector/*` query/path tokens from access logs.
   - Zero open free-text global chat, DMs, or public profiles.

## 4. Mandatory Next.js 15, SSE & Concurrency Patterns
- **Next.js 15 Async Request APIs:** Always `await params`, `await cookies()`, and `await headers()`. Pages querying PostgreSQL MUST export `export const dynamic = 'force-dynamic'`.
- **Battle State:** Enforce `battle_matches.version` optimistic locking (`UPDATE ... WHERE id = $1 AND version = $2`) with conflict retry; run lazy `TICK` on every battle read/write; hydrate active Sunday Raids in `src/instrumentation.ts` `register()` (`process.env.NEXT_RUNTIME === 'nodejs'` + `globalThis` ticker guard, single app replica `replicas: 1`).
- **Shared Island:** Execute all hex placements and 5-recipe BFS merges inside `db.transaction` with `SELECT ... FOR UPDATE` on the church `islands` row.
- **SSE & Caddy:** Store `RealtimeBroadcaster` on `globalThis`; every SSE route exports `dynamic = 'force-dynamic'` and `runtime = 'nodejs'`, sets `Cache-Control: no-cache, no-transform`, sends full DB `snapshot` on connect, sends `: keepalive` comment every `20s`, and unsubscribes on `request.signal` abort. Caddy sets `flush_interval -1` and skips gzip encoding on `text/event-stream`.

## 5. Cross-Agent TDD Workflow (Antigravity ↔ Claude Code CLI)
- Read the target Task in `./Plan.md`, matching section in Design Spec, and `./DESIGN.md` before coding.
- TDD cycle: failing test → verify fail → minimal clean code → run `npm run typecheck && npm run lint && npm run test:unit && npm run test:int`.
- Update `./Plan.md` Status Tracker (`Owner` claim on start; `- [x]` ONLY after all verification passes).
- Never read/print/commit `.env` or secrets; never touch production VPS/DB without explicit user approval; migrations require `pg_dump` backup + rollback plan.
- Git: Conventional Commits in English; **NEVER run `git commit` or `git push` unless explicitly requested by the user.**
