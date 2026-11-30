# แผนการพัฒนา (Implementation Plan) — Bible Adventure: Pilot Slice v1

> **สำหรับ Agentic Workers:** ใช้ `subagent-driven-development` (แนะนำ) หรือ `executing-plans` เพื่อทำตามแผนทีละ Task โดยมี Checkbox (`- [ ]`) กำกับทุกขั้นตอน

**เป้าหมาย:** พัฒนา **Pilot Slice v1** (กรอบเวลา **8–10 สัปดาห์**) ของเกม Web MVP สองภาษา (TH/EN) *Bible Adventure ("Sanctuary Core")* ครบทั้งด่าน PvE, Live 1v1 Shared-Boss Clash Race, Sunday Boss Raid + จอโปรเจกเตอร์ 16:9, เกาะ 37-Hex (5 สูตร Merge), Sanctuary Window 3 สถานะ (`WORSHIP_LOCK` Hard Pause), Dropdown เลือกเวอร์ชันพระคัมภีร์แบบ Lazy-Load (`TH1971`/`ESV` ค่าเริ่มต้น เก็บเฉพาะชื่อพระธรรม/เลขอ้างอิง), การ์ด QR พิมพ์แจกผู้ใหญ่ + Magic Link, และระบบควบคุม Leader + Auth ที่ปลอดภัยสำหรับผู้เยาว์

**สถาปัตยกรรม:** แยกตรรกะเกมเป็น Pure TypeScript Domain Engine (`src/domain/*`) ทำงานผ่าน Reducer กลาง `step(state, action | { type: 'TICK' }, nowMs, seed)` โดยไม่พึ่ง Next.js/React/DB เพื่อความแม่นยำในการเทสด้วย Vitest และพอร์ตไปแอป Mobile/Desktop ได้ตรงตัว ฝั่ง Next.js 15 App Router + PostgreSQL (Drizzle ORM) คุม Turn Clock, Optimistic Lock (`version`), Transaction `FOR UPDATE`, Rate-Limit PIN และส่งข้อมูล Real-Time ผ่าน SSE (`globalThis`, `force-dynamic`, Caddy `flush_interval -1`)

**Tech Stack:** Next.js 15 (App Router), TypeScript (strict), Tailwind CSS, PostgreSQL, Drizzle ORM, Zod, Vitest (`node` + `jsdom` + `@testing-library/react`), Playwright, Framer Motion + 2D SVG, Docker Compose + Caddy

**Spec อ้างอิง:** `docs/superpowers/specs/2026-11-26-sanctuary-core-mvp-design.md` (ฉบับไทย: `.th.md`)

## ข้อบังคับระดับโปรเจกต์ (Global Constraints)

- ใช้ Timezone `Asia/Bangkok` และฟังก์ชันกลาง `weekKeyBkk(nowUtc)` (สัปดาห์ ISO เริ่มวันจันทร์ `YYYY-Www`) ทั้งระบบ
- จำกัด **3 Lamp Oil/วัน** (รีเซ็ต `00:00 ICT`, ไม่ทบ, ซื้อเพิ่มไม่ได้); Friendly Sparring และ Sunday Raid ใช้ `0` Oil
- ห้ามเก็บตัวบทพระคัมภีร์เต็มหรือคำแปลที่มีลิขสิทธิ์ใน DB, Seed, Bible Packs (`TH1971`, `ESV`, `THSV11`, `NIV` เก็บเฉพาะชื่อพระธรรม & รูปแบบอ้างอิง), หรือ API
- พิกัด GPS (`<= 200m`) ส่งได้เฉพาะใน `POST` JSON body (ห้ามใส่ URL query string), ตรวจชั่วคราวใน RAM แล้วทิ้งทันที ห้ามบันทึก/log
- ห้ามให้บุคคลในพระคัมภีร์ตีกันเอง: 1v1 แข่งกันทำดาเมจใส่ **Shared Symbolic Boss** ตัวเดียวกัน
- เมื่อเข้าสู่ `WORSHIP_LOCK` ต้อง Hard Pause แมตช์ที่กำลังเล่น (`PAUSED_WORSHIP`) ทันที (กลับมาเล่นต่อหลังเลิกโบสถ์หรือกดยกเลิกเพื่อรับ 1 Oil คืนได้)
- `src/domain/*` ต้องเป็น Pure TypeScript 100% (ห้าม import `next`, `react`, `drizzle-orm`, หรือ Browser API)
- **กฎ Git:** ห้ามสั่ง `git commit` หรือ `git push` อัตโนมัติหลังจบแต่ละ Task — commit เฉพาะเมื่อผู้ใช้สั่งเท่านั้น

## จุดตรวจพิเศษระหว่างรีวิว (Review Focus — จับ 5 จุดเสี่ยงตาย)

