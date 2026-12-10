"use client";

import { useEffect, useState, type ReactElement } from "react";
import bossesCatalog from "@/content/bosses.json";
import { BALANCE } from "@/content/balance";
import type { SerializableRaidSnapshot } from "./RaidClient";

function secondsUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000));
}

export function ProjectorClient({
  raidId,
  projectorToken,
  initialSnapshot,
}: {
  raidId: string;
  projectorToken: string;
  initialSnapshot: SerializableRaidSnapshot;
}): ReactElement {
  const [snapshot, setSnapshot] =
    useState<SerializableRaidSnapshot>(initialSnapshot);
  const [connectionLost, setConnectionLost] = useState(false);
  const [roundSecondsLeft, setRoundSecondsLeft] = useState<number | null>(() =>
    secondsUntil(initialSnapshot.raid.roundDeadlineAt),
  );

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    let cancelled = false;
    let src: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = (): void => {
      if (cancelled) return;
      const es = new EventSource(
        `/api/raids/${raidId}/events?projectorToken=${encodeURIComponent(projectorToken)}`,
      );
      src = es;
      es.onopen = () => setConnectionLost(false);
      es.onerror = () => {
        setConnectionLost(true);
        if (es.readyState === EventSource.CLOSED && !cancelled && !retryTimer) {
          es.close();
          retryTimer = setTimeout(() => {
            retryTimer = null;
            connect();
          }, 2500);
        }
      };
      es.addEventListener("snapshot", (evt) => {
        try {
          const next = JSON.parse((evt as MessageEvent).data) as SerializableRaidSnapshot;
          if (next?.raid) setSnapshot(next);
        } catch {
          // ignore
        }
      });
      es.addEventListener("raid_update", (evt) => {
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
      es.addEventListener("raid_paused_worship", (evt) => {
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
      es.addEventListener("raid_round_resolved", (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent).data) as {
            snapshot?: SerializableRaidSnapshot;
          };
          if (data?.snapshot) setSnapshot(data.snapshot);
        } catch {
          // ignore
        }
      });
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      src?.close();
    };
  }, [raidId, projectorToken]);

  const deadline = snapshot.raid.roundDeadlineAt;
  useEffect(() => {
    const tick = () => setRoundSecondsLeft(secondsUntil(deadline));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [deadline]);

  const boss = bossesCatalog.find((b) => b.id === snapshot.raid.bossId);
  const hasHp = snapshot.raid.maxHp > 0;
  const hpPct = hasHp
    ? Math.min(100, Math.max(0, Math.round((snapshot.raid.currentHp / snapshot.raid.maxHp) * 100)))
    : 0;
  const showTimer = snapshot.raid.status === "ACTIVE" && roundSecondsLeft !== null;

  return (
    <main className="flex min-h-screen flex-col gap-6 bg-proj-bg p-8 text-proj-text">
      <header className="flex items-center justify-between gap-6 rounded-2xl bg-proj-surface px-8 py-6">
        <div>
          <p className="text-[32px] font-semibold leading-tight text-proj-gold">Sunday Live Boss Raid</p>
          <h1 className="text-5xl font-bold leading-tight tracking-tight">
            {boss ? boss.name.th : snapshot.raid.bossId}
          </h1>
          {boss && <p className="text-[32px] leading-snug text-proj-text/80">{boss.name.en}</p>}
        </div>
        <div className="text-right">
          <p className="text-[32px] leading-tight text-proj-text/80">รหัสห้อง / ROOM CODE</p>
          <p className="font-tabular text-6xl font-bold text-proj-gold">
            {snapshot.raid.roomCode}
          </p>
        </div>
      </header>

      {connectionLost && (
        <p
          aria-live="polite"
          className="rounded-2xl bg-proj-gold px-8 py-4 text-3xl font-bold text-proj-bg"
        >
          การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่… / Connection lost — reconnecting…
        </p>
      )}

      <section className="rounded-3xl bg-proj-surface p-8">
        <div className="mb-4 flex items-end justify-between gap-6">
          <span className="text-4xl font-bold">
            รอบ {snapshot.raid.currentRound} / {BALANCE.RAID_ROUNDS} · {snapshot.participantCount} คน
          </span>
          {showTimer && (
            <span
              role="timer"
              aria-live="off"
              className={`font-tabular text-6xl font-bold ${
                roundSecondsLeft <= 5 ? "text-proj-boss" : "text-proj-text"
              }`}
            >
              {roundSecondsLeft}s
            </span>
          )}
          {hasHp && (
            <span className="font-tabular text-6xl font-bold text-proj-boss">
              {snapshot.raid.currentHp} / {snapshot.raid.maxHp} HP
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-label="Boss HP"
          aria-valuemin={0}
          aria-valuemax={snapshot.raid.maxHp}
          aria-valuenow={snapshot.raid.currentHp}
          className="h-12 w-full overflow-hidden rounded-full bg-proj-bg"
        >
          <div
            className="h-full bg-proj-boss transition-[width] duration-500"
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </section>

      <footer className="flex flex-1 items-center rounded-3xl bg-proj-surface p-8">
        {snapshot.raid.status === "PAUSED_WORSHIP" ? (
          <p className="w-full text-center text-5xl font-bold leading-relaxed text-proj-gold">
            กำลังนมัสการ — พักเกมชั่วคราว
            <span className="block text-3xl text-proj-text/80">Worship in Progress — Raid Paused</span>
          </p>
        ) : snapshot.raid.status === "ENDED" ? (
          <p className="w-full text-center text-5xl font-bold leading-relaxed text-proj-gold">
            จบการต่อสู้ Raid แล้ว!
            <span className="block text-3xl text-proj-text/80">
              Raid Complete — Great Teamwork!
            </span>
          </p>
        ) : snapshot.currentQuestion ? (
          <p className="w-full text-5xl font-bold leading-relaxed text-proj-text">
            {snapshot.currentQuestion.prompt}
          </p>
        ) : (
          <p className="w-full text-center text-5xl font-bold leading-relaxed text-proj-unity">
            {snapshot.raid.status === "VICTORY"
              ? "ชนะแล้ว! Unity Miracle!"
              : "รอเยาวชนเข้าร่วม…"}
            <span className="block text-3xl text-proj-text/80">
              {snapshot.raid.status === "VICTORY"
                ? "VICTORY! Unity Miracle Achieved!"
                : "Waiting for Youth to Join…"}
            </span>
          </p>
        )}
      </footer>
    </main>
  );
}
