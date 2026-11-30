# Bible Adventure — เอกสารออกแบบระบบ (Design Spec) เวอร์ชัน "Sanctuary Core" Web MVP

- **สถานะ:** อนุมัติแล้ว — Pilot Slice v1 (2026-11-27, ปรับปรุงหลัง Peer Review โดย Opus)
- **วันที่:** 2026-11-26 (อัปเดต: 2026-11-27)
- **กลุ่มเป้าหมายนำร่อง (Pilot):** อนุชนในคริสตจักร 10–20 คน (อายุ 12–35 ปี, ส่วนใหญ่ 12–20 ปี) + ผู้ใหญ่/ผู้อาวุโสในคริสตจักร + พี่เลี้ยงอนุชน
- **เป้าหมายเวลา:** **8–10 สัปดาห์** สำหรับ **Pilot Slice v1** (ทำคนเดียวในฐานะ Web Dev + Graphic + IT คริสตจักร, ใช้ Spec-Driven + Agentic Engineering ผ่าน Antigravity & Claude Code CLI; รวมรอบให้ศิษยาภิบาลตรวจคำถามคู่ขนาน และรอบ Playtest ภายใน 1 สัปดาห์)
- **Workspace:** `Bible-Adventure`
- **เป้าหมายหลัก:** พิสูจน์ Concept ในช่วงทดลองใช้ที่โบสถ์ 4–8 สัปดาห์ว่า เกมสามารถจุดประกายให้อนุชน Gen Z อยากกลับไปอ่าน **พระคัมภีร์เล่มกระดาษ**, กระตือรือร้นในการ **มาโบสถ์และกลุ่มอนุชนวันอาทิตย์**, และสร้าง **ความสัมพันธ์จริงระหว่างเพื่อนและผู้ใหญ่ในคริสตจักร**—โดยไม่ทำให้ติดเกมหรือติดนิสัยการพนัน—ก่อนตัดสินใจลงทุนพัฒนาเป็น Mobile/Desktop Application เต็มรูปแบบ

---

## 1. เจตนา, เป้าหมาย, ขอบเขตเฟส และข้อห้ามเด็ดขาด (Anti-Goals)

### 1.1 ที่มาและเหตุผล
อนุชน Gen Z ในคริสตจักรจำนวนมากผูกพันกับเกมมือถือ แต่ไม่ค่อยเปิดพระคัมภีร์เล่มจริงหรือตื่นเต้นกับการมาคริสตจักร แอปถาม-ตอบพระคัมภีร์ทั่วไปมักให้ความรู้สึกเหมือนการบ้าน ส่วนเกม RPG/Gacha ทั่วไปพังในมุมฝ่ายวิญญาณเพราะดึงเวลาด้วย FOMO, โดปามีนแบบการพนัน และการฟาร์มไม่รู้จบ