1. **โกงเวลาเครื่อง, ข้อมูล Quiz รั่ว และ Battle Race Condition:** ป้องกันด้วย Server Timestamp, การตัด 2 ตัวเลือกคำนวณบน Server ใน **Task 4**, และ Optimistic Lock `battle_matches.version` ทดสอบกับ Postgres จริงใน **Task 8**
2. **แข่งกันวางไทล์บนเกาะ 37-Hex พร้อมกัน:** ป้องกัน Merge ซ้ำซ้อนด้วย `SELECT ... FOR UPDATE` บน Postgres จริงใน **Task 9**
3. **Wi-Fi โบสถ์หลุด, Server รีสตาร์ทกลาง Raid และเข้าช่วง `WORSHIP_LOCK` กลางแมตช์:** เทส SSE Snapshot Reconnect, การกู้ Raid Ticker จาก DB, และ Hard Pause ด้วย Fake Clock ใน **Task 7, 8, 9 และ 12**
4. **สลับ Dropdown เวอร์ชันพระคัมภีร์ตอนเน็ตหลุด หรือยิง Path แปลกปลอม:** เทส Allowlist (`400`) และ Fallback รักษา Pack เดิมบน UI ใน **Task 7 และ 10**
5. **ความปลอดภัยผู้เยาว์ (PDPA/PIN Brute-force), ตารางเวลาทับซ้อน และขอบเขตเที่ยงคืน ICT / `weekKeyBkk()`:** เทสที่ **Task 3 และ 7**

---

## โครงสร้างไฟล์ (File Structure Map)

```text
bible-adventure/
├── docker-compose.yml / docker-compose.test.yml / Dockerfile / Caddyfile
├── scripts/bootstrap-leader.ts & docs/{DEPLOYMENT.md,PASTOR_CONTENT_REVIEW.md}
├── src/
│   ├── domain/{shared,economy,sanctuary,quiz,battle,island}/
│   ├── content/ (Zod schemas, balance.ts, JSON catalogs, bible-packs/)
│   ├── i18n/ (th.json, en.json, useLocale.ts)
│   ├── server/{db,auth,realtime,services}/
│   └── app/ (PWA + /api/* + /elder/[token] + /leader + /projector/[raidId])
└── tests/{content,domain,server,ui,e2e}/
```

---

### Task 1: วางโครงโปรเจกต์, Test Postgres, Drizzle Schema และ Catalogs สองภาษา
- **ไฟล์หลัก:** `package.json`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `drizzle.config.ts`, `docker-compose.test.yml`, `src/domain/shared/types.ts`, `src/content/schemas.ts`, `src/content/balance.ts`, JSON catalogs (4 Heroes, 12 Cards, 5 Core Merges, 4 Bosses, 4 Mascots), `bible-packs/{manifest,TH1971,THSV11,ESV,NIV}.json`, `src/i18n/{th,en}.json`, `src/server/db/schema.ts`
- **งานย่อย (TDD):**
  - [ ] Step 1: ตั้งค่า Next.js 15 + TS strict + Vitest (`node` & `jsdom`) + Playwright + `docker-compose.test.yml` (Postgres 16 พอร์ต `5433`)
  - [ ] Step 2–3: เขียนและรันเทส `tests/content/catalogs.test.ts` (ตรวจ Schema + ยืนยันว่า 4 Bible Packs มีเฉพาะ Book Names/Ref Formatters ไม่มีตัวบทพระคัมภีร์) ให้ Fail ก่อน
  - [ ] Step 4–5: สร้างไฟล์ Schema, Catalog, Packs และ Migration (`npx drizzle-kit generate`) แล้วเทสให้ผ่านทั้งหมด

### Task 2: คลังคำถาม 4 สัปดาห์, สคริปต์สร้าง Leader และรอบตรวจจากศิษยาภิบาล
- **ไฟล์หลัก:** `src/content/questions-seed.json`, `src/server/db/seed.ts`, `scripts/bootstrap-leader.ts`, `docs/PASTOR_CONTENT_REVIEW.md`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทส `tests/content/questions-seed.test.ts` (ตรวจ ≥ 112 ข้อ ครบ `MCQ_4` + `TRUE_FALSE` สองภาษา `{th, en}` และไม่มีข้อความเกิน 220 ตัวอักษรหรือยกข้อพระคัมภีร์เต็ม)
  - [ ] Step 3–4: ค้นคว้าเนื้อหาซีรีส์ *"Anchored"* 4 สัปดาห์ (ESV → แปลไทยแนว TH1971), สร้าง CLI bootstrap Leader, และสร้างเอกสารให้ศิษยาภิบาลตรวจเนื้อหาคู่ขนานตั้งแต่สัปดาห์ที่ 1 แล้วรันเทสให้ผ่าน

