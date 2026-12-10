"use client";

import { useEffect, useState, type ReactElement } from "react";
import Link from "next/link";
import bossesCatalog from "@/content/bosses.json";
import { BALANCE } from "@/content/balance";
import { GameAsset } from "@/components/shared/GameAsset";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { QuizClashPanel } from "./QuizClashPanel";
import { mapApiError } from "@/lib/error-messages";
import type {
  BiblePack,
  BibleVersionCode,
  ClientQuestionPayload,
  Locale,
  LocalizedText,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

export interface SerializableRaidSnapshot {
  raid: {
    id: string;
    churchId: string;
    bossId: string;
    maxHp: number;
    currentHp: number;
    currentRound: number;
    roundDeadlineAt: string | null;
    status: "LOBBY" | "ACTIVE" | "PAUSED_WORSHIP" | "VICTORY" | "ENDED";
    roomCode: string;
    createdAt: string;
  };
  participantCount: number;
  participants: Array<{
    userId: string;
    currentHp: number;
    maxHp: number;
    isInterceding: boolean;
    combo: number;
  }>;
  currentQuestion: ClientQuestionPayload | null;
  sanctuaryWindow: {
    status: SanctuaryWindowStatus;
    activeLabel: LocalizedText | null;
    nextOpenAtUtc: string | null;
  };
}

export function RaidClient({
  userId,
  initialLocale,
  initialBibleVersion,
  initialLampOil,
  hasSwordCarrier,
  initialJoined,
  initialSnapshot,
}: {
  userId: string;
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  initialJoined: boolean;
  initialSnapshot: SerializableRaidSnapshot;
}): ReactElement {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [joined, setJoined] = useState(initialJoined);
  const [snapshot, setSnapshot] =
    useState<SerializableRaidSnapshot>(initialSnapshot);
  const [submittedRound, setSubmittedRound] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);
  const [sseRefreshKey, setSseRefreshKey] = useState(0);

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const src = new EventSource(`/api/raids/${snapshot.raid.id}/events`);
    src.onopen = () => setConnectionLost(false);
    src.onerror = () => setConnectionLost(true); // EventSource retries on its own.
    src.addEventListener("snapshot", (evt) => {
      try {
        const next = JSON.parse((evt as MessageEvent).data) as SerializableRaidSnapshot;
        if (next?.raid) setSnapshot(next);
      } catch {
        // ignore
      }
    });
    src.addEventListener("raid_update", (evt) => {
      try {
        const next = JSON.parse((evt as MessageEvent).data) as Partial<SerializableRaidSnapshot> & {
          status?: SerializableRaidSnapshot["raid"]["status"];
          currentRound?: number;
          roundDeadlineAt?: string | null;
        };
        if (next?.raid) {
          setSnapshot(next as SerializableRaidSnapshot);
        } else if (next?.status) {
          setSnapshot((prev) => ({
            ...prev,
            raid: {
              ...prev.raid,
              status: next.status!,
              currentRound: next.currentRound ?? prev.raid.currentRound,
              roundDeadlineAt:
                next.roundDeadlineAt !== undefined
                  ? next.roundDeadlineAt
                  : prev.raid.roundDeadlineAt,
            },
            sanctuaryWindow:
              next.status === "ACTIVE" && prev.sanctuaryWindow.status === "WORSHIP_LOCK"
                ? { ...prev.sanctuaryWindow, status: "SANCTUARY_OPEN" }
                : prev.sanctuaryWindow,
          }));
        }
      } catch {
        // ignore
      }
    });
    src.addEventListener("raid_round_resolved", (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          snapshot?: SerializableRaidSnapshot;
        };
        if (payload?.snapshot) setSnapshot(payload.snapshot);
      } catch {
        // ignore
      }
    });
    src.addEventListener("raid_paused_worship", (evt) => {
      try {
        const next = JSON.parse((evt as MessageEvent).data) as Partial<SerializableRaidSnapshot>;
        if (next?.raid) {
          setSnapshot(next as SerializableRaidSnapshot);
          return;
        }
      } catch {
        // fallback below
      }
      setSnapshot((prev) => ({
        ...prev,
        raid: { ...prev.raid, status: "PAUSED_WORSHIP", roundDeadlineAt: null },
        sanctuaryWindow: { ...prev.sanctuaryWindow, status: "WORSHIP_LOCK" },
      }));
    });
    return () => {
      src.close();
    };
  }, [snapshot.raid.id, sseRefreshKey]);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    try {
      const res = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLocale: next }),
      });
      if (res.ok) {
        setSseRefreshKey((k) => k + 1);
      }
    } catch {
      // ignore transient preference errors
    }
  }

  function handlePackChange(code: BibleVersionCode, _pack: BiblePack): void {
    void _pack;
    setBibleVersion(code);
  }

  async function handleJoinRaid(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/raids/${snapshot.raid.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = (await res.json().catch(() => ({}))) as SerializableRaidSnapshot & {
        code?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "เข้าร่วม Raid ไม่สำเร็จ ลองอีกครั้ง",
            "Could not join the Raid. Please try again.",
          ),
        );
        return;
      }
      setJoined(true);
      setSnapshot(body);
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จขณะเข้าร่วม Raid"
          : "Network error while joining Raid. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRoundAnswer(choiceIndex: number): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/raids/${snapshot.raid.id}/round-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choiceIndex }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "ส่งคำตอบไม่สำเร็จ ลองอีกครั้ง",
            "Could not submit your answer. Please try again.",
          ),
        );
        return;
      }
      setSubmittedRound(snapshot.raid.currentRound);
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จขณะส่งคำตอบ"
          : "Network error while submitting answer. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const th = locale === "th";
  const me = snapshot.participants.find((p) => p.userId === userId);
  const isInterceding = Boolean(me?.isInterceding);
  const boss = bossesCatalog.find((b) => b.id === snapshot.raid.bossId);
  const hasHp = snapshot.raid.maxHp > 0;
  const hpPct = hasHp
    ? Math.min(100, Math.max(0, Math.round((snapshot.raid.currentHp / snapshot.raid.maxHp) * 100)))
    : 0;

  return (
    <div className="min-h-screen bg-parchment pb-12">
      <SanctuaryBanner
        lampOil={initialLampOil}
        windowStatus={snapshot.sanctuaryWindow.status}
        locale={locale}
        onLocaleChange={(n) => void handleLocaleChange(n)}
        bibleVersion={bibleVersion}
        onBiblePackChange={handlePackChange}
        hasSwordCarrier={hasSwordCarrier}
      />

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5">
        <div className="rounded-2xl border-2 border-gold bg-card p-4">
          <div className="flex items-center gap-3">
            {boss && (
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-wood bg-parchment p-1">
                <GameAsset slot="bosses" id={boss.id} alt={boss.name[locale]} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-muted">
                {th ? "ห้อง" : "Room"} <span className="font-tabular">{snapshot.raid.roomCode}</span>
                {" · "}
                {th ? "รอบ" : "Round"} {snapshot.raid.currentRound}/{BALANCE.RAID_ROUNDS}
              </p>
              <h1 className="thai-title-safe text-xl font-bold text-ink">
                {boss ? boss.name[locale] : th ? "บอสเรด" : "Raid Boss"}
              </h1>
              <p className="text-sm text-ink">
                Sunday Co-op Boss Raid ·{" "}
                {snapshot.participantCount} {th ? "คน" : snapshot.participantCount === 1 ? "player" : "players"}
              </p>
            </div>
          </div>

          <div className="mt-3">
            {hasHp ? (
              <>
                <p className="text-right text-base font-bold tabular-nums text-coral">
                  {snapshot.raid.currentHp}/{snapshot.raid.maxHp} HP
                </p>
                <div
                  role="progressbar"
                  aria-label={th ? "พลังชีวิตบอส" : "Boss HP"}
                  aria-valuemin={0}
                  aria-valuemax={snapshot.raid.maxHp}
                  aria-valuenow={snapshot.raid.currentHp}
                  className="mt-1 h-3 w-full overflow-hidden rounded-full bg-warm"
                >
                  <div
                    className="h-full bg-coral transition-[width] duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </>
            ) : (
              <p className="text-sm font-semibold text-ink-muted">
                {th ? "พลังบอสจะคำนวณเมื่อมีผู้เล่นเข้าร่วม" : "Boss HP is set once players join."}
              </p>
            )}
          </div>

          {me && (
            <p className="mt-2 text-sm font-bold text-ink">
              {isInterceding
                ? th
                  ? "โหมดวิญญาณอธิษฐานเผื่อ (Interceding Spirit): ตอบคำถามเพื่อหนุนพลังและฟื้นฟูทีม!"
                  : "Interceding Spirit Mode: Answer questions to bless and heal teammates!"
                : th
                  ? `พลังชีวิตของคุณ ${me.currentHp}/${me.maxHp} · Combo ${me.combo}x`
                  : `Your HP ${me.currentHp}/${me.maxHp} · Combo ${me.combo}x`}
            </p>
          )}
        </div>

        {connectionLost && (
          <p
            aria-live="polite"
            className="rounded-xl border border-gold bg-amber px-3.5 py-2 text-sm font-semibold text-ink"
          >
            {th ? "การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่…" : "Connection lost — reconnecting…"}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 px-3.5 py-2 text-sm font-semibold text-coral">
            {error}
          </p>
        )}

        {snapshot.raid.status === "PAUSED_WORSHIP" ||
        snapshot.sanctuaryWindow.status === "WORSHIP_LOCK" ? (
          <WorshipLockScreen locale={locale} />
        ) : !joined ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleJoinRaid()}
              className="min-h-[56px] rounded-2xl bg-emerald px-6 py-4 text-lg font-bold text-white disabled:bg-warm disabled:text-ink-muted"
            >
              {th ? "เข้าร่วม Sunday Raid (+150 HP Scaling)" : "Join Live Church Raid (+150 Boss Scaling)"}
            </button>
            <p className="text-center text-sm text-ink-muted">
              {th
                ? "ไม่ใช้น้ำมันตะเกียง · เข้าร่วมกลางคันได้"
                : "Costs no Lamp Oil · You can join mid-raid"}
            </p>
          </div>
        ) : snapshot.raid.status === "VICTORY" || snapshot.raid.status === "ENDED" ? (
          <div className="rounded-2xl border-2 border-emerald bg-card p-6 text-center">
            <h2 className="thai-title-safe text-xl font-bold text-ink">
              {snapshot.raid.status === "VICTORY"
                ? th
                  ? "ชนะ Raid ร่วมกันแล้ว! Unity Miracle!"
                  : "Raid Victory! Unity Miracle!"
                : th
                  ? "จบการต่อสู้ Raid แล้ว"
                  : "Raid Complete"}
            </h2>
            <Link
              href="/arena"
              className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white"
            >
              {th ? "กลับไป Arena" : "Back to Arena"}
            </Link>
          </div>
        ) : submittedRound === snapshot.raid.currentRound ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 rounded-2xl border border-emerald bg-card p-5 text-base font-semibold text-ink"
          >
            <span
              aria-hidden="true"
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-wood border-t-gold"
            />
            {th ? "ส่งคำตอบรอบนี้แล้ว! รอเพื่อนในห้องสักครู่…" : "Submitted! Waiting for the round to resolve…"}
          </p>
        ) : snapshot.currentQuestion ? (
          <QuizClashPanel
            question={snapshot.currentQuestion}
            combo={me?.combo ?? 0}
            locale={locale}
            disabled={busy}
            onAnswer={(idx) => void handleRoundAnswer(idx)}
          />
        ) : (
          <p className="rounded-2xl border border-wood bg-card p-5 text-center text-base font-semibold text-ink">
            {th ? "รอคำถามรอบถัดไป…" : "Waiting for the next question…"}
          </p>
        )}
      </main>
    </div>
  );
}
