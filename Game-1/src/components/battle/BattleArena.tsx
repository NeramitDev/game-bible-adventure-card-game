"use client";

import { useCallback, useEffect, useState, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mapApiError } from "@/lib/error-messages";
import bossesCatalog from "@/content/bosses.json";
import cardsCatalog from "@/content/cards.json";
import { BALANCE } from "@/content/balance";
import { GameAsset } from "@/components/shared/GameAsset";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { QuizClashPanel } from "./QuizClashPanel";
import { TurnRelicBanner } from "./TurnRelicBanner";
import { HeroPortrait } from "./HeroPortrait";
import { CardView } from "./CardView";
import { PostMatchStudyList } from "./PostMatchStudyList";
import { QuizResultStrip } from "./QuizResultStrip";
import type {
  BattleMode,
  BattleState,
  BiblePack,
  BibleVersionCode,
  CardId,
  ClientQuestionPayload,
  Locale,
  LocalizedText,
  MatchStatus,
  PlayerSide,
  SanctuaryWindowStatus,
  ScriptureRef,
} from "@/domain/shared/types";

export interface SerializableBattleSnapshot {
  matchId: string;
  churchId: string;
  mode: BattleMode;
  roomCode: string | null;
  version: number;
  status: MatchStatus;
  turn: number;
  actorSide: PlayerSide | null;
  state: Omit<BattleState, "quizQuestions">;
  currentQuestion: ClientQuestionPayload | null;
  postMatchStudyList: Array<{ scriptureRef: ScriptureRef; formattedRef: string }>;
  sanctuaryWindow: {
    status: SanctuaryWindowStatus;
    activeLabel: LocalizedText | null;
    nextOpenAtUtc: string | null;
  };
}

