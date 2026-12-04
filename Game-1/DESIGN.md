# DESIGN.md — Visual, UI/UX & Asset System (Game-1: Sanctuary Core)

**Direction:** **1A** Cozy Storybook + Crisp TCG · **2A** Light Warm Sanctuary + High-Contrast Dark 16:9 Projector · **3A** Build-Time Manifest SVG/Image Slots with Drop-In Custom Art Override.

---

## 1. Art Direction & Visual Pillars

- **Cozy Warm Storybook (Island & Home):** Inspired by *TerraScape* and *Timberborn*—sunlit parchment tones, soft rounded corners (`rounded-2xl`), gentle drop shadows, warm timber/stone accents, and friendly cartoon animal mascots (Beavers, Dove, Lamb).
- **Crisp Generic TCG Readability (Battle & Cards):** Clean cream-and-gold parchment card frames (original generic TCG frame—never copying commercial game UI layouts), clear mana crystal badges, high-contrast ATK/HP emblems, readable keyword pills, and a radiant golden aura on Hero **Transform (Awakened Form)** or **Awakened (2A)** cards.
- **Zero Horror / Respectful Framing:** Symbolic bosses (*Goliath of Doubt*, *Walls of Fear*, *Storm of Anxiety*, *Wilderness Fatigue*) use storybook ink/stone/storm motifs—never demonic or frightening visuals.

---

## 2. Color System & Tailwind v4 `@theme` Tokens (`src/app/globals.css`)

### 2.1 Light Warm Sanctuary Palette *(Main PWA, Island, Arena, Cipher, Deck, Elder, Leader)*
| Token | Hex | Usage | Contrast Guardrail |
|---|---|---|---|
| `--color-parchment` | `#FAF6EE` | Primary page canvas (warm sunlit paper) | Base |
| `--color-card` | `#FFFDF8` | Cards, modals, quiz panels, elder sheets | Base |
| `--color-warm` | `#F2E8D5` | Secondary containers, hex meadow base, nav bar | Base |
| `--color-ink` | `#2B2118` | Primary headings & body text (espresso brown) | ≥ 12:1 on `#FAF6EE` |
| `--color-ink-muted` | `#6B5B4B` | Helper labels & refs on standard screens *(NEVER on `/elder` AAA pages)* | ≥ 5.2:1 on `#FAF6EE` |
| `--color-gold` | `#D99B26` | Borders, halos, badges with `#2B2118` text *(NEVER gold text on light bg)* | Border/Fill only |
| `--color-emerald` | `#2E7D5B` | Correct answer, `SANCTUARY_OPEN`, Heal | ≥ 4.8:1 (white text) |
| `--color-sky` | `#2B6CB0` | Mana, Spirit Gauge, Water Dam | ≥ 5.4:1 (white text) |
| `--color-coral` | `#C84B31` | Boss attack, damage, wrong choice | ≥ 4.6:1 (white text) |
| `--color-amber` | `#F4E3B8` | Sabbath Amber: `WORSHIP_LOCK` & Sabbath Rest banner | `#2B2118` text |
| `--color-wood` | `#DECBB1` | Crisp 1.5px card/panel outlines | — |

### 2.2 High-Contrast Dark Projector Palette *(`/projector/[raidId]` ONLY)*
Viewed at `8–12 meters` on 16:9 youth-room projectors:
- `--color-proj-bg`: `#121622` · `--color-proj-surface`: `#1D2436` · `--color-proj-text`: `#F8FAFC` (≥ 15:1) · `--color-proj-gold`: `#F5C451` · `--color-proj-unity`: `#34D399` · `--color-proj-boss`: `#F87171`.

---

## 3. Bilingual Typography & Accessibility Scale

- **Font Stack (`next/font/google` with `subsets: ['latin', 'thai']`):**
  - **CSS Order:** `'Plus Jakarta Sans', 'Noto Sans Thai', sans-serif` (body) and `'Prompt', 'Plus Jakarta Sans', 'Noto Sans Thai', sans-serif` (headings/card titles).
  - **Numeric / Timers / Codes:** `'JetBrains Mono', monospace` with `font-variant-numeric: tabular-nums`. Use it ONLY for countdown timers, room codes, PINs and check-in codes. Labels, stats text and sentences (`Turn 1/6`, `Boss HP`, `Spirit 35/100`) use the body face with `tabular-nums` (no mono).
  - **Minimum text size:** `12px` anywhere (no `text-[10px]`/`text-[11px]`); Thai needs the room for tone marks.
- **Thai Diacritic Safety:** Body text enforces `line-height: 1.6`; card titles enforce `line-height: 1.375` with `>= 6px` vertical padding so upper Thai tone marks never clip.
- **Role-Based Sizing & Tap Floors:**
  - **Mobile PWA (`360px–430px`):** Body `15–16px`, buttons/quiz choices `min-h-[48px]`.
  - **Elder 1-Page (`/elder/[token]`):** Minimum `20px` body, `28px` headings, `#2B2118` espresso ink ONLY (`>= 12:1` WCAG AAA—never `--color-ink-muted`).
  - **Projector (`/projector/[raidId]`):** Minimum `32px` text, `48–72px` Boss HP / Room Code / Unity gauge.

---

## 4. Core Screen & Component Specifications