### Task 3: Domain Engine — เศรษฐศาสตร์ Lamp Oil, `weekKeyBkk()`, Sanctuary Window 3 สถานะ และ Presence
- **ไฟล์หลัก:** `src/domain/shared/time.ts`, `src/domain/economy/lamp-oil.ts`, `src/domain/sanctuary/{scheduler.ts,presence.ts}`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทส `tests/domain/economy-sanctuary.test.ts` (ครอบคลุม `weekKeyBkk`, รีเซ็ตเที่ยงคืน `16:59/17:00 UTC`, Grace Return ≥ 3 วัน, `WORSHIP_LOCK` ชนะ `SANCTUARY_OPEN` เมื่อเวลาทับซ้อน, ระยะ Haversine `<= 200m`, และ PIN 5 นาที)
  - [ ] Step 3–4: เขียนโค้ด Pure TypeScript ทั้ง 4 ไฟล์และรันเทสให้ผ่าน

### Task 4: Domain Engine — Quiz Clash (เทิร์น 1/3/5), 5 Lifelines และตัวแปลงเวอร์ชันพระคัมภีร์
- **ไฟล์หลัก:** `src/domain/quiz/engine.ts`, `src/domain/quiz/bible-pack.ts`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทส `tests/domain/quiz.test.ts` (`MCQ_4` 15s / `TRUE_FALSE` 10s, `ELIMINATE_TWO` ตัด 2 ข้อผิดฝั่ง Server โดยไม่รั่ว `correctIndex` และแปลงเป็น `+4s` บน `TRUE_FALSE`, ครบทั้ง 5 `QuizBuff`, TIE 300ms, คัดกรองไม่ซ้ำ `seenQuestionIds` + สัดส่วน Weekly Focus 70/30)
  - [ ] Step 3–4: Implement และรันเทสให้ผ่าน

### Task 5: Domain Engine — Reducer กลางตัวเดียวสำหรับการต่อสู้ (`step()`)
- **ไฟล์หลัก:** `src/domain/battle/engine.ts`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทส `tests/domain/battle.test.ts` (เด็ค 8 ใบ, Mana Curve, Quiz เฉพาะเทิร์น 1/3/5, **1v1 Shared-Boss Clash Race ไม่ให้การ์ดตีกันเอง**, ไม่มี Summoning Sickness, Taunt, Transform 2 เทิร์น, `{type: 'TICK'}` เดินเวลาหมดอายุ, `{type: 'PAUSE_FOR_WORSHIP'}` เข้า `PAUSED_WORSHIP`, และจำลอง Sunday Raid 15 คนชนะได้ใน 6–8 รอบ)
  - [ ] Step 3–4: Implement Reducer `step(state, action | TICK, nowMs, seed)` และ `computeRaidRoundOutcome()` แล้วรันเทสให้ผ่าน

### Task 6: Domain Engine — เกาะ 37-Hex Shared Church Island Lite
- **ไฟล์หลัก:** `src/domain/island/engine.ts`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทส `tests/domain/island.test.ts` (ขอบเขต 37-Hex + กันช่องกลาง `(0,0)`, โควตา `2 ไทล์/คน/สัปดาห์`, 5 สูตร Merge ด้วย BFS + คืนช่องเพื่อนที่ยุบเป็นทุ่งว่าง, Unity Halo +50% เมื่อ ≥ 2 คนช่วยกัน, Silhouette Hints)
  - [ ] Step 3–4: Implement และรันเทสให้ผ่าน

### Task 7: Server Foundation — Auth แบบ Hardened, `globalThis` SSE, Telemetry และ Lazy Bible-Pack API
- **ไฟล์หลัก:** `src/server/auth/{pin.ts,session.ts,csrf.ts,guards.ts}`, `src/server/realtime/{broadcaster.ts,sse.ts}`, `src/server/services/telemetry.ts`, `src/app/api/{auth/*,me/*,content/bible-pack/[versionCode]/route.ts}`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทสต่อ Postgres จริง `tests/server/auth-and-packs.test.ts` (ตรวจ PDPA consent เด็ก `< 20` ปี, `UNIQUE(church_id, display_name)`, ล็อก PIN 15 นาทีเมื่อผิด 5 ครั้ง, CSRF Origin, Allowlist `400` + `ETag` ของ `/api/content/bible-pack/[versionCode]`, และ `globalThis` SSE Snapshot)
  - [ ] Step 3–4: Implement และรันเทสให้ผ่าน

