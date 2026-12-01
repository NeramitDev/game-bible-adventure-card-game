"use client";

import { useEffect, useState, type ReactElement } from "react";
import { useRouter } from "next/navigation";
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

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const src = new EventSource(`/api/battles/${snapshot.matchId}/events`);
    const refreshSnapshot = () => {
      void fetch(`/api/battles/${snapshot.matchId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((next: SerializableBattleSnapshot | null) => {
          if (next?.matchId) setSnapshot(next);
        })
        .catch(() => {});
    };

    src.addEventListener("snapshot", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as SerializableBattleSnapshot;
        if (parsed?.matchId) setSnapshot(parsed);
      } catch {
        // ignore
      }
    });
    src.addEventListener("battle_update", refreshSnapshot);
    src.addEventListener("battle_abandoned", refreshSnapshot);

    return () => {
      src.close();
    };
  }, [snapshot.matchId]);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    await fetch("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLocale: next }),
    }).catch(() => {});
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
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Failed to submit answer");
        if (res.status === 423) {
          const fresh = await fetch(`/api/battles/${snapshot.matchId}`);
          if (fresh.ok) {
            setSnapshot((await fresh.json()) as SerializableBattleSnapshot);
          }
        }
        return;
      }
      setSnapshot(body);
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
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Action failed");
        return;
      }
      setSnapshot(body);
    } finally {
      setBusy(false);
    }
  }

  async function handleAbandonWorship(): Promise<void> {
    setBusy(true);
    try {
      const res = await fetch(`/api/battles/${snapshot.matchId}/abandon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (res.ok) {
        router.push("/arena");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const actorSide = snapshot.actorSide ?? "P1";
  const lane =
    actorSide === "P2" && snapshot.state.players.P2
      ? snapshot.state.players.P2
      : snapshot.state.players.P1;
  const oppLane =
    actorSide === "P1" ? snapshot.state.players.P2 : snapshot.state.players.P1;
  const boss =
    bossesCatalog.find((b) => b.id === snapshot.state.bossId) ?? bossesCatalog[0]!;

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

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-wood bg-card p-3.5">
          <div>
            <p className="font-tabular text-xs font-bold text-ink-muted">
              Turn {snapshot.turn}/{BALANCE.MAX_TURNS} · {snapshot.mode}
              {snapshot.roomCode ? ` · Room ${snapshot.roomCode}` : ""}
            </p>
            <h1 className="thai-title-safe text-lg font-bold text-ink">
              {boss.name[locale]}
            </h1>
          </div>
          <div className="text-right">
            <span className="font-tabular rounded-xl bg-coral px-3 py-1 text-sm font-bold text-white">
              Boss HP {lane.bossHp}/{lane.bossMaxHp}
            </span>
            {oppLane && (
              <p className="font-tabular mt-1 text-[11px] font-semibold text-ink-muted">
                Ally Boss HP: {oppLane.bossHp}/{oppLane.bossMaxHp}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="h-28 overflow-hidden rounded-2xl border border-wood bg-card p-2">
            <GameAsset
              slot="bosses"
              id={boss.id}
              alt={boss.name[locale]}
            />
          </div>
          <div className="flex flex-col justify-center gap-1 rounded-2xl border border-wood bg-warm/60 p-3">
            <p className="text-xs font-semibold text-ink">{boss.mechanicDesc[locale]}</p>
            <p className="font-tabular text-xs text-coral font-bold">
              Taunt Barriers: {lane.bossBarriers.length}
              {lane.bossShield > 0 ? ` · Boss Shield: ${lane.bossShield}` : ""}
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 px-3.5 py-2 text-sm font-semibold text-coral">
            {error}
          </p>
        )}

        {snapshot.status === "PAUSED_WORSHIP" ||
        snapshot.sanctuaryWindow.status === "WORSHIP_LOCK" ? (
          <WorshipLockScreen
            locale={locale}
            activeLabel={snapshot.sanctuaryWindow.activeLabel?.[locale] ?? null}
            onAbandonMatch={() => void handleAbandonWorship()}
          />
        ) : snapshot.state.phase === "FINISHED" ? (
          <PostMatchStudyList
            winnerSide={snapshot.state.winnerSide}
            actorSide={snapshot.actorSide}
            missedRefs={lane.missedReferences}
            biblePack={pack}
            locale={locale}
          />
        ) : snapshot.state.phase === "QUIZ_CLASH" ? (
          lane.lastQuizResult !== null ? (
            <div className="rounded-2xl border border-emerald bg-card p-5 text-center text-sm font-semibold text-ink">
              {locale === "en"
                ? "Quiz answered! Waiting for opponent..."
                : "ส่งคำตอบแล้ว! รอเพื่อนอีกฝั่งสักครู่..."}
            </div>
          ) : snapshot.currentQuestion ? (
            <QuizClashPanel
              question={snapshot.currentQuestion}
              combo={lane.combo}
              locale={locale}
              disabled={busy}
              onAnswer={(idx) => void postAnswer(idx)}
            />
          ) : null
        ) : (
          <>
            <TurnRelicBanner
              relicId={snapshot.state.currentRelic}
              awardedTo={snapshot.state.relicAwardedTo}
              locale={locale}
            />

            <section className="rounded-2xl border border-wood bg-card p-3.5">
              <p className="mb-2 text-xs font-bold text-ink-muted">
                {locale === "en"
                  ? `Friendly Board (${lane.board.length}/${BALANCE.MAX_BOARD_SLOTS})`
                  : `กระดานฝ่ายเรา (${lane.board.length}/${BALANCE.MAX_BOARD_SLOTS})`}
              </p>
              {lane.board.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  {locale === "en"
                    ? "Play cards from your hand below — no summoning sickness!"
                    : "ลงการ์ดจากมือด้านล่างได้เลย โจมตีได้ทันทีในเทิร์นนี้!"}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {lane.board.map((unit) => (
                    <div
                      key={unit.instanceId}
                      className="rounded-xl border border-gold bg-parchment px-3 py-2 text-xs font-bold text-ink"
                    >
                      {unit.name[locale]} · {unit.atk + unit.tempAtkBonus}/{unit.hp}
                      {unit.hasShield ? " [Shield]" : ""}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-wood bg-card p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink-muted">
                  {locale === "en" ? "Your Hand" : "การ์ดบนมือ"}
                </p>
                <button
                  type="button"
                  disabled={busy || lane.readyForCombat}
                  onClick={() => void postAction({ type: "READY_PHASE" })}
                  className="min-h-[48px] rounded-xl bg-emerald px-5 py-2 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50"
                >
                  {lane.readyForCombat
                    ? locale === "en"
                      ? "Ready..."
                      : "พร้อมแล้ว..."
                    : locale === "en"
                      ? "End Turn & Strike Boss"
                      : "จบเทิร์นและโจมตีบอส"}
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-2">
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
                      biblePack={pack}
                      locale={locale}
                      canPlay={canPlay}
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
