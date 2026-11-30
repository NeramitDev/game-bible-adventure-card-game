# Pastor & Youth Leader Content Review Checklist (Anchored 4-Week Pilot Bank)

**Purpose:** Before setting seeded questions to `APPROVED` for live youth play, the Pastor or Youth Leader should review the 4-week *"Anchored: Real Faith for a Digital Generation"* question bank (`src/content/questions-seed.json`) against theological accuracy, age-12–35 appropriateness, and physical-Bible neutrality.

## 1. Safety & Theological Guardrails
- [ ] **Zero Full Bible Verse Text:** Prompts ask about events, context, and life principles without quoting full copyrighted verses.
- [ ] **Translation Neutrality (`TH1971` / `THSV11` / `ESV` / `NIV`):** No trick questions that depend on a single translation's exact word phrasing.
- [ ] **Respectful Framing:** Biblical figures (David, Daniel, Esther, Peter, Paul, Nehemiah, Moses, Ruth, Joshua, Hannah, Elijah, Mary) are honored accurately without mocking or disrespectful humor.
- [ ] **Age Appropriateness (12–35):** Clear, warm language suitable for both middle-schoolers and young adults.

## 2. Week-by-Week Sign-Off Table

| Week | Theme (TH / EN) | Core Passages | Question Count | Reviewed By | Status |
|---|---|---|---|---|---|
| **Week 1** | **อัตลักษณ์** / Identity | Psalm 139:13–16, Eph 2:10, 1 Sam 16–17 | 20 Quiz + 7 Cipher | — | `[ ] Pending` |
| **Week 2** | **ความกล้าหาญ** / Courage | Dan 1, 3, 6; Esth 2–7; Josh 1, 6 | 20 Quiz + 7 Cipher | — | `[ ] Pending` |
| **Week 3** | **ชุมชนและสามัคคีธรรม** / Community | Acts 2, 4; Eccl 4:9–12; Neh 1–6 | 20 Quiz + 7 Cipher | — | `[ ] Pending` |
| **Week 4** | **ความเชื่อที่ลงมือทำ** / Active Faith | 1 Tim 4:12–16; Mark; Acts 9; Ruth 1–4 | 20 Quiz + 7 Cipher | — | `[ ] Pending` |
| **Evergreen** | **ความรู้พระคัมภีร์พื้นฐาน** / General Literacy | Gen, Exod, 1 Kgs, Luke, Phil, Matt | 12 Quiz | — | `[ ] Pending` |

## 3. Approving Questions for Live Play
- By default, `npm run db:seed` inserts questions as `PENDING` so unreviewed items are never served to youth (`AGENTS.md` §3.3).
- After Pastor sign-off, either:
  1. Approve batches inside the `/leader` Question Approval Queue, **or**
  2. Run `SEED_AUTO_APPROVE=true npm run db:seed` (only after Pastor review is complete).