- **Global Top Bar & Bottom Nav:** Top bar shows Lamp Oil (`●●○ 2/3`), Sanctuary Window pill, `LocaleToggle` (`TH | EN`), and **`BibleVersionDropdown`** (`TH1971` / `THSV11` / `ESV` / `NIV` — shows inline spinner while lazy-fetching pack and retains previous pack with retry toast on error). Bottom nav has 4 thumb-reachable tabs: `Island`, `Arena`, `Cipher`, `Deck`.
- **Generic TCG Card Anatomy (`2:3` ratio, `w-[136px] sm:w-[152px]`):** Mana gem (`--color-sky`), bilingual title (`--color-ink`), `<GameAsset slot="cards" />` (`5:4` box, `viewBox="0 0 240 192"`), keyword pill, concise effect (`max 2 lines`), version-formatted Scripture Ref (`Book Ch:Vs` only), ATK/HP badges, and flat `2px` gold border on `2A` (no gradients). Play/primary card action is a `min-h-[48px]` button.
- **37-Hex Interactive Island (`HexIslandMap.tsx`):** Pointy-top SVG hex grid (`viewBox="-260 -260 520 520"`), `(0,0)` Sanctuary Spring, TerraScape dashed gold silhouette hints (`"Merge -> Upper Room"`), pulsing gold Unity Halo for `>= 2` contributors, and roaming Mascots (sleeping campfire state at `0` Lamp Oil).
- **Quiz Clash Panel (`QuizClashPanel.tsx`):** Server-synced timer bar (`15s` `MCQ_4` / `10s` `TRUE_FALSE`), Combo chip, 5 Lifeline chips, strike-through disabled state for server-masked `ELIMINATE_TWO` wrong choices, and reference-only flash on miss.
- **Calm States & Printable Elder QR:** `WORSHIP_LOCK` Sabbath Amber lantern screen (pausing matches cleanly); A4 `@media print` `2 × 4` (`85 × 55mm`) high-contrast Elder QR Cards in `/leader` displaying signed weekly QR, Elder name, and 4-char weekly backup code.

---

- **Focus & Dialogs:** One global keyboard ring (`:focus-visible`, `3px solid --color-sky`, `2px` offset); never remove it. Modals (`role="dialog"`) move focus inside, trap Tab, close on `Esc`, and restore focus on close.
- **State Patterns (every screen):** *Loading* = spinner + text (never blank); *Error* = `role="alert"` card with a retry action and a way home (never raw server error strings); *Disabled* = reduced opacity AND the reason shown next to the control; *Connection lost* (SSE) = visible "reconnecting" banner; *Image load failure* falls back to the built-in SVG placeholder.

## 5. Build-Time Modular Asset Slot & Custom Art Override Spec

To prevent client-side 404 probes, church Wi-Fi flicker, and SVG XSS risks:
1. A `prebuild` script (`scripts/build-asset-manifest.ts`) scans `public/assets/custom/{slot}/` and writes `src/content/asset-manifest.json` mapping `{ "{slot}/{id}-{variant}": "/assets/custom/{slot}/{id}-{variant}.{ext}" }`.
2. **Format Priority:** If multiple files match the same slot/id/variant, priority is `svg > webp > png`. The script **fails the build** if any custom asset exceeds `60KB` (catches accidental embedded raster bloated SVGs from Illustrator).
3. `<GameAsset slot={...} id={...} variant={...} />` looks up `asset-manifest.json` synchronously:
   - **If custom file exists:** Renders `<img src={manifestUrl} alt={...} className="w-full h-full object-contain" loading="lazy" />` (never inline SVG / `dangerouslySetInnerHTML`, protecting against XSS and bypassing `next/image` SVG blocks).
   - **If absent:** Renders the built-in clean React SVG placeholder from `src/components/svg/{slot}/`.
4. **Canonical IDs (`id = lowercase(enum)` from `src/content/*.json`):** Adding/replacing custom art requires dropping the file into `public/assets/custom/` and running a standard rebuild/redeploy (`Dockerfile` `output: 'standalone'` explicitly runs `COPY --from=builder /app/public ./public`).

| `slot` | Expected File Naming (`public/assets/custom/...`) | Target `viewBox` / Aspect | Canonical IDs (`src/content/*.json`) |
|---|---|---|---|
| `heroes` | `heroes/{id}-{base\|awakened}.{svg\|webp\|png}` | `200×200` (`1:1`) | `worshipper`, `intercessor`, `messenger`, `servant_builder` |
| `cards` | `cards/{id}-{base\|2a}.{svg\|webp\|png}` | `240×192` (`5:4`) | `david`, `esther`, `daniel`, `peter`, `paul`, `nehemiah`, `moses`, `ruth`, `joshua`, `hannah`, `elijah`, `mary` |
| `bosses` | `bosses/{id}-base.{svg\|webp\|png}` | `320×200` (`16:10`) | `goliath_of_doubt`, `walls_of_fear`, `storm_of_anxiety`, `wilderness_fatigue` |
| `tiles` | `tiles/{id}-base.{svg\|webp\|png}` | `120×104` (Hex fit) | `sanctuary_spring`, `prayer_tent`, `worship_camp`, `word_scroll`, `fellowship_fire`, `water_dam`, `garden_plot`, `upper_room`, `lighthouse_tower`, `agape_feast_hall`, `youth_cell_hub`, `sanctuary_amphitheater` |
| `mascots` | `mascots/{id}-{active\|sleep}.{svg\|webp\|png}` | `96×96` (`1:1`) | `chai_beaver`, `eli_dove`, `mimi_lamb`, `toby_beaver` |
| `relics` | `relics/{id}-base.{svg\|webp\|png}` | `64×64` (`1:1`) | `shield_of_faith`, `davids_sling`, `oil_lamp`, `scroll_of_wisdom` |

---

## 6. Motion & Church Wi-Fi Performance Budget
- Framer Motion transitions stay `150ms–250ms` (`easeOut`); Hero **Transform** burst capped at `600ms`; honor `prefers-reduced-motion`.
- Built-in React SVG placeholders total `< 40KB` gzipped; custom assets hard-capped at `<= 60KB` each by `build-asset-manifest.ts`.
