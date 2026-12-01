"use client";

import { useEffect, useState, type ReactElement } from "react";
import { BALANCE } from "@/content/balance";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { QuizClashPanel } from "./QuizClashPanel";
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

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const src = new EventSource(`/api/raids/${snapshot.raid.id}/events`);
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
        const next = JSON.parse((evt as MessageEvent).data) as SerializableRaidSnapshot;
        if (next?.raid) setSnapshot(next);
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
    src.addEventListener("raid_paused_worship", () => {
      setSnapshot((prev) => ({
        ...prev,
        raid: { ...prev.raid, status: "PAUSED_WORSHIP" },
        sanctuaryWindow: { ...prev.sanctuaryWindow, status: "WORSHIP_LOCK" },
      }));
    });
    return () => {
      src.close();
    };
  }, [snapshot.raid.id]);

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
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Could not join Raid");
        return;
      }
      setJoined(true);
      setSnapshot(body);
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
        body: JSON.stringify({ choiceIndex, cardDamage: 8, teamHeal: 2 }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Failed to submit Raid action");
        return;
      }
      setSubmittedRound(snapshot.raid.currentRound);
    } finally {
      setBusy(false);
    }
  }

  const me = snapshot.participants.find((p) => p.userId === userId);
  const isInterceding = Boolean(me?.isInterceding);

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
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-tabular text-xs font-bold text-ink-muted">
                Room {snapshot.raid.roomCode} · Round {snapshot.raid.currentRound}/{BALANCE.RAID_ROUNDS}
              </p>
              <h1 className="thai-title-safe text-xl font-bold text-ink">
                Sunday Co-op Boss Raid ({snapshot.participantCount} Players)
              </h1>
            </div>
            <span className="font-tabular rounded-xl bg-coral px-3 py-1.5 text-sm font-bold text-white">
              {snapshot.raid.currentHp}/{snapshot.raid.maxHp} HP
            </span>
          </div>

          {me && (
            <p className="mt-2 text-xs font-bold text-ink">
              {isInterceding
                ? locale === "en"
                  ? "Interceding Spirit Mode: Answer questions to bless and heal teammates!"
                  : "โหมดวิญญาณอธิษฐานเผื่อ (Interceding Spirit): ตอบคำถามเพื่อหนุนพลังและฟื้นฟูทีม!"
                : `Your HP ${me.currentHp}/${me.maxHp} · Combo ${me.combo}x`}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral">
            {error}
          </p>
        )}

        {snapshot.raid.status === "PAUSED_WORSHIP" ||
        snapshot.sanctuaryWindow.status === "WORSHIP_LOCK" ? (
          <WorshipLockScreen locale={locale} />
        ) : !joined ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleJoinRaid()}
            className="min-h-[56px] rounded-2xl bg-emerald px-6 py-4 text-base font-bold text-white"
          >
            {locale === "en" ? "Join Live Church Raid (+150 Boss Scaling)" : "เข้าร่วม Sunday Raid (+150 HP Scaling)"}
          </button>
        ) : snapshot.raid.status === "VICTORY" || snapshot.raid.status === "ENDED" ? (
          <div className="rounded-2xl border-2 border-emerald bg-card p-6 text-center">
            <h2 className="text-xl font-bold text-ink">
              {snapshot.raid.status === "VICTORY"
                ? locale === "en"
                  ? "Raid Victory! Unity Miracle!"
                  : "ชนะ Raid ร่วมกันแล้ว! Unity Miracle!"
                : locale === "en"
                  ? "Raid Complete"
                  : "จบการต่อสู้ Raid แล้ว"}
            </h2>
          </div>
        ) : submittedRound === snapshot.raid.currentRound ? (
          <div className="rounded-2xl border border-emerald bg-card p-5 text-center text-sm font-semibold text-ink">
            {locale === "en"
              ? "Submitted! Waiting for round resolution..."
              : "ส่งคำตอบรอบนี้แล้ว! รอเพื่อนในห้องสักครู่..."}
          </div>
        ) : snapshot.currentQuestion ? (
          <QuizClashPanel
            question={snapshot.currentQuestion}
            combo={me?.combo ?? 0}
            locale={locale}
            disabled={busy}
            onAnswer={(idx) => void handleRoundAnswer(idx)}
          />
        ) : null}
      </main>
    </div>
  );
}
