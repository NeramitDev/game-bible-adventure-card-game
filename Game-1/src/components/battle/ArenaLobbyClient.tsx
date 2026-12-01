"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import bossesCatalog from "@/content/bosses.json";
import { GameAsset } from "@/components/shared/GameAsset";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { SabbathRestModal } from "@/components/shared/SabbathRestModal";
import { BottomNav } from "@/components/shared/BottomNav";
import type {
  BattleMode,
  BiblePack,
  BibleVersionCode,
  BossId,
  Locale,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

export function ArenaLobbyClient({
  initialLocale,
  initialBibleVersion,
  initialLampOil,
  hasSwordCarrier,
  windowStatus,
  activeRaids,
}: {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  windowStatus: SanctuaryWindowStatus;
  activeRaids: Array<{
    id: string;
    bossId: string;
    currentHp: number;
    maxHp: number;
    status: string;
    roomCode: string;
  }>;
}): ReactElement {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [bossId, setBossId] = useState<BossId>("goliath_of_doubt");
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sabbathModal, setSabbathModal] = useState(false);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    await fetch("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLocale: next }),
    }).catch(() => {});
  }

  function handlePackChange(code: BibleVersionCode, _pack: BiblePack): void {
    void _pack;
    setBibleVersion(code);
  }

  async function startBattle(mode: BattleMode, joinCode?: string): Promise<void> {
    if (mode !== "SPARRING" && initialLampOil <= 0) {
      setSabbathModal(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/battles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          bossId,
          ...(joinCode ? { roomCode: joinCode.trim().toUpperCase() } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        matchId?: string;
        error?: string;
      };
      if (!res.ok || !body.matchId) {
        setError(body.error ?? "Failed to start battle");
        return;
      }
      router.push(`/battle/${body.matchId}`);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!roomCode.trim()) return;
    await startBattle("PVP_SHARED_BOSS", roomCode);
  }

  return (
    <div className="min-h-screen bg-parchment pb-24">
      <SanctuaryBanner
        lampOil={initialLampOil}
        windowStatus={windowStatus}
        locale={locale}
        onLocaleChange={(n) => void handleLocaleChange(n)}
        bibleVersion={bibleVersion}
        onBiblePackChange={handlePackChange}
        hasSwordCarrier={hasSwordCarrier}
      />

      <SabbathRestModal
        open={sabbathModal}
        locale={locale}
        onClose={() => setSabbathModal(false)}
        onOpenSparring={() => {
          setSabbathModal(false);
          void startBattle("SPARRING");
        }}
      />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5">
        <h1 className="thai-title-safe text-xl font-bold text-ink">
          {locale === "en" ? "Sanctuary Arena" : "สนามประลองบททดสอบ"}
        </h1>

        {windowStatus === "WORSHIP_LOCK" ? (
          <WorshipLockScreen locale={locale} />
        ) : (
          <>
            <section className="rounded-2xl border border-wood bg-card p-4">
              <p className="mb-2 text-xs font-bold text-ink-muted">
                {locale === "en" ? "Select Symbolic Boss:" : "เลือกบททดสอบ (บอส):"}
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {bossesCatalog.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={bossId === b.id}
                    onClick={() => setBossId(b.id as BossId)}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                      bossId === b.id
                        ? "border-2 border-gold bg-amber/35"
                        : "border-wood bg-parchment"
                    }`}
                  >
                    <div className="h-14 w-full">
                      <GameAsset slot="bosses" id={b.id} alt={b.name[locale]} />
                    </div>
                    <span className="mt-1 text-xs font-bold text-ink">{b.name[locale]}</span>
                  </button>
                ))}
              </div>
            </section>

            {error && (
              <p role="alert" className="rounded-xl bg-coral/10 px-3.5 py-2 text-sm font-semibold text-coral">
                {error}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("PVE")}
                className="min-h-[56px] rounded-2xl bg-emerald p-4 text-left text-white shadow-xs hover:opacity-95"
              >
                <p className="text-sm font-bold">
                  {locale === "en" ? "Daily PvE Clash" : "ลุยบอสเดี่ยว (PvE)"}
                </p>
                <p className="text-xs opacity-90">1 Lamp Oil</p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("PVP_SHARED_BOSS")}
                className="min-h-[56px] rounded-2xl bg-sky p-4 text-left text-white shadow-xs hover:opacity-95"
              >
                <p className="text-sm font-bold">
                  {locale === "en" ? "1v1 Shared-Boss Room" : "แข่ง 1v1 ชิง Relic"}
                </p>
                <p className="text-xs opacity-90">1 Lamp Oil</p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("SPARRING")}
                className="min-h-[56px] rounded-2xl border-2 border-gold bg-amber p-4 text-left text-ink shadow-xs hover:opacity-95"
              >
                <p className="text-sm font-bold">
                  {locale === "en" ? "Friendly Sparring" : "ซ้อมกับเพื่อน"}
                </p>
                <p className="text-xs">0 Lamp Oil (Sabbath Safe)</p>
              </button>
            </div>

            <form
              onSubmit={(e) => void joinRoom(e)}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-wood bg-card p-4"
            >
              <input
                type="text"
                maxLength={8}
                placeholder={locale === "en" ? "Enter 1v1 Room Code" : "กรอกรหัสห้อง 1v1"}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                className="font-tabular min-h-[48px] flex-1 rounded-xl border border-wood bg-parchment px-3.5 py-2 text-sm font-bold uppercase text-ink"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-xl bg-sky px-5 py-2.5 text-sm font-bold text-white"
              >
                {locale === "en" ? "Join Room" : "เข้าห้อง"}
              </button>
            </form>

            {activeRaids.length > 0 && (
              <section className="rounded-2xl border-2 border-gold bg-amber/30 p-4">
                <h2 className="thai-title-safe text-base font-bold text-ink">
                  {locale === "en" ? "Sunday Live Boss Raids (0 Oil)" : "Sunday Live Boss Raid (ไม่ใช้น้ำมัน)"}
                </h2>
                <div className="mt-2.5 flex flex-col gap-2">
                  {activeRaids.map((raid) => (
                    <Link
                      key={raid.id}
                      href={`/raid/${raid.id}`}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-wood bg-card px-4 py-2 text-sm font-bold text-ink"
                    >
                      <span>
                        Room {raid.roomCode} · {raid.bossId}
                      </span>
                      <span className="font-tabular text-emerald">
                        {raid.currentHp}/{raid.maxHp} HP
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <BottomNav locale={locale} />
    </div>
  );
}