### Task 8: Backend การเล่น — Optimistic Lock Battle, Turn Clock, `WORSHIP_LOCK` Pause และ Daily Cipher
- **ไฟล์หลัก:** `src/server/services/{battle,cipher}.ts`, `src/app/api/{battles/*,cipher/today/route.ts,me/deck/route.ts,me/cards/[id]/awaken/route.ts}`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทสต่อ Postgres จริง `tests/server/battle-and-cipher.test.ts` (ยิง P1/P2 พร้อมกันตรวจ `version` optimistic lock, Lazy `TICK` เลื่อนเทิร์นเมื่อหมดเวลา, Hard Pause เมื่อเข้า `WORSHIP_LOCK` + กด Abandon คืน 1 Oil, `user_seen_questions` กันข้อซ้ำ, Cipher วันละครั้ง, Deck 8 ใบ & Awakening Shards)
  - [ ] Step 3–4: Implement และรันเทสให้ผ่าน

### Task 9: Backend ชุมชน — Transactional Island, Presence, Raid Ticker, Elders และ Leader Panel
- **ไฟล์หลัก:** `src/server/services/{island,sanctuary,raid,elder,leader}.ts`, `src/app/api/{island/*,sanctuary/*,elder/*,elders/*,raids/*,leader/*}`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียนเทสต่อ Postgres จริง `tests/server/community-and-raid.test.ts` (ยิง `Promise.all` วางไทล์ชนกันตรวจ `FOR UPDATE` ไม่ให้ Merge ซ้ำ, เช็คอิน QR + POST-only GPS ไม่เก็บพิกัด, `rehydrateActiveRaidsOnBoot()` กู้ Raid หลัง Restart + คนมาสาย `+150 HP` + Unity Miracle, Elder QR cap 3/สัปดาห์, Leader CSV/JSON Import กันตัวบทเต็ม)
  - [ ] Step 3–4: Implement และรันเทสให้ผ่าน

### Task 10: Mobile-First PWA UI — Onboarding, Tutorial, Bible Dropdown, เกาะ 37-Hex และ Cipher
- **ไฟล์หลัก:** `src/app/{manifest.ts,layout.tsx,page.tsx,(auth)/*,cipher,deck,checkin}`, `src/components/{shared,island,svg}/*`
- **งานย่อย (TDD):**
  - [ ] Step 1–2: เขียน `jsdom` + `@testing-library/react` เทส `tests/ui/bible-version-dropdown.test.tsx` (สลับ TH/EN, Lazy Fetch `/api/content/bible-pack/[versionCode]`, Cache, Persist และ Fallback เมื่อเน็ตล่ม)
  - [ ] Step 3–4: สร้างหน้า Onboarding + PDPA + Tutorial 3 ขั้น, `BibleVersionDropdown`, แผนที่เกาะ SVG + มาสคอต + Silhouette Hints, หน้า Cipher, จัดเด็ค, และเช็คอิน QR แล้วรันเทส + `tsc`

### Task 11: UI สนามประลอง (PvE & 1v1 Shared-Boss), Sunday Raid และ Projector Mode 16:9
- **ไฟล์หลัก:** `src/app/{arena,battle/[id],raid/[id],projector/[raidId]}/page.tsx`, `src/components/battle/*`
- **งานย่อย:**
  - [ ] Step 1–4: สร้าง Arena Lobby, `BattleArena` + `QuizClashPanel` (เทิร์น 1/3/5 + 5 Lifelines + Transform + Study Refs), `/raid/[id]` (รวมโหมด Interceding Spirit), และ `/projector/[raidId]` 16:9 พร้อม SSE auto-reconnect แล้วรัน `tsc` + `npm run build`

### Task 12: หน้า Elder (พิมพ์ QR + Magic Link), Leader Panel, Playwright E2E และ VPS Deploy
- **ไฟล์หลัก:** `src/app/{elder/[token],leader}/page.tsx`, `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `scripts/backup-db.sh`, `docs/DEPLOYMENT.md`, `tests/e2e/pilot-flows.spec.ts`
- **งานย่อย:**
  - [ ] Step 1: สร้าง `/elder/[token]` 1 หน้าอักษรใหญ่ และ `/leader` (ปุ่มพิมพ์การ์ด QR ผู้ใหญ่, Schedule + Override, เช็คอินพระคัมภีร์, Import คำถาม, เปิด Raid, รีเซ็ต PIN, สรุป Telemetry)
  - [ ] Step 2: เขียนและรัน Playwright E2E (ใช้ Fake Clock ทดสอบข้ามเข้า `09:45 WORSHIP_LOCK` กลางแมตช์, สลับ `TH1971` → `ESV`, PvE Quiz เทิร์น 1/3/5, Raid + Projector, Elder QR)
  - [ ] Step 3–4: ตั้งค่า Docker + Caddy (`flush_interval -1`) + Cron `pg_dump` + คู่มือ Playtest ภายใน 1 สัปดาห์ แล้วรันเทสครบชุด `npx vitest run && npx tsc --noEmit && npm run build && npx playwright test`
