"use client";

import { useEffect, useState, type ReactElement } from "react";
import { BALANCE } from "@/content/balance";
import type { SerializableRaidSnapshot } from "./RaidClient";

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

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const src = new EventSource(
      `/api/raids/${raidId}/events?projectorToken=${encodeURIComponent(projectorToken)}`,
    );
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
        const data = JSON.parse((evt as MessageEvent).data) as {
          snapshot?: SerializableRaidSnapshot;
        };
        if (data?.snapshot) setSnapshot(data.snapshot);
      } catch {
        // ignore
      }
    });
    return () => {
      src.close();
    };
  }, [raidId, projectorToken]);

  const hpPct =
    snapshot.raid.maxHp > 0
      ? Math.max(0, Math.round((snapshot.raid.currentHp / snapshot.raid.maxHp) * 100))
      : 0;

  return (
    <main className="flex min-h-screen flex-col justify-between bg-proj-bg p-8 text-proj-text">
      <header className="flex items-center justify-between rounded-2xl bg-proj-surface px-8 py-6">
        <div>
          <p className="text-2xl font-semibold text-proj-gold">
            Sunday Live Boss Raid
          </p>
          <h1 className="text-5xl font-bold tracking-tight">
            {snapshot.raid.bossId}
          </h1>
        </div>
        <div className="text-right">
          <p className="text-2xl text-proj-text/80">ROOM CODE</p>
          <p className="font-tabular text-6xl font-bold text-proj-gold">
            {snapshot.raid.roomCode}
          </p>
        </div>
      </header>

      <section className="my-6 rounded-3xl bg-proj-surface p-8">
        <div className="mb-4 flex items-end justify-between">
          <span className="text-3xl font-bold">
            Round {snapshot.raid.currentRound} / {BALANCE.RAID_ROUNDS} · {snapshot.participantCount} Youth
          </span>
          <span className="font-tabular text-6xl font-bold text-proj-boss">
            {snapshot.raid.currentHp} / {snapshot.raid.maxHp} HP
          </span>
        </div>
        <div className="h-10 w-full overflow-hidden rounded-full bg-proj-bg">
          <div
            className="h-full bg-proj-boss transition-all"
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </section>

      <footer className="rounded-3xl bg-proj-surface p-8">
        {snapshot.raid.status === "PAUSED_WORSHIP" ? (
          <p className="text-center text-5xl font-bold text-proj-gold">
            Worship in Progress — Raid Paused
          </p>
        ) : snapshot.currentQuestion ? (
          <p className="text-4xl font-bold leading-snug text-proj-text">
            {snapshot.currentQuestion.prompt}
          </p>
        ) : (
          <p className="text-center text-4xl font-bold text-proj-unity">
            {snapshot.raid.status === "VICTORY"
              ? "VICTORY! Unity Miracle Achieved!"
              : "Waiting for Youth to Join..."}
          </p>
        )}
      </footer>
    </main>
  );
}
