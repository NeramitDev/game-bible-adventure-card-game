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
import { mapApiError } from "@/lib/error-messages";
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
    if (!joinCode && mode !== "SPARRING" && initialLampOil <= 0) {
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
        code?: string;
        error?: string;
      };
      if (!res.ok && body.code === "NO_LAMP_OIL") {
        setSabbathModal(true);
        return;
      }
      if (!res.ok || !body.matchId) {
        setError(
          mapApiError(
            body.code,
            locale,
            "เริ่มแมตช์ไม่สำเร็จ ลองอีกครั้ง",
            "Could not start the match. Please try again.",
          ),
        );
        return;
      }
      router.push(`/battle/${body.matchId}`);
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง"
          : "Network error while starting match. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!roomCode.trim()) return;
    await startBattle("PVP_SHARED_BOSS", roomCode);
  }

  const th = locale === "th";
  const noOil = initialLampOil <= 0;
  const bossName = (id: string): string =>
    bossesCatalog.find((b) => b.id === id)?.name[locale] ?? id;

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
          {th ? "สนามประลองบททดสอบ" : "Sanctuary Arena"}
        </h1>
        {busy && (
          <p aria-live="polite" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span
              aria-hidden="true"
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-wood border-t-gold"
            />
            {th ? "กำลังเริ่มแมตช์…" : "Starting match…"}
          </p>
        )}

        {windowStatus === "WORSHIP_LOCK" ? (
          <WorshipLockScreen locale={locale} />
        ) : (
          <>
            <section className="rounded-2xl border border-wood bg-card p-4">
              <p className="mb-2 text-sm font-bold text-ink">
                {th ? "เลือกบททดสอบ (บอส):" : "Select Symbolic Boss:"}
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
                    <span className="mt-1 text-sm font-bold leading-snug text-ink">{b.name[locale]}</span>
                  </button>
                ))}
              </div>
            </section>

            {error && (
              <p role="alert" className="rounded-xl bg-coral/10 px-3.5 py-2 text-sm font-semibold text-coral">
                {error}
              </p>
            )}

            {noOil && (
              <p className="rounded-xl border border-gold bg-amber px-3.5 py-2 text-sm font-semibold text-ink">
                {th
                  ? "น้ำมันตะเกียงวันนี้หมดแล้ว — ซ้อมกับเพื่อนได้โดยไม่ใช้น้ำมัน"
                  : "Today's Lamp Oil is used up — Friendly Sparring is still free."}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("PVE")}
                className="min-h-[56px] rounded-2xl bg-emerald p-4 text-left text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
              >
                <p className="text-base font-bold">
                  {th ? "ลุยบอสเดี่ยว (PvE)" : "Daily PvE Clash"}
                </p>
                <p className="text-sm">{th ? "ใช้น้ำมันตะเกียง 1 ดวง" : "1 Lamp Oil"}</p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("PVP_SHARED_BOSS")}
                className="min-h-[56px] rounded-2xl bg-sky p-4 text-left text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
              >
                <p className="text-base font-bold">
                  {th ? "แข่ง 1v1 ชิง Relic" : "1v1 Shared-Boss Room"}
                </p>
                <p className="text-sm">{th ? "ใช้น้ำมันตะเกียง 1 ดวง" : "1 Lamp Oil"}</p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void startBattle("SPARRING")}
                className="min-h-[56px] rounded-2xl border-2 border-gold bg-amber p-4 text-left text-ink hover:opacity-95 disabled:opacity-60"
              >
                <p className="text-base font-bold">
                  {th ? "ซ้อมกับเพื่อน" : "Friendly Sparring"}
                </p>
                <p className="text-sm">
                  {th ? "ไม่ใช้น้ำมันตะเกียง (เล่นได้ตอนพักซะบาโต)" : "0 Lamp Oil (Sabbath Safe)"}
                </p>
              </button>
            </div>

            <form
              onSubmit={(e) => void joinRoom(e)}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-wood bg-card p-4"
            >
              <label htmlFor="room-code" className="w-full text-sm font-bold text-ink">
                {th ? "เข้าห้อง 1v1 ของเพื่อน" : "Join a friend's 1v1 room"}
              </label>
              <input
                id="room-code"
                type="text"
                maxLength={8}
                placeholder={th ? "กรอกรหัสห้อง" : "Enter room code"}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                className="font-tabular min-h-[48px] min-w-0 flex-1 rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base font-bold uppercase text-ink"
              />
              <button
                type="submit"
                disabled={busy || !roomCode.trim()}
                className="min-h-[48px] rounded-xl bg-sky px-5 py-2.5 text-base font-bold text-white disabled:bg-warm disabled:text-ink-muted"
              >
                {th ? "เข้าห้อง" : "Join Room"}
              </button>
            </form>

            {activeRaids.length > 0 && (
              <section className="rounded-2xl border-2 border-gold bg-amber/30 p-4">
                <h2 className="thai-title-safe text-base font-bold text-ink">
                  {th ? "Sunday Live Boss Raid (ไม่ใช้น้ำมัน)" : "Sunday Live Boss Raids (0 Oil)"}
                </h2>
                <div className="mt-2.5 flex flex-col gap-2">
                  {activeRaids.map((raid) => (
                    <Link
                      key={raid.id}
                      href={`/raid/${raid.id}`}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-wood bg-card px-4 py-2 text-sm font-bold text-ink"
                    >
                      <span>
                        {bossName(raid.bossId)} · {th ? "ห้อง" : "Room"}{" "}
                        <span className="font-tabular">{raid.roomCode}</span>
                      </span>
                      <span className="tabular-nums text-emerald">
                        {raid.maxHp > 0 ? `${raid.currentHp}/${raid.maxHp} HP` : th ? "รอผู้เล่น" : "Waiting"}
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