**สมมติฐานแกนกลาง (Core Thesis):** Web RPG บนมือถือจะทำหน้าที่เป็น **"สะพานเชื่อมและตัวจุดบทสนทนา"** (ไม่ใช่สิ่งทดแทนพระเจ้าหรือพระคัมภีร์) ได้จริงเมื่อกลไกเกมบังคับให้ผู้เล่นต้อง:
1. เปิด **พระคัมภีร์เล่มกระดาษจริง** (ไม่มีตัวบทพระคัมภีร์เต็มในแอป)
2. มาปรากฏตัว **ที่โบสถ์จริง** (Rotating Church QR Check-in + GPS Arrival Pulse, Sunday Live Boss Raid, การวางและ Merge ไทล์เกาะร่วมกัน)
3. พูดคุย **ต่อหน้ากับเพื่อนและผู้ใหญ่ในคริสตจักร** (Elder's Blessing QR)
4. **วางมือถือลง** (จำกัดโควตาเล่นรายวัน + ล็อกหน้าจออัตโนมัติช่วงนมัสการและฟังเทศน์)

### 1.2 หลักป้องกันฝ่ายวิญญาณ (Spiritual Guardrail)
> **การตอบ Quiz เก่ง ≠ ความสนิทสนมกับพระเจ้า** การตอบคำถามพระคัมภีร์เร็วพิสูจน์เพียงความจำ ไม่ใช่ความสัมพันธ์กับพระเจ้า เกมจึงไม่มีคะแนนหรืออันดับวัด "ความเชื่อ" แต่ใช้ Quiz Clash เพื่อจุดความอยากรู้ ชี้บอกเฉพาะ `ชื่อพระธรรม บท:ข้อ` ให้ไปเปิดเล่มจริงเมื่อตอบผิด และส่งต่อการดูแลฝ่ายวิญญาณไปยังกลุ่มอนุชนและพี่เลี้ยงตัวจริง **บุคคลในพระคัมภีร์จะไม่สู้หรือโจมตีกันเองเด็ดขาด**—การต่อสู้ทั้งหมดมุ่งเป้าไปที่บททดสอบ/อุปสรรคเชิงสัญลักษณ์ของชีวิตเท่านั้น

### 1.3 ขอบเขตแบบแบ่งเฟส (Pilot Slice v1 → Phase 1.5 → Phase 2+)

- **Pilot Slice v1 (ทำในรอบแรก — 8–10 สัปดาห์):**
  - **การต่อสู้ (Battles):** ด่าน PvE อุปสรรคเชิงสัญลักษณ์, **Live 1v1 Shared-Boss Clash Race** (ผู้เล่น 2 คนแข่งกันทำดาเมจใส่บอสเชิงสัญลักษณ์ตัวเดียวกันผ่าน Quiz Clash และคอมโบการ์ดพระคัมภีร์—ไม่มีการเอาตัวละครพระคัมภีร์มาตีกันเอง), และ **Sunday Live Boss Raid + โหมดจอโปรเจกเตอร์ 16:9**
  - **ลูปพระคัมภีร์เล่มจริง:** Daily Paper Bible Cipher (วันละ 1 ข้อ), Sunday Physical Bible Check-in (บัฟ `Sword Carrier`), และ **Dropdown เลือกเวอร์ชันพระคัมภีร์แบบ Lazy-Load** (`TH1971` ค่าเริ่มต้นไทย, `ESV` ค่าเริ่มต้นอังกฤษ, พร้อม `THSV11`, `NIV` — เก็บเฉพาะ **ชื่อพระธรรมและรูปแบบอ้างอิง** เท่านั้น)
  - **Shared Church Island Lite:** เกาะ 37-Hex ร่วมกันทั้งกลุ่ม, ไทล์พื้นฐาน 6 แบบ (วางได้ `2 ช่อง/คน/สัปดาห์`), **สูตร Merge หลัก 5 สูตร** (ช่องเพื่อนที่ถูกยุบจะคืนเป็นทุ่งว่าง), Silhouette Hints ใบ้สูตร, Unity Halo เมื่อวางร่วมกับเพื่อน, และมาสคอตช่างก่อสร้าง
  - **การเช็คอินโบสถ์และผู้ใหญ่:** Sanctuary Window 3 สถานะ (`AT_HOME | SANCTUARY_OPEN | WORSHIP_LOCK` พร้อม Hard Pause) + Manual Override, Rotating Church QR Check-in + GPS Arrival Pulse (ส่งผ่าน POST body เท่านั้น), **Elder Blessing QR (การ์ด QR พิมพ์แจกโดยพี่เลี้ยงเป็นหลัก + `/elder/[token]` Magic Link 1 หน้าเป็นทางเลือก)**, หน้าควบคุม Leader Control Panel & Telemetry
- **Phase 1.5 (ยกไปทำทันทีหลังเห็นสัญญาณ Pilot สัปดาห์ที่ 2):**
  - วัฏจักรน้ำและภัยแล้ง (Timberborn Weekly Drought), ระบบ Season เกาะละ 4 สัปดาห์ + Hall of Fame, Meta-Merge 3 ช่อง (*Shining City on a Hill*), มินิเกมจับมาสคอต Pokémon GO Sanctuary Catch, Async Ghost AI Policy, แพ็ก `TNCV` & `KJV`
- **Phase 2+ (หลังพิสูจน์ Concept ผ่านแล้ว):**
  - กระดาน Monopoly Journey Board, ระบบแลกการ์ดซ้ำ, Guild War ระหว่างคริสตจักร, Hero รับเชิญจากศิลปินคริสเตียน/อาจารย์ตัวจริง (หลังขออนุญาตเจ้าตัว), และการพอร์ตเป็น Native Mobile/Desktop Application

### 1.4 ข้อห้ามเด็ดขาด (Anti-Goals — ถือว่าล้มเหลวแม้โค้ดทำงานได้)
- **ห้ามมี Gacha ใช้เงินจริงหรือแบบการพนัน:** ไม่มีระบบเติมเงิน ไม่มีสล็อตสุ่มหรือกลไกหลอกให้ลุ้นแบบพนัน
- **ห้ามมีระบบฟาร์มไม่รู้จบ:** ไม่มีดันเจี้ยนออโต้ฟาร์มหรือสุ่มออปชั่น Rune แบบ Summoners War
- **ห้ามลงโทษเมื่อขาดเล่น:** การไม่เข้าเล่นหลายวันต้องไม่รีเซ็ตความก้าวหน้าหรือทำลาย Streak ให้รู้สึกผิด
- **ห้ามเก็บตัวบทพระคัมภีร์เต็มหรือลอกคำแปลที่มีลิขสิทธิ์:** การแสดงข้อพระคัมภีร์เต็มในแอปทำลายเป้าหมายการเปิดเล่มจริง และเสี่ยงละเมิดลิขสิทธิ์ (`ESV`, `THSV11`, `NIV`)
- **ห้ามดึงสมาธิระหว่างนมัสการ/เทศนา:** เมื่อเข้าสู่ `WORSHIP_LOCK` เกมต้อง Hard Pause แมตช์ที่ค้างอยู่ทันที
- **ห้ามใช้ภาพปีศาจน่ากลัว หรือให้บุคคลในพระคัมภีร์ตีกันเองใน PvP:** บุคคลในพระคัมภีร์เป็นการ์ดกลยุทธ์ที่หนุนใจ Youth Hero สู้กับอุปสรรคเชิงสัญลักษณ์เท่านั้น

---

## 2. เกณฑ์ตัดสิน Go/No-Go และระบบวัดผล Pilot `[Proposed Call — รอผู้ใช้ยืนยัน]`

เพื่อตัดสินใจอย่างมีข้อมูลหลังทดลองจริง **4–8 สัปดาห์ (อนุชน 10–20 คน)** ระบบจะเก็บเหตุการณ์ฝั่งเซิร์ฟเวอร์ (`telemetry_events`) โดยไม่ใช้ Tracker โฆษณาภายนอก *(หมายเหตุ: Daily Cipher ออนไลน์ไม่สามารถพิสูจน์เชิงเทคนิคได้ 100% ว่าเด็กเปิดเล่มกระดาษหรือค้น Google ดังนั้นผลด้านพระคัมภีร์เล่มจริงจะวัดหลักจาก Sunday Physical Bible Check-in, การสังเกตของพี่เลี้ยง และแบบสอบถามนิรนามท้าย Pilot)*

| มิติการวัดผล | ตัวชี้วัด (Pilot 4–8 สัปดาห์) | เกณฑ์ผ่าน (Go Threshold) | สัญญาณต้องแก้ไข / No-Go |
|---|---|---|---|
| **1. การกลับมาเล่นอย่างสมดุล (Anti-Addiction)** | สัดส่วนผู้เล่น ≥ 3 วัน/สัปดาห์ & เวลาเล่นต่อวัน | ≥ 60% เล่น ≥ 3 วัน/สัปดาห์; ≥ 80% เล่น ≤ 15 นาที/วัน | < 30% retention ในสัปดาห์ 4 หรือเด็กรู้สึกโดนบังคับฟาร์ม |
| **2. การใช้พระคัมภีร์เล่มจริง** | Sunday Physical Bible Check-in & Daily Cipher | ≥ 40% พกเล่มมาโบสถ์วันอาทิตย์ในสัปดาห์ 4; ≥ 50% ทำ Cipher ≥ 3 วัน/สัปดาห์ | เด็กเดา Cipher มั่วโดยไม่เปิดเล่มจริง |
| **3. แรงดึงมาโบสถ์และเชื่อมข้ามวัย** | การเข้าร่วม Sunday Boss Raid & สแกน Elder QR | ≥ 70% ของคนที่มาโบสถ์ร่วม Raid; เฉลี่ย ≥ 1.5 Elder scans/คน/อาทิตย์ | ผู้ใหญ่ไม่ใช้ระบบ หรือเด็กสแกนเงียบๆ โดยไม่ทักทาย |
| **4. ความสนุกและผลฝ่ายวิญญาณ** | แบบสอบถามนิรนามท้าย Pilot (คะแนน 1–5) | ≥ 4.0/5 "เกมสนุก" และ ≥ 3.8/5 "ช่วยให้เปิดพระคัมภีร์/เชื่อมกับโบสถ์" | สนุกอย่างเดียวแต่คะแนนฝ่ายวิญญาณต่ำ = กับดักเกมล้วน |

### Telemetry Events ที่เก็บฝั่ง Server
`session_start`, `lamp_oil_spent`, `sabbath_cap_reached`, `battle_started`, `battle_paused_worship`, `battle_completed`, `quiz_answered`, `cipher_completed`, `physical_bible_verified`, `island_tile_placed`, `island_merge_triggered`, `sanctuary_checkin_completed`, `elder_blessing_scanned`, `raid_joined`, `raid_completed`.

---

## 3. แนวทางที่พิจารณา และ Architecture Decision Records (ADRs สำหรับพอร์ตไป Mobile/PC)

### 3.1 เปรียบเทียบแนวทาง
| แนวทาง | ขอบเขตใน Web MVP | ข้อแลกเปลี่ยน (Tradeoffs) | ผลสรุป |
|---|---|---|---|
| **1. Sanctuary Core — Pilot Slice v1** | PvE + 1v1 Shared-Boss Clash + Sunday Raid/Projector + เกาะ 37-Hex (5 สูตร Merge) + QR Check-in + Elder QR (พิมพ์แจก+Magic Link) + Scheduled `WORSHIP_LOCK` + Lazy `TH1971`/`ESV` Packs | เสร็จสมบูรณ์และนิ่งใน **8–10 สัปดาห์**; ครอบคลุมทั้งสายแข่งและสายสร้าง; Phase 1.5 ต่อยอด Drought/Seasons/Catch ได้ทันที | **เลือกใช้งาน** |
| **2. Full Approach 1 รวดเดียว** | รวม Pilot Slice + Drought + Seasons/HoF + Ghost AI + Catch + Phrasing Packs 6 ชุด | ใช้เวลาจริง 5–6 เดือนสำหรับทำคนเดียว; เสี่ยงบั๊กสะสมและรอรีวิวเนื้อหานาน | แยกเป็น Phase 1.5 |
| **3. Arena & Raid อย่างเดียว** | Card Quiz Clash + Raid (ไม่มีเกาะร่วมกัน) | ขาดพื้นที่ร่วมมือสำหรับเด็กที่ไม่ชอบแนวแข่งขัน | ไม่เลือก |

### 3.2 Architecture Decision Records (ADRs)

#### `ADR-01`: Pure Deterministic Reducer ตัวเดียว (`src/domain/battle/engine.ts`)
- **บริบท:** หลัง MVP มีแผนพอร์ตไปเป็นแอป Mobile หรือ PC จริงจัง (เช่น Unity/C#, Godot/GDScript, Flutter/Dart, React Native) หากตรรกะเกมกระจายอยู่ใน Service หรือ UI จะย้ายยากมาก
- **การตัดสินใจ:** ตรรกะเกมทั้งหมด (`src/domain/*`) เขียนด้วย Pure TypeScript ห้าม import `next`, `react`, `drizzle-orm` หรือ Browser API โดยการเดินเกม Battle & Raid ใช้ **Reducer กลางตัวเดียว**:
  `step(state, action | { type: 'TICK' }, nowMs, seed) -> { nextState, domainEvents }`
- **ผลลัพธ์และแนวทางพอร์ต:** Vitest ทดสอบกฎเกม 100% ได้อย่างอิสระ และใช้ Test Vector เดียวกันไปตรวจความถูกต้องเมื่อแปลงโค้ดเป็น C#/Dart/GDScript หรือต่อ Client ใหม่เข้ากับ API กลางเดิม

#### `ADR-02`: Content แบบ Data-Driven (JSON + Zod)
- **บริบท:** Hero, การ์ด 12+ ใบ, บอส, สูตร Merge, มาสคอต และคำถามจะทยอยเพิ่มทุก 1–2 เดือน
- **การตัดสินใจ:** แยกข้อมูลคงที่ทั้งหมดเป็น JSON ที่มี Zod schema ตรวจสอบ (`src/content/*`) และใช้ Effect Descriptor เชิงประกาศแทนการเขียนโค้ดตายตัวรายการ์ด

#### `ADR-03`: Server Turn Clock, Deadlines และ Optimistic Concurrency Lock
- **บริบท:** โบนัสความเร็ว Quiz, ตัวนับถอยหลัง 15s/10s, Lamp Oil และกรณี P1/P2 กดส่ง action พร้อมกัน ห้ามพึ่งเวลาเครื่อง Client หรือปล่อยให้เกิดการเขียนทับข้อมูล (last-write-wins)
- **การตัดสินใจ:**
  1. **Lazy Turn Clock + Single Raid Ticker:** ทุก API read/write ของการสู้จะรัน `step(state, { type: 'TICK' }, serverNowMs, seed)` ก่อนเสมอเพื่อเลื่อนเทิร์นที่หมดเวลาแม้อีกฝ่ายเน็ตหลุด ส่วน Sunday Raid มี Ticker กลาง 1 ตัวที่ **กู้ Raid สถานะ `ACTIVE` จาก PostgreSQL ขึ้นมาทำงานต่อได้อัตโนมัติเมื่อ Server Restart**
  2. **Optimistic Concurrency Control:** ตาราง `battle_matches` มีคอลัมน์ `version` (integer); การบันทึกใช้ `UPDATE ... WHERE id = $1 AND version = $2` พร้อม retry เมื่อชนกัน
- **ผลลัพธ์:** ไม่มีแมตช์ค้างเมื่อ Wi-Fi โบสถ์สะดุด ไม่มี action หาย และ Server ดับเปิดใหม่กลาง Raid ไม่พัง

#### `ADR-04`: Tech Stack และ Deployment
- **การตัดสินใจ:** **Next.js 15 (App Router) + TypeScript (strict) + Tailwind CSS (PWA)** + **PostgreSQL + Drizzle ORM + Zod** + **Vitest (`node` + `jsdom` + real Postgres) + Playwright**, งานภาพใช้ **2D Clean SVG + CSS/Framer Motion**, Deploy บน VPS เดียวผ่าน Docker Compose (App + Postgres + Caddy TLS) พร้อม Cron `pg_dump` สำรองข้อมูลอัตโนมัติ

#### `ADR-05`: Real-Time Transport (Next.js 15 SSE + Caddy Config)
- **การตัดสินใจ:** ใช้ **Server-Sent Events (`GET /api/.../events`)** + **REST POST** ผ่านอินเทอร์เฟซ `RealtimeBroadcaster` โดยบังคับกฎ 4 ข้อเพื่อกันบั๊ก Next.js 15:
  1. เก็บ Singleton Bus ไว้บน `globalThis` (กัน Dev HMR สร้าง Bus ซ้ำจน event หาย)
  2. ทุก SSE route ต้อง export `export const dynamic = 'force-dynamic'` และ `export const runtime = 'nodejs'`
  3. ตั้ง Caddy `flush_interval -1` บนเส้นทาง SSE เพื่อไม่ให้ Proxy กัก buffer
  4. เมื่อเปิดเชื่อมต่อหรือ Reconnect ให้ส่ง `snapshot` สถานะล่าสุดจาก PostgreSQL ทันที

#### `ADR-06`: Anti-Addiction & เศรษฐศาสตร์เกมปลอดการพนัน
- **การตัดสินใจ:** ล็อกโควตา **Lamp Oil วันละ 3 หน่วย** (รีเซ็ต `00:00 Asia/Bangkok` ไม่ทบข้ามวัน ห้ามซื้อเพิ่ม), หมดแล้วเข้า **Sabbath Rest Mode** (ยังชวนเพื่อนเล่น Friendly Sparring 0 Oil ที่โบสถ์หรือเข้า Sunday Raid ได้), ใช้ **Awakening Shards** อัปเกรดการ์ดอย่างเป็นธรรมแทนตู้สุ่ม, และใช้ **Grace Welcome-Back** แทนการหัก Streak

#### `ADR-07`: QR Check-in เชิงยืนยัน, `weekKeyBkk()` กลาง และ Sanctuary Window 3 สถานะ
- **การตัดสินใจ:**
  1. **Canonical Week Key:** นิยามฟังก์ชันกลาง `weekKeyBkk(nowUtc: Date): string` คืนค่า **ISO Week เริ่มวันจันทร์ (`YYYY-Www`) ตามเวลา `Asia/Bangkok`** ใช้ร่วมกันทั้งระบบ (โควตาไทล์, Elder scan, Anti-repeat คำถาม, Weekly Focus)
  2. **3-State Sanctuary Window:** แยก `AT_HOME` | `SANCTUARY_OPEN` | `WORSHIP_LOCK` (เวลาทับซ้อนให้ `WORSHIP_LOCK` ชนะ; Manual Override ที่ยังไม่หมดอายุชนะ Schedule)
  3. **Authoritative QR + POST-Only GPS Arrival Pulse:** ใช้ **Rotating Church QR / PIN 6 หลัก (`HMAC-TOTP` เปลี่ยนทุก 5 นาที)** เป็นหลักฐานเช็คอินในอาคารที่กันโกงได้จริง ส่วน GPS (`<= 200m` Haversine) ใช้เป็นตัวช่วยแจ้งเตือนว่าถึงโบสถ์แล้วโดยส่งผ่าน **POST JSON body เท่านั้น** (ห้ามส่งใน URL query string และไม่บันทึกหรือ log พิกัดลง DB)

#### `ADR-08`: ระบบ Login ไร้แรงเสียดทาน & ความปลอดภัยผู้เยาว์ (PDPA Hardened)
- **การตัดสินใจ:**
  - **อนุชน (`YOUTH`):** สมัครด้วย `Church Invite Code + Display Name (UNIQUE(church_id, display_name)) + PIN 6 หลัก` (เข้ารหัสด้วย `crypto.scrypt` + salt รายคน), จำกัดความถี่ PIN (**ผิด 5 ครั้ง → ล็อก 15 นาที** มีปุ่มให้ Leader รีเซ็ต), และมี **หน้าขอความยินยอมผู้ปกครอง (PDPA)** สำหรับอายุ `< 20` ปี (`parental_consent_accepted_at`)
  - **Cookies & CSRF:** HttpOnly HMAC-signed cookie (`SameSite=Lax`, `Secure` ใน prod) + ตรวจ `Origin`/`Host` header ทุก endpoint ที่แก้ข้อมูล
  - **ผู้ใหญ่ (`ELDER`):** รูปแบบหลักคือ **การ์ด QR พิมพ์แจกโดย Leader** (ผู้สูงอายุไม่ต้องเปิดจอมือถือค้างไว้) เสริมด้วย `/elder/[personalToken]` Magic Link 1 หน้าแบบไม่ต้อง Login สำหรับท่านที่อยากพิมพ์คำหนุนใจหรือเสนอคำถาม
  - **พี่เลี้ยง/IT (`LEADER`):** สร้างบัญชีแอดมินเริ่มต้นผ่าน CLI (`scripts/bootstrap-leader.ts`)

#### `ADR-09`: กรอบศาสนศาสตร์และความปลอดภัยโซเชียลของผู้เยาว์
- **การตัดสินใจ:** บุคคลในพระคัมภีร์เป็นการ์ดกลยุทธ์หนุน Youth Hero; ศัตรูคืออุปสรรคเชิงสัญลักษณ์; มาสคอตเป็นสัตว์น่ารัก; **ไม่มีแชทข้อความอิสระ, ไม่มี DM, ไม่มีโปรไฟล์สาธารณะ**—ใช้ได้เฉพาะ Emote สำเร็จรูปและข้อความหนุนใจจากผู้ใหญ่ที่ผ่านการตรวจ

#### `ADR-10`: ตารางสังเคราะห์กลไกจาก 6 เกมต้นแบบ
| เกมต้นแบบ | นำมาใช้ใน Pilot Slice v1 | เลื่อน (Phase 1.5/2) หรือ ตัดทิ้ง |
|---|---|---|
| **Hearthstone** | Hero + Hero Power (2 Mana), Mana Curve, Keywords (`Battlecry`, `Taunt`, `Shield`, `Heal`, `Inspire`, `Discover`) | ตัดทิ้ง: เด็ค 30 ใบ, แมตช์ยาว 15 นาที |
| **Marvel Snap** | **แมตช์สั้น 6 เทิร์น (~2.5 นาที)**, เด็ค 8 ใบ, ลงการ์ดพร้อมกัน | ตัดทิ้ง: การเดิมพันแต้ม Snap |
| **Quiz RPG: Mystic Wiz** | ตอบถูกชาร์จ Spirit/Combo, Speed Tiebreaker | แก้จุดอ่อนจำข้อสอบด้วย **Quiz เทิร์น 1/3/5 + `user_seen_questions`** |
| **Summoners War** | **Awakening / Transform** & ปรัชญา **2A** (การ์ดเริ่มต้นเก่งทันการ์ดหายาก) | ตัดทิ้ง: ฟาร์ม Rune RNG & Auto-repeat |
| **TerraScape** | **เกาะ 37-Hex + 5 สูตร Merge หลัก**, คืนช่องเพื่อนเป็นทุ่งว่าง, Silhouette Hints | Phase 1.5: Meta-Merge; ตัดทิ้ง: หักคะแนนติดลบ |
| **Timberborn** | **Wellbeing Score + Sabbath Rest + มาสคอตบีเวอร์ช่างเขื่อน** | Phase 1.5: วัฏจักรภัยแล้ง Drought |
| **Pokémon GO!** | **เช็คอินสถานที่โบสถ์ + Co-op Boss Raid** | Phase 1.5: มินิเกม Sanctuary Catch; ตัดทิ้ง: `GPS_ONLY` |
| **Finch / Sky** | Grace Return (ไม่ลงโทษวันขาด) + Elder Blessing | — |
| **Monopoly GO!** | — | Phase 2: กระดานเดินทาง, แลกการ์ด; ตัดทิ้ง: เต๋า x100 & พังบ้านเพื่อน |

#### `ADR-11`: ระบบสองภาษา TH/EN & Bible Version Packs แบบ Lazy-Load (ปลอดปัญหาลิขสิทธิ์)
- **การตัดสินใจ:**
  - ข้อความ UI, Catalog และคำถามใช้ `LocalizedText = { th: string; en: string }` (ค่าเริ่มต้น `th`)
  - **Bible Version Dropdown (`TH1971` ค่าเริ่มต้นไทย, `ESV` ค่าเริ่มต้นอังกฤษ, พร้อม `THSV11`, `NIV`):** แพ็กข้อมูล (`src/content/bible-packs/[code].json`) เก็บ **เฉพาะชื่อพระธรรม, ตัวย่อ, และรูปแบบเลขอ้างอิง** เท่านั้น (ไม่เก็บคำแปลตัวบทที่มีลิขสิทธิ์ และไม่ต้องแปลคำถามซ้ำ 6 ชุด) โหลดแบบ On-Demand ผ่าน `GET /api/content/bible-pack/[versionCode]` (cache ด้วย `ETag`) และบันทึกลง `users.preferred_bible_version`

---

## 4. กฎและกลไกเกม (ฉบับพกพาไปเขียนแอปจริงได้)

### 4.1 Hero / Titan และการ์ดบุคคลในพระคัมภีร์ 12 ใบ

#### Youth Hero Archetypes 4 สาย (20 Max HP, Hero Power 2 Mana, Transform ที่ 100 Spirit นาน 2 เทิร์น)
| สาย Hero | บทบาท | Hero Power (2 Mana) | Transform: ร่างปลุกพลัง (100 Spirit, 2 เทิร์น) |
|---|---|---|---|
| **Worshipper** *(ผู้สรรเสริญ)* | Tempo / Buff | **Song of Courage:** การ์ดฝ่ายเรา +1/+1 เทิร์นนี้ | **Radiant Praise:** การ์ดฝ่ายเรา +2 ATK และได้ `Shield` เมื่อลง; Hero Power 0 Mana |
| **Intercessor** *(ผู้อธิษฐานเผื่อ)* | Control / Heal | **Prayer Shield:** ฟื้น 2 HP ให้ Hero หรือการ์ดฝ่ายเรา | **Watchtower Grace:** ฟื้น 4 HP ทันที; Hero โดนดาเมจลดลง 1 ตลอด 2 เทิร์น |
| **Messenger** *(ผู้ประกาศพระคำ)* | Combo / Quiz | **Sharp Recall:** จั่ว 1 ใบ และรับ `REVEAL_SCRIPTURE_HINT` ใน Quiz ถัดไป | **Voice of Truth:** Combo คูณ Spirit x1.5; ลงการ์ดแล้วยิงบอสฟรี 1 ดาเมจ |
| **Servant-Builder** *(ผู้รับใช้ก่อสร้าง)* | Board / Defense | **Reinforce:** เรียกโทเคน `1/2 บีเวอร์ผู้ช่วย` ลงสนาม | **Master Builder:** การ์ดทุกใบได้ออร่า +1/+1; ฟื้น Hero 2 HP ท้ายเทิร์น |

#### การ์ดบุคคลในพระคัมภีร์ 12 ใบ (แจกทันทีวันแรก 8 ใบ + ปลดล็อกเพิ่ม 4 ใบ)
`[Builder/Designer Call]` ผู้เล่นใหม่ได้รับ **8 ใบเริ่มต้นทันที** (*David, Esther, Daniel, Peter, Nehemiah, Ruth, Hannah, Mary*) เพื่อจัดเด็ค 8 ใบเล่นได้ตั้งแต่วันธรรมดา ส่วนอีก **4 ใบระดับวีรบุรุษ** (*Paul, Moses, Joshua, Elijah*) ปลดล็อกจาก Daily Cipher, ด่าน PvE, เช็คอินวันอาทิตย์ หรือ Awakening Shards

| # | ชื่อการ์ด | Cost | ATK/HP | Keyword | ความสามารถ (Combat + ตัวช่วย Quiz) | ร่าง Awakened (2A) | อ้างอิง |
|---|---|---|---|---|---|---|---|
| 1 | **David (ดาวิด)** | 2 | 2/2 | `Battlecry` | ยิง 2 ดาเมจหากบอส/เป้ามี ATK ≥ 4 | `3/2`, ยิงเพิ่มเป็น 3 ดาเมจ | 1 Sam 17:45–50 |
| 2 | **Esther (เอสเธอร์)** | 3 | 1/4 | `Shield` | มอบ `Shield` ให้การ์ดเพื่อน 1 ใบ | `2/5`, มอบ `Shield` ทั้งบอร์ด + `SECOND_CHANCE` | Est 4:14–16 |
| 3 | **Daniel (ดาเนียล)** | 3 | 2/3 | `Inspire` | Combo ≥ 2 → +2/+2; `Battlecry`: `ELIMINATE_TWO` | `3/4`, Combo ≥ 1 → +2/+2 + `ELIMINATE_TWO` | Dan 6:10–22 |
| 4 | **Peter (เปโตร)** | 2 | 2/3 | `Taunt` | บอสต้องโจมตีเปโตรก่อน | `3/4`, ได้ `Shield` เมื่อ Hero Transform | Matt 16:18 |
| 5 | **Paul (เปาโล)** *(ปลดล็อก)* | 4 | 3/4 | `Inspire` | ท้ายเทิร์นได้ +15 Spirit | `4/5`, +20 Spirit, จั่ว 1 + `DOUBLE_SPIRIT_NEXT` | Phil 4:13 |
| 6 | **Nehemiah (เนหะมีย์)** | 3 | 1/5 | `Taunt` | `Battlecry`: ฟื้น Hero 3 HP | `2/6`, ฟื้น 4 HP + เพื่อนได้ +1 HP | Neh 4:14–18 |
| 7 | **Moses (โมเสส)** *(ปลดล็อก)* | 5 | 3/5 | `Battlecry` | ตีบอส 2 ดาเมจ + กำแพงอุปสรรค 2 ดาเมจ | `4/6`, 3 ดาเมจ + ฟื้น Hero 2 HP | Exod 14:21 |
| 8 | **Ruth (นางรูธ)** | 1 | 1/2 | `Heal` | `Battlecry`: ฮีลเพื่อน 2 HP | `2/3`, ฮีล 3 HP + มอบ +1 ATK | Ruth 1:16 |
| 9 | **Joshua (โยชูวา)** *(ปลดล็อก)* | 4 | 4/3 | `Battlecry` | ถ้าตอบ Quiz ≤ 6 วิ ได้ +2 ATK เทิร์นนี้ | `5/4`, มอบ +1 ATK ทั้งบอร์ดเมื่อลง | Josh 1:9 |
| 10 | **Hannah (นางฮันนาห์)** | 2 | 1/3 | `Heal` | ต้นเทิร์น: ฟื้น Hero 1 HP & +10 Spirit | `2/4`, ฟื้น 2 HP & +15 Spirit | 1 Sam 1:27 |
| 11 | **Elijah (เอลียาห์)** *(ปลดล็อก)* | 5 | 4/4 | `Battlecry` | ถ้าถือ Turn Relic ยิงบอส 3 ดาเมจ | `5/5`, ยิง 4 ดาเมจ + ล้างเกราะบอส | 1 Kgs 18:36–38 |
| 12 | **Mary (มารีย์)** | 1 | 1/2 | `Inspire` | `Battlecry`: การ์ดถัดไปลด 1 Mana + `EXTEND_TIMER` | `1/3`, ลด 1 Mana + +10 Spirit + `EXTEND_TIMER` | Luke 1:38 |

---

### 4.2 State Machine ของระบบต่อสู้, 1v1 Shared-Boss และกติกา Quiz Clash

```mermaid
stateDiagram-v2
    [*] --> MatchInit : "จั่ว 3 ใบ, HP=20, Mana=2, บอสกลาง"
    MatchInit --> TurnStart : "เทิร์น 1..6 (Mana = min(7, เทิร์น+1))"
    TurnStart --> QuizClash : "เฉพาะเทิร์น 1, 3, 5 (3 ข้อ/แมตช์)"
    TurnStart --> CardPhase : "เทิร์น 2, 4, 6 (ลงการ์ดวางแผนเลย)"
    QuizClash --> CardPhase : "MCQ_4 (15s) หรือ TRUE_FALSE (10s) + ชิง Relic"
    CardPhase --> CombatPhase : "ลงการ์ดพร้อมกัน / Hero Power / Transform"
    CombatPhase --> BossPhase : "การ์ด & Hero โจมตีบอส/กำแพง"
    BossPhase --> TurnEnd : "บอสโต้กลับ Taunt -> Hero"
    TurnEnd --> WorshipPaused : "ถ้าเข้าเวลา WORSHIP_LOCK กลางแมตช์"
    TurnEnd --> TurnStart : "ถ้าเทิร์น < 6 และ Hero/Boss ยังไม่ล้ม"
    TurnEnd --> MatchFinished : "บอส HP <= 0 หรือ เทิร์น 6 หรือ Hero HP <= 0"
```

#### กติกาหลักและคณิตศาสตร์ความสมดุล
- **จังหวะ Quiz (แก้ปัญหาข้อสอบหมดใน 2 วัน & คุมเวลาจบใน ~2.5 นาที):** ออก Quiz เฉพาะ **เทิร์น 1, 3, 5** (3 ข้อ/แมตช์ = สูงสุด 9 ข้อ/วันจาก 3 Lamp Oil) ร่วมกับ `user_seen_questions` ทำให้ไม่เจอข้อซ้ำในสัปดาห์เดียวกัน
- **Simultaneous CardPhase & No Summoning Sickness:** ลงการ์ดพร้อมกัน (`20s` ใน 1v1; ไม่จำกัดเวลาใน PvE), การ์ดที่ลงตีได้ทันทีในเทิร์นนั้น (ออโต้ตี `Taunt` ก่อน แล้วเข้าบอส)
- **1v1 Shared-Boss Clash Race (แก้จุดขัดแย้งเทววิทยา):** ทั้งสองฝ่ายสู้กับ **Shared Symbolic Boss** ตัวเดียวกันคนละเลน ในเทิร์น 1, 3, 5 แข่งตอบ Quiz ชิง **Turn Relic** (ตอบถูกและเร็วกว่าได้ไป; ห่าง ≤ `300ms` ได้พรคู่) ใครโค่นบอสได้ก่อนหรือทำดาเมจรวมเหนือกว่าเมื่อจบเทิร์น 6 เป็นฝ่ายชนะ—**ไม่มีการ์ดพระคัมภีร์ตีการ์ดอีกฝ่าย**
- **Sunday Live Boss Raid (0 Oil — สมดุลดาเมจ 8 รอบ):**
  - `BossMaxHP = 150 * activePlayerCount` (มาสายจอยกลาง Raid เพิ่ม HP บอส `+150` ทันที)
  - 8 รอบพร้อมกัน (`20s` Quiz + 1 Action): ตอบถูกทำดาเมจฐาน `12` + การ์ด/ฮีโร่ (`8–14` เฉลี่ย) × `1.5` **Unity Miracle** เมื่อทั้งห้องตอบถูก `>= 70%` → เฉลี่ย `~22–30 ดาเมจ/คน/รอบ` (รวม 8 รอบ `176–240 * N`) ชนะบอส `150 * N` ได้จริงหากร่วมมือกัน
  - บอสโจมตีกลับ `3–4` AoE/รอบ (ลดได้ด้วย Elder Blessing `+10 HP`, ฮีล, เกราะ) คน HP หมดเข้าโหมด **Interceding Spirit** ช่วยตอบ Quiz เพิ่ม % Unity Miracle ต่อได้
- **รูปแบบ Quiz & 5 `QuizBuff` ฝั่ง Server:**
  - `MCQ_4` (4 ตัวเลือก, `15s`, FAST `<= 5s`) และ `TRUE_FALSE` (2 ตัวเลือก, `10s`, FAST `<= 3.5s`)
  - `ELIMINATE_TWO` (Server ตัดตัวเลือกผิด 2 ข้อก่อนส่ง; แปลงเป็น `+4s` เมื่อเจอ `TRUE_FALSE`), `EXTEND_TIMER` (`+5s`), `REVEAL_SCRIPTURE_HINT` (บอกชื่อพระธรรม+บทตามเวอร์ชันที่เลือก), `SECOND_CHANCE` (กัน Combo ขาด 1 ครั้ง), `DOUBLE_SPIRIT_NEXT` (Spirit ×1.5 + Combo +1)

---

### 4.3 ลูปพระคัมภีร์เล่มจริง & เลือกเวอร์ชันแบบ On-Demand

> **ข้อบังคับเด็ดขาด:** ห้ามเก็บหรือส่งตัวบทพระคัมภีร์เต็มทั้งข้อใน DB, Seed, Pack หรือ API

1. **Bible Version Dropdown + Lazy Asset Loading:** ค่าเริ่มต้น `TH1971` (ไทย) และ `ESV` (อังกฤษ) พร้อม `THSV11`, `NIV` กดเปลี่ยน Dropdown แล้วโหลด Pack เฉพาะชื่อพระธรรมและรูปแบบอ้างอิงผ่าน `GET /api/content/bible-pack/[versionCode]` (มี ETag cache) และบันทึกในโปรไฟล์
2. **Daily Paper Bible Cipher (วันละ 1 ข้อ, ไม่จับเวลา):** อ้างอิงตามเวอร์ชันที่ผู้เล่นเลือก ถามความหมาย/บริบทกลางๆ → รับ 1 ไทล์เกาะ + Shards
3. **Sunday Physical Bible Check-in:** พี่เลี้ยงกดอนุมัติเด็กที่พกเล่มจริงมาโบสถ์ → รับบัฟ `Sword Carrier` นาน 7 วัน (`+15% Spirit` + ตราที่คั่นหนังสือทอง)

---

### 4.4 Shared Church Island Lite (เกาะ 37-Hex + 5 สูตร Merge)

เกาะ 37-Hex ร่วมกัน 1 เกาะต่อคริสตจักร มี `(0,0)` เป็น **Sanctuary Spring** วางได้สูงสุด `2 ไทล์/คน/weekKeyBkk`
- **ไทล์พื้นฐาน 6 แบบ:** `PRAYER_TENT`, `WORSHIP_CAMP`, `WORD_SCROLL`, `FELLOWSHIP_FIRE`, `WATER_DAM`, `GARDEN_PLOT`
- **สูตร Merge 5 สูตร (ช่องเพื่อนที่ถูกยุบจะคืนเป็นทุ่งว่างทันที):** `Upper Room`, `Lighthouse Tower`, `Agape Feast Hall`, `Youth Cell Hub`, `Sanctuary Amphitheater` พร้อม **Unity Halo (+50% Wellbeing)** เมื่อเกิดจากการวางร่วมกันของสมาชิก ≥ 2 คน, **Silhouette Hints** ใบ้สูตรบนช่องข้างเคียง, และมาสคอตสัตว์น่ารัก 4 ตัวเข้าสู่ **Sabbath Rest** เมื่อ Lamp Oil เหลือ 0 *(ระบบ Drought, Season 4 สัปดาห์ และ Meta-Merge อยู่ใน Phase 1.5)*

---

### 4.5 Sanctuary Window, Check-in และ Elder's Blessing

1. **Sanctuary Window 3 สถานะ (`Asia/Bangkok`):** `AT_HOME` (วันธรรมดาเล่น 10–15 นาทีได้), `SANCTUARY_OPEN` (ก่อน/หลังโบสถ์ ปลดล็อก Check-in, Raid, Sparring 0 Oil), `WORSHIP_LOCK` (ช่วงนมัสการ/เทศน์ 09:45–11:30 หรือ Manual Override → **Hard Pause** แมตช์ที่กำลังเล่นเป็น `PAUSED_WORSHIP` กลับมาเล่นต่อหรือกดยกเลิกคืน 1 Oil ได้)
2. **QR Check-in + POST-Only GPS Arrival Pulse:** ยืนยันตัวตนในอาคารด้วย **Rotating Church QR/PIN 6 หลัก (ทุก 5 นาที)** ส่วน GPS (`<= 200m`) ใช้ส่งแจ้งเตือนตอนเดินถึงโบสถ์ผ่าน POST body เท่านั้น (ไม่บันทึก/ไม่ log พิกัด)
3. **Elder's Blessing:** ช่องทางหลักคือ **การ์ด QR พิมพ์แจกโดย Leader** (ไม่เป็นภาระเรื่องแบต/เน็ตผู้สูงอายุ) ควบคู่กับ `/elder/[token]` Magic Link 1 หน้า สแกนได้สูงสุด 3 ท่าน/สัปดาห์ (`+10 HP` ใน Raid + ข้อความหนุนใจ)

---

### 4.6 หลักสูตรนำร่อง 4 สัปดาห์ (`questions-seed.json`)
~120 ข้อสองภาษา (`20 Quiz + 7 Ciphers` × 4 สัปดาห์ + `>= 12` ข้อพื้นฐานทั่วไป; ~65% `MCQ_4`, ~35% `TRUE_FALSE`) ภายใต้ธีม **"Anchored: Real Faith for a Digital Generation"** (Identity → Courage → Community → Active Faith) พร้อมเอกสาร `docs/PASTOR_CONTENT_REVIEW.md` ให้ศิษยาภิบาลตรวจคู่ขนานตั้งแต่สัปดาห์แรก

---

## 5. สถาปัตยกรรมระบบ & โครงสร้างฐานข้อมูล

- **Module Layout:** `src/domain/{shared,economy,sanctuary,quiz,battle,island}`, `src/content/{schemas.ts,balance.ts,*.json,bible-packs/}`, `src/i18n/{th,en}.json`, `src/server/{db,auth,realtime,services}`, `src/app/{api,elder,leader,projector,...}`.
- **ตาราง PostgreSQL หลัก:** `churches`, `sanctuary_schedules`, `users` (`UNIQUE(church_id, display_name)`, `pin_failed_attempts`, `pin_locked_until`, `parental_consent_accepted_at`, `preferred_locale`, `preferred_bible_version`), `user_cards`, `user_seen_questions`, `elders`, `elder_blessings`, `weekly_focus`, `questions`, `islands`, `island_tiles`, `battle_matches` (`version` int, `status` รวม `PAUSED_WORSHIP`), `raids`, `raid_participants`, `sanctuary_checkins`, `telemetry_events`.

---

## 6. การพอร์ตหลังจบ MVP & งานของ Builder
- **Porting:** `step()` reducer ใน `src/domain/battle/engine.ts` และ `src/content/*.json` ย้ายตรงไป C#/Dart/GDScript หรือใช้ API/Postgres เดิมต่อ WebSocket ได้ทันที
- **Builder Deliverables:** Drizzle migrations, CLI สร้างบัญชี Leader, ชิ้นส่วน SVG, Docker + Caddy (`flush_interval -1`) + Cron `pg_dump`, Test ด้วย real Postgres + `jsdom`, Playwright E2E แบบ Fake Clock, และรอบ Playtest ภายในก่อนเปิดจริง
