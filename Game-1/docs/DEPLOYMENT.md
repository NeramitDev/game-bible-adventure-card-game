# VPS Deployment & Pilot Runbook — Bible Adventure (Game-1: Sanctuary Core)

Single-node Ubuntu 24.04 Docker Compose deployment (Contabo / Hostinger VPS).

## 1. Server Prerequisites
- Docker Engine + Docker Compose v2
- Ports `80` and `443` open for Caddy automatic HTTPS
- Persistent host directory (e.g., `/opt/bible-adventure/Game-1`)

## 2. Environment Configuration (`.env`)
Create `.env` in `Game-1/` (never commit `.env`):
```env
SITE_DOMAIN=game.yourchurch.org
POSTGRES_USER=bible_adventure
POSTGRES_PASSWORD=<generate-32-byte-random-secret>
POSTGRES_DB=bible_adventure
SESSION_SECRET=<generate-64-char-hex-secret>
CHURCH_QR_DEFAULT_SECRET=<generate-64-char-hex-secret>
APP_ORIGIN=https://game.yourchurch.org
```

## 3. Safe Database Migration & Rollback Plan
ALWAYS take a `pg_dump` snapshot BEFORE running `drizzle-kit migrate` in production:
```bash
# 1. Backup current production DB
./scripts/backup-db.sh

# 2. Apply migrations cleanly (NEVER run drizzle-kit push in production)
npm run db:migrate

# Rollback (if migration needs reverting):
# pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" ./backups/bible_adventure_<timestamp>.dump
```

## 4. Launch & Leader Bootstrap
```bash
docker compose up -d --build
# Seed initial church, schedules & pilot questions (set SEED_AUTO_APPROVE=true after Pastor sign-off)
npx tsx src/server/db/seed.ts
# Bootstrap Leader account (>= 12-char passphrase)
npx tsx scripts/bootstrap-leader.ts --invite SANCTUARY26 --name "YouthLeader" --passphrase "<>=12-char-passphrase>"
```
> **Note:** `app` MUST remain pinned to `replicas: 1` so `globalThis` SSE buses and boot-rehydrating Sunday Raid tickers stay consistent inside the single Node.js runtime.

## 5. Daily Backup Cron
Add nightly `02:00 ICT` (`19:00 UTC`) backup cron on host:
```cron
0 19 * * * cd /opt/bible-adventure/Game-1 && DATABASE_URL="postgres://bible_adventure:<pw>@localhost:5432/bible_adventure" ./scripts/backup-db.sh >> /var/log/ba-backup.log 2>&1
```

## 6. Custom Art Drop-In Workflow (`<= 60KB`)
1. Drop SVG/WebP/PNG files into `public/assets/custom/{heroes,cards,bosses,tiles,mascots,relics}/` using canonical `lowercase(enum)` filenames (e.g., `cards/david-base.svg`).
2. Run `npm run assets:manifest && docker compose up -d --build`. Any custom file exceeding `60KB` fails the prebuild step intentionally.

---

## 7. 1-Week Internal Playtest & Balance Gate Checklist (Before Sunday Launch)
- [ ] **Pastor Theology & Content Sign-off:** All 120 questions reviewed against [PASTOR_CONTENT_REVIEW.md](./PASTOR_CONTENT_REVIEW.md); zero copyrighted verse text stored.
- [ ] **60KB Asset Audit:** `npm run assets:manifest` succeeds cleanly; mobile page weights stay lightweight for church Wi-Fi.
- [ ] **Match Pacing:** 6-turn PvE & 1v1 Shared-Boss clashes average ~2.5 minutes; `Turns 1/3/5` Quiz cadence avoids question fatigue.
- [ ] **Raid Scaling Test:** 5–20 simultaneous youth phones + latecomer `+150 HP` scaling + Unity Miracle (`>= 70%`) verified against Dark 16:9 `/projector/[raidId]`.
- [ ] **`WORSHIP_LOCK` Drill:** Leader 1-tap `FORCE_WORSHIP_LOCK` freezes timers immediately, pauses active battles/raids cleanly, and post-service resume or Oil refund (`min(3, oil + 1)`) works end-to-end.
- [ ] **Elder Flow Check:** Printed A4 `2x4` Elder QR Cards scan reliably on iOS Safari & Android Chrome; `/elder/[token]` WCAG AAA (`>= 20px`, `#2B2118` espresso ink) tested by a senior elder.