export function BattleArena({
  initialLocale,
  initialBibleVersion,
  initialPack,
  initialLampOil,
  hasSwordCarrier,
  initialSnapshot,
}: {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialPack: BiblePack;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  initialSnapshot: SerializableBattleSnapshot;
}): ReactElement {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [pack, setPack] = useState<BiblePack>(initialPack);
  const [snapshot, setSnapshot] =
    useState<SerializableBattleSnapshot>(initialSnapshot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);

  const refreshSnapshot = useCallback(async () => {
    try {
      const r = await fetch(`/api/battles/${snapshot.matchId}`);
      if (!r.ok) return;
      const next = (await r.json()) as SerializableBattleSnapshot | null;
      if (next?.matchId) setSnapshot(next);
    } catch {
      // ignore transient network errors
    }
  }, [snapshot.matchId]);

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const src = new EventSource(`/api/battles/${snapshot.matchId}/events`);
    const onServerUpdate = () => {
      void refreshSnapshot();
    };

    src.onopen = () => setConnectionLost(false);
    src.onerror = () => setConnectionLost(true); // EventSource auto-reconnects; just tell the player.
    src.addEventListener("snapshot", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as SerializableBattleSnapshot;
        if (parsed?.matchId) setSnapshot(parsed);
      } catch {
        // ignore
      }
    });
    src.addEventListener("battle_update", onServerUpdate);
    src.addEventListener("battle_abandoned", onServerUpdate);

    return () => {
      src.close();
    };
  }, [snapshot.matchId, refreshSnapshot]);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    try {
      const res = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLocale: next }),
      });
      if (res.ok) {
        await refreshSnapshot();
      }
    } catch {
      // ignore transient preference errors
    }
  }

  function handlePackChange(code: BibleVersionCode, nextPack: BiblePack): void {
    setBibleVersion(code);
    setPack(nextPack);
  }

  async function postAnswer(choiceIndex: number): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/battles/${snapshot.matchId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choiceIndex }),
      });
      const body = (await res.json().catch(() => ({}))) as SerializableBattleSnapshot & {
        code?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "ส่งคำตอบไม่สำเร็จ ลองอีกครั้ง",
            "Failed to submit answer. Please try again.",
          ),
        );
        if (res.status === 423) {
          await refreshSnapshot();
        }
        return;
      }
      setSnapshot(body);
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จขณะส่งคำตอบ ลองอีกครั้ง"
          : "Network error while submitting answer. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function postAction(
    payload:
      | { type: "PLAY_CARD"; cardId: CardId }
      | { type: "USE_HERO_POWER" }
      | { type: "TRIGGER_TRANSFORM" }
      | { type: "READY_PHASE" },
  ): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/battles/${snapshot.matchId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as SerializableBattleSnapshot & {
        code?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "ดำเนินการไม่สำเร็จ ลองอีกครั้ง",
            "Action failed. Please try again.",
          ),
        );
        if (res.status === 423) {
          await refreshSnapshot();
        }
        return;
      }
      setSnapshot(body);
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"
          : "Network error while performing action. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAbandonWorship(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/battles/${snapshot.matchId}/abandon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (res.ok) {
        router.push("/arena");
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      setError(
        mapApiError(
          body.code,
          locale,
          "ออกจากแมตช์ไม่สำเร็จ ลองอีกครั้ง",
          "Could not leave the match. Please try again.",
        ),
      );
    } catch {
      setError(
        locale === "th"
          ? "เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่"
          : "Network error while leaving match. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const th = locale === "th";
  const actorSide = snapshot.actorSide ?? "P1";
  const lane =
    actorSide === "P2" && snapshot.state.players.P2
      ? snapshot.state.players.P2
      : snapshot.state.players.P1;
  const oppLane =
    actorSide === "P1" ? snapshot.state.players.P2 : snapshot.state.players.P1;
  const waitingForFriend =
    snapshot.mode !== "PVE" &&
    snapshot.state.players.P2 === null &&
    snapshot.status === "ACTIVE" &&
    snapshot.sanctuaryWindow.status !== "WORSHIP_LOCK";

  useEffect(() => {
    if (
      snapshot.status !== "ACTIVE" ||
      snapshot.state.phase !== "QUIZ_CLASH" ||
      lane.lastQuizResult === null ||
      snapshot.state.phaseDeadlineAtMs === null
    ) {
      return;
    }
    const delayMs = Math.max(150, snapshot.state.phaseDeadlineAtMs - Date.now() + 200);
    const timer = setTimeout(() => {
      void refreshSnapshot();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [
    snapshot.status,
    snapshot.state.phase,
    snapshot.state.phaseDeadlineAtMs,
    lane.lastQuizResult,
    refreshSnapshot,
  ]);
  const boss =
    bossesCatalog.find((b) => b.id === snapshot.state.bossId) ?? bossesCatalog[0]!;
  const bossPct =
    lane.bossMaxHp > 0
      ? Math.min(100, Math.max(0, Math.round((lane.bossHp / lane.bossMaxHp) * 100)))
      : 0;
  const modeLabel: Record<string, string> = th
    ? { PVE: "ลุยบอสเดี่ยว", PVP_SHARED_BOSS: "แข่ง 1v1", SPARRING: "ซ้อมกับเพื่อน" }
    : { PVE: "Solo", PVP_SHARED_BOSS: "1v1 Race", SPARRING: "Sparring" };

  function playDisabledReason(cost: number): string | undefined {
    if (lane.readyForCombat) return th ? "พร้อมแล้ว" : "Ready";
    if (lane.board.length >= BALANCE.MAX_BOARD_SLOTS) return th ? "กระดานเต็ม" : "Board full";
    if (lane.mana < cost) return th ? "มานาไม่พอ" : "Not enough Mana";
    return undefined;
  }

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
        sticky={false}
      />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pb-5">
        <header className="sticky top-0 z-20 -mx-4 border-b border-wood bg-parchment px-4 py-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-muted">
                {th ? "เทิร์น" : "Turn"} {snapshot.turn}/{BALANCE.MAX_TURNS} ·{" "}
                {modeLabel[snapshot.mode] ?? snapshot.mode}
                {snapshot.roomCode && (
                  <>
                    {" · "}
                    {th ? "ห้อง" : "Room"}{" "}
                    <span className="font-tabular">{snapshot.roomCode}</span>
                  </>
                )}
              </p>
              <h1 className="thai-title-safe truncate text-lg font-bold text-ink">
                {boss.name[locale]}
              </h1>
            </div>
            <div className="w-40 shrink-0">
              <p className="text-right text-sm font-bold tabular-nums text-coral">
                {th ? "พลังบอส" : "Boss HP"} {lane.bossHp}/{lane.bossMaxHp}
              </p>
              <div
                role="progressbar"
                aria-label={th ? "พลังชีวิตบอส" : "Boss HP"}
                aria-valuemin={0}
                aria-valuemax={lane.bossMaxHp}
                aria-valuenow={lane.bossHp}
                className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-warm"
              >
                <div
                  className="h-full bg-coral transition-[width] duration-300"
                  style={{ width: `${bossPct}%` }}
                />
              </div>
            </div>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold tabular-nums text-ink">
              {th ? "ฮีโร่ของคุณ" : "Your Hero"}: HP {lane.heroHp}/{lane.heroMaxHp} ·{" "}
              {th ? "มานา" : "Mana"} {lane.mana}/{lane.maxMana}
              {oppLane && (
                <span className="text-ink-muted">
                  {" · "}
                  {th ? "บอสฝั่งเพื่อน" : "Ally boss"} {oppLane.bossHp}/{oppLane.bossMaxHp}
                </span>
              )}
            </p>
            <Link
              href="/arena"
              className="inline-flex min-h-[36px] items-center rounded-lg border border-wood bg-card px-2.5 py-1 text-xs font-semibold text-ink hover:bg-warm"
            >
              {th ? "กลับ Arena" : "Back to Arena"}
            </Link>
          </div>
        </header>

        {connectionLost && (
          <p
            aria-live="polite"
            className="rounded-xl border border-gold bg-amber px-3.5 py-2 text-sm font-semibold text-ink"
          >
            {th ? "การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่…" : "Connection lost — reconnecting…"}
          </p>
        )}

        <div className="grid grid-cols-[96px_1fr] gap-3">
          <div className="h-20 overflow-hidden rounded-2xl border border-wood bg-card p-1.5">
            <GameAsset slot="bosses" id={boss.id} alt={boss.name[locale]} />
          </div>
          <div className="flex flex-col justify-center gap-1 rounded-2xl border border-wood bg-warm/60 p-3">
            <p className="text-sm font-semibold leading-snug text-ink">{boss.mechanicDesc[locale]}</p>
            <p className="text-sm font-bold text-coral">
              {th ? "ตัวขวาง (Taunt)" : "Taunt barriers"}: {lane.bossBarriers.length}
              {lane.bossShield > 0
                ? ` · ${th ? "โล่บอส" : "Boss shield"}: ${lane.bossShield}`
                : ""}
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 px-3.5 py-2 text-sm font-semibold text-coral">
            {error}
          </p>
        )}

        {snapshot.status === "ABANDONED" ? (
          <section className="rounded-2xl border-2 border-wood bg-card p-6 text-center">
            <h2 className="thai-title-safe text-xl font-bold text-ink">
              {th ? "แมตช์นี้ถูกยกเลิกแล้ว" : "Match Ended"}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              {th
                ? "คุณสามารถกลับไปหน้า Arena เพื่อเริ่มแมตช์ใหม่ได้"
                : "You can return to the Arena to start a new match."}
            </p>
            <Link
              href="/arena"
              className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white"
            >
              {th ? "กลับไปหน้า Arena" : "Back to Arena"}
            </Link>
          </section>
        ) : snapshot.status === "PAUSED_WORSHIP" ||
        snapshot.sanctuaryWindow.status === "WORSHIP_LOCK" ? (
          <WorshipLockScreen
            locale={locale}
            activeLabel={snapshot.sanctuaryWindow.activeLabel?.[locale] ?? null}
            onAbandonMatch={() => void handleAbandonWorship()}
            abandonDisabled={busy}
            abandonLabel={
              snapshot.mode === "SPARRING"
                ? th
                  ? "กลับหน้า Arena (โหมดซ้อมไม่ใช้น้ำมัน)"
                  : "Return to Arena (Sparring uses 0 Oil)"
                : undefined
            }
          />
        ) : waitingForFriend ? (
          <section className="rounded-2xl border-2 border-gold bg-card p-6 text-center">
            <h2 className="thai-title-safe text-xl font-bold text-ink">
              {th ? "รอเพื่อนเข้าร่วมห้อง…" : "Waiting for a Friend to Join…"}
            </h2>
            <p className="mt-2 text-base text-ink-muted">
              {th
                ? "แชร์รหัสห้องนี้ให้เพื่อนกรอกที่หน้า Arena เพื่อเริ่มสู้บอสพร้อมกัน"
                : "Share this room code with a friend on the Arena screen to begin together."}
            </p>
            {snapshot.roomCode && (
              <div className="mt-4 flex flex-col items-center gap-3">
                <p className="font-tabular rounded-xl border-2 border-gold bg-amber/30 px-6 py-3 text-3xl font-bold tracking-widest text-ink">
                  {snapshot.roomCode}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (snapshot.roomCode && navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(snapshot.roomCode).then(() => {
                        setCopiedRoomCode(true);
                        setTimeout(() => setCopiedRoomCode(false), 2000);
                      }).catch(() => {});
                    }
                  }}
                  className="min-h-[48px] rounded-xl bg-sky px-5 py-2.5 text-base font-bold text-white hover:opacity-95"
                >
                  {copiedRoomCode
                    ? th
                      ? "คัดลอกรหัสแล้ว!"
                      : "Room Code Copied!"
                    : th
                      ? "คัดลอกรหัสห้อง"
                      : "Copy Room Code"}
                </button>
              </div>
            )}
            <Link
              href="/arena"
              className="mt-4 inline-flex min-h-[48px] items-center rounded-xl border border-wood bg-parchment px-5 py-2.5 text-base font-bold text-ink"
            >
              {th ? "กลับไปหน้า Arena" : "Back to Arena"}
            </Link>
          </section>
        ) : snapshot.state.phase === "FINISHED" ? (
          <PostMatchStudyList
            winnerSide={snapshot.state.winnerSide}
            actorSide={snapshot.actorSide}
            missedRefs={lane.missedReferences}
            biblePack={pack}
            locale={locale}
            totalBossDamage={lane.totalBossDamageDealt}
          />
        ) : snapshot.state.phase === "QUIZ_CLASH" ? (
          lane.lastQuizResult !== null ? (
            <div className="flex flex-col gap-3">
              <QuizResultStrip result={lane.lastQuizResult} biblePack={pack} locale={locale} />
              <p
                role="status"
                className="flex items-center justify-center gap-2 rounded-2xl border border-wood bg-card p-4 text-sm font-semibold text-ink"
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-wood border-t-gold"
                />
                {th ? "รอเพื่อนอีกฝั่งตอบ…" : "Waiting for your opponent…"}
              </p>
            </div>
          ) : snapshot.currentQuestion ? (
            <QuizClashPanel
              question={snapshot.currentQuestion}
              combo={lane.combo}
              locale={locale}
              disabled={busy}
              onAnswer={(idx) => void postAnswer(idx)}
              onTimeout={() => void refreshSnapshot()}
            />
          ) : null
        ) : (
          <>
            {lane.lastQuizResult && (
              <QuizResultStrip result={lane.lastQuizResult} biblePack={pack} locale={locale} />
            )}

            <TurnRelicBanner
              relicId={snapshot.state.currentRelic}
              awardedTo={snapshot.state.relicAwardedTo}
              actorSide={snapshot.actorSide}
              locale={locale}
            />

            <section className="rounded-2xl border border-wood bg-card p-3.5">
              <p className="mb-2 text-sm font-bold text-ink">
                {th ? "กระดานฝ่ายเรา" : "Your board"} ({lane.board.length}/{BALANCE.MAX_BOARD_SLOTS})
              </p>
              {lane.board.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  {th
                    ? "ลงการ์ดจากมือด้านล่างได้เลย โจมตีได้ทันทีในเทิร์นนี้!"
                    : "Play cards from your hand below — no summoning sickness!"}
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {lane.board.map((unit) => (
                    <li
                      key={unit.instanceId}
                      className="flex items-center gap-2 rounded-xl border-2 border-gold bg-parchment px-3 py-2 text-sm font-bold text-ink"
                    >
                      <span>{unit.name[locale]}</span>
                      <span
                        role="img"
                        aria-label={`${th ? "พลังโจมตี" : "Attack"} ${unit.atk + unit.tempAtkBonus}`}
                        className="rounded-md bg-coral px-1.5 text-white tabular-nums"
                      >
                        {unit.atk + unit.tempAtkBonus}
                      </span>
                      <span
                        role="img"
                        aria-label={`${th ? "พลังชีวิต" : "Health"} ${unit.hp}`}
                        className="rounded-md bg-emerald px-1.5 text-white tabular-nums"
                      >
                        {unit.hp}
                      </span>
                      {unit.hasShield && (
                        <span className="rounded-md bg-sky px-1.5 text-white">
                          {th ? "โล่" : "Shield"}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-wood bg-card p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-ink">{th ? "การ์ดบนมือ" : "Your hand"}</p>
                <button
                  type="button"
                  disabled={busy || lane.readyForCombat}
                  onClick={() => void postAction({ type: "READY_PHASE" })}
                  className="min-h-[48px] rounded-xl bg-emerald px-5 py-2 text-base font-bold text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
                >
                  {lane.readyForCombat
                    ? th
                      ? "พร้อมแล้ว…"
                      : "Ready…"
                    : th
                      ? "จบเทิร์นและโจมตีบอส"
                      : "End Turn & Strike Boss"}
                </button>
              </div>
              <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2">
                {lane.hand.map((cardId, idx) => {
                  const catalog = cardsCatalog.find((c) => c.id === cardId);
                  const cost = Math.max(
                    0,
                    (catalog?.cost ?? 9) - lane.nextCardCostDiscount,
                  );
                  const canPlay =
                    !busy &&
                    !lane.readyForCombat &&
                    lane.mana >= cost &&
                    lane.board.length < BALANCE.MAX_BOARD_SLOTS;
                  return (
                    <CardView
                      key={`${cardId}-${idx}`}
                      cardId={cardId}
                      isAwakened={lane.awakenedCardIds.includes(cardId)}
                      effectiveCost={cost}
                      biblePack={pack}
                      locale={locale}
                      canPlay={canPlay}
                      disabledReason={busy ? undefined : playDisabledReason(cost)}
                      onPlay={() =>
                        void postAction({ type: "PLAY_CARD", cardId })
                      }
                    />
                  );
                })}
              </div>
            </section>

            <HeroPortrait
              heroId={lane.heroId}
              heroHp={lane.heroHp}
              heroMaxHp={lane.heroMaxHp}
              heroArmor={lane.heroArmor}
              mana={lane.mana}
              maxMana={lane.maxMana}
              spiritGauge={lane.spiritGauge}
              isTransformed={lane.isTransformed}
              usedHeroPower={lane.usedHeroPowerThisTurn}
              canAct={!busy && !lane.readyForCombat}
              locale={locale}
              onUseHeroPower={() => void postAction({ type: "USE_HERO_POWER" })}
              onTriggerTransform={() =>
                void postAction({ type: "TRIGGER_TRANSFORM" })
              }
            />
          </>
        )}
      </main>
    </div>
  );
}
