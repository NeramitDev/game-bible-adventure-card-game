"use client";

import { useEffect, useMemo, useState, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMergeSilhouetteHints } from "@/domain/island/engine";
import { mapApiError } from "@/lib/error-messages";
import { GameAsset } from "@/components/shared/GameAsset";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { SabbathRestModal } from "@/components/shared/SabbathRestModal";
import { FirstTimeTutorialModal } from "@/components/shared/FirstTimeTutorialModal";
import { BottomNav } from "@/components/shared/BottomNav";
import { HexIslandMap } from "./HexIslandMap";
import { MergeSilhouetteTooltip } from "./MergeSilhouetteTooltip";
import { MascotBuilders } from "./MascotBuilders";
import { tileName } from "./tile-labels";
import type {
  BasicTileType,
  BiblePack,
  BibleVersionCode,
  HexCoord,
  IslandTileState,
  Locale,
  LocalizedText,
  MergeHint,
  SanctuaryWindowStatus,
  UserRole,
} from "@/domain/shared/types";

const BASIC_TILES: Array<{ id: BasicTileType; label: LocalizedText }> = [
  { id: "prayer_tent", label: { th: "เต็นท์อธิษฐาน", en: "Prayer Tent" } },
  { id: "worship_camp", label: { th: "ค่ายนมัสการ", en: "Worship Camp" } },
  { id: "word_scroll", label: { th: "ม้วนพระคัมภีร์", en: "Word Scroll" } },
  { id: "fellowship_fire", label: { th: "กองไฟสามัคคีธรรม", en: "Fellowship Fire" } },
  { id: "water_dam", label: { th: "เขื่อนน้ำใส", en: "Water Dam" } },
  { id: "garden_plot", label: { th: "สวนผักแบ่งปัน", en: "Garden Plot" } },
];

export interface SerializableIslandSnapshot {
  islandId: string;
  churchId: string;
  weekKey: string;
  wellbeingScore: number;
  xp: number;
  tiles: IslandTileState[];
  mergeHints: MergeHint[];
  userWeeklyPlacementsUsed: number;
  userWeeklyPlacementsRemaining: number;
  isSabbathRest: boolean;
  sanctuaryWindow: {
    status: SanctuaryWindowStatus;
    activeLabel: LocalizedText | null;
    nextOpenAtUtc: string | null;
  };
}

export interface HomeHubClientProps {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  role: UserRole;
  initialSnapshot: SerializableIslandSnapshot;
}

export function HomeHubClient({
  initialLocale,
  initialBibleVersion,
  initialLampOil,
  hasSwordCarrier,
  role,
  initialSnapshot,
}: HomeHubClientProps): ReactElement {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [snapshot, setSnapshot] =
    useState<SerializableIslandSnapshot>(initialSnapshot);
  const [tileInHand, setTileInHand] = useState<BasicTileType>("prayer_tent");
  const [selectedCoord, setSelectedCoord] = useState<HexCoord | null>(null);
  const [placing, setPlacing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "error" | "success"; text: string } | null>(
    null,
  );
  const [connectionLost, setConnectionLost] = useState(false);
  const [sabbathOpen, setSabbathOpen] = useState(
    initialLampOil === 0 || initialSnapshot.isSabbathRest,
  );
  const [tutorialActive, setTutorialActive] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem("ba_tutorial_dismissed_v1")) {
        setTutorialActive(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const isWorshipLocked = snapshot.sanctuaryWindow.status === "WORSHIP_LOCK";
  const isSabbathRest = initialLampOil === 0 || snapshot.isSabbathRest;

  const activeHints = useMemo(
    () => getMergeSilhouetteHints(snapshot.tiles, tileInHand),
    [snapshot.tiles, tileInHand],
  );

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const source = new EventSource("/api/island/events");
    const onSnapshot = (evt: MessageEvent) => {
      try {
        const next = JSON.parse(evt.data) as SerializableIslandSnapshot;
        if (next && Array.isArray(next.tiles)) {
          setSnapshot(next);
        }
      } catch {
        // ignore malformed SSE frame
      }
    };
    const onUpdate = () => {
      void fetch("/api/island")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: SerializableIslandSnapshot | null) => {
          if (data && Array.isArray(data.tiles)) {
            setSnapshot(data);
          }
        })
        .catch(() => {});
    };

    source.onopen = () => setConnectionLost(false);
    source.onerror = () => setConnectionLost(true);
    source.addEventListener("snapshot", onSnapshot as EventListener);
    source.addEventListener("island_update", onUpdate);
    return () => {
      source.close();
    };
  }, []);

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

  async function handlePlaceTile(): Promise<void> {
    if (!selectedCoord) return;
    setFeedback(null);
    setPlacing(true);
    try {
      const res = await fetch("/api/island/place", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: selectedCoord.q,
          r: selectedCoord.r,
          tileType: tileInHand,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
        snapshot?: SerializableIslandSnapshot;
        placement?: { mergedLandmark: string | null; unityHaloGranted: boolean };
      };
      if (!res.ok || !body.snapshot) {
        setFeedback({
          kind: "error",
          text: mapApiError(
            body.code,
            locale,
            "วางไทล์ไม่สำเร็จ ลองอีกครั้ง",
            "Could not place the tile. Please try again.",
          ),
        });
        return;
      }
      setSnapshot(body.snapshot);
      setSelectedCoord(null);
      if (body.placement?.mergedLandmark) {
        const landmark = tileName(body.placement.mergedLandmark, locale);
        setFeedback({
          kind: "success",
          text:
            locale === "en"
              ? `Merged into ${landmark}!${body.placement.unityHaloGranted ? " (Unity Halo +50%)" : ""}`
              : `รวมสำเร็จเป็น ${landmark}!${body.placement.unityHaloGranted ? " (Unity Halo +50%)" : ""}`,
        });
      } else {
        setFeedback({
          kind: "success",
          text: locale === "en" ? "Tile placed on Church Island!" : "วางไทล์บนเกาะเรียบร้อย!",
        });
      }
    } catch {
      setFeedback({
        kind: "error",
        text:
          locale === "en"
            ? "Network error while placing tile. Please retry."
            : "เชื่อมต่อไม่สำเร็จขณะวางไทล์ กรุณาลองใหม่",
      });
    } finally {
      setPlacing(false);
    }
  }

  const th = locale === "th";
  const occupiedTile =
    selectedCoord !== null
      ? snapshot.tiles.find((t) => t.q === selectedCoord.q && t.r === selectedCoord.r)
      : undefined;
  const occupiedSelected = Boolean(occupiedTile);
  const noPlacementsLeft = snapshot.userWeeklyPlacementsRemaining <= 0;
  const wellbeingPct = Math.min(100, Math.max(0, snapshot.wellbeingScore));

  return (
    <div className="min-h-screen bg-parchment pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <SanctuaryBanner
        lampOil={initialLampOil}
        windowStatus={snapshot.sanctuaryWindow.status}
        locale={locale}
        onLocaleChange={(n) => void handleLocaleChange(n)}
        bibleVersion={bibleVersion}
        onBiblePackChange={handlePackChange}
        hasSwordCarrier={hasSwordCarrier}
      />

      <FirstTimeTutorialModal
        locale={locale}
        onDismiss={() => setTutorialActive(false)}
      />
      <SabbathRestModal
        open={sabbathOpen && !tutorialActive}
        locale={locale}
        onClose={() => setSabbathOpen(false)}
        onOpenSparring={() => {
          setSabbathOpen(false);
          router.push("/arena");
        }}
      />

      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-wood bg-card p-4">
          <div className="min-w-0 flex-1">
            <h1 className="thai-title-safe text-xl font-bold text-ink">
              {th ? "เกาะสามัคคีธรรม (37 ช่อง)" : "Shared Church Island"}
            </h1>
            <div className="mt-1 max-w-xs">
              <div className="flex items-center justify-between text-sm font-semibold text-ink">
                <span>{th ? "ความสุขเกาะ" : "Wellbeing"}</span>
                <span className="tabular-nums">{snapshot.wellbeingScore}/100</span>
              </div>
              <div
                role="progressbar"
                aria-label={th ? "ความสุขเกาะ" : "Island wellbeing"}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={snapshot.wellbeingScore}
                className="mt-0.5 h-2.5 w-full overflow-hidden rounded-full bg-warm"
              >
                <div className="h-full bg-emerald transition-[width] duration-300" style={{ width: `${wellbeingPct}%` }} />
              </div>
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {th
                ? `XP ${snapshot.xp} · เหลือวางอีก ${snapshot.userWeeklyPlacementsRemaining}/2 ชิ้นสัปดาห์นี้`
                : `XP ${snapshot.xp} · ${snapshot.userWeeklyPlacementsRemaining}/2 tiles left this week`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/checkin"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald bg-emerald/10 px-3.5 py-2 text-sm font-semibold text-emerald"
            >
              {locale === "en" ? "Church Check-in & Elder QR" : "เช็คอินโบสถ์ & QR ผู้ใหญ่"}
            </Link>
            {role === "LEADER" && (
              <Link
                href="/leader"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-sky bg-sky/10 px-3.5 py-2 text-sm font-semibold text-sky"
              >
                {locale === "en" ? "Leader Panel" : "แผงควบคุมพี่เลี้ยง"}
              </Link>
            )}
          </div>
        </div>

        {connectionLost && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-xl border border-gold bg-amber/50 px-3.5 py-2 text-sm font-semibold text-ink"
          >
            {th
              ? "การเชื่อมต่อเกาะขาดชั่วคราว กำลังเชื่อมต่อใหม่…"
              : "Island connection dropped — reconnecting…"}
          </p>
        )}

        {isWorshipLocked ? (
          <WorshipLockScreen
            locale={locale}
            activeLabel={snapshot.sanctuaryWindow.activeLabel?.[locale] ?? null}
          />
        ) : (
          <>
            <section className="rounded-2xl border border-wood bg-card p-3.5">
              <p className="mb-2 text-sm font-semibold text-ink">
                {locale === "en"
                  ? "1) Pick a Basic Tile to see dashed gold Merge Silhouettes:"
                  : "1) เลือกไทล์เพื่อดูกรอบ Merge สีทองบนเกาะ:"}
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {BASIC_TILES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={tileInHand === item.id}
                    onClick={() => setTileInHand(item.id)}
                    className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-xs font-semibold transition-colors ${
                      tileInHand === item.id
                        ? "border-2 border-gold bg-amber/40 text-ink"
                        : "border-wood bg-parchment text-ink-muted hover:text-ink"
                    }`}
                  >
                    <span className="h-8 w-8">
                      <GameAsset
                        slot="tiles"
                        id={item.id}
                        alt={item.label[locale]}
                      />
                    </span>
                    <span className="leading-tight">{item.label[locale]}</span>
                  </button>
                ))}
              </div>
            </section>

            <p className="-mb-2 text-sm font-semibold text-ink">
              {th
                ? "2) แตะช่องบนเกาะที่ต้องการวางไทล์ (ช่องที่มี ★ จะรวมเป็นอาคารพิเศษ)"
                : "2) Tap a hex to place your tile (★ hexes can merge into a landmark)"}
            </p>
            <HexIslandMap
              tiles={snapshot.tiles}
              mergeHints={activeHints}
              tileInHand={tileInHand}
              selectedCoord={selectedCoord}
              onSelectHex={setSelectedCoord}
              locale={locale}
            />

            <MergeSilhouetteTooltip
              hints={activeHints}
              locale={locale}
              selectedCoord={selectedCoord}
            />

            {selectedCoord && !occupiedSelected && (
              <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald bg-card p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-ink">
                    {th
                      ? `วาง ${tileName(tileInHand, locale)} ที่ช่อง (${selectedCoord.q}, ${selectedCoord.r})`
                      : `Place ${tileName(tileInHand, locale)} at (${selectedCoord.q}, ${selectedCoord.r})`}
                  </p>
                  {noPlacementsLeft && (
                    <p className="text-sm font-semibold text-coral">
                      {th ? "สัปดาห์นี้วางครบ 2 ชิ้นแล้ว รอสัปดาห์หน้า" : "You've placed all 2 tiles this week — back next week."}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={placing || noPlacementsLeft}
                  onClick={() => void handlePlaceTile()}
                  className="min-h-[48px] rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
                >
                  {locale === "en" ? "Place Tile" : "วางไทล์"}
                </button>
              </div>
            )}

            {occupiedTile && (
              <p className="rounded-2xl border border-wood bg-card p-3.5 text-base text-ink">
                {th
                  ? `ช่องนี้มี ${tileName(occupiedTile.tileType, locale)} อยู่แล้ว เลือกช่องว่างเพื่อวางไทล์`
                  : `${tileName(occupiedTile.tileType, locale)} is already here — pick an empty hex to place a tile.`}
              </p>
            )}

            {feedback && (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={`rounded-xl border px-3.5 py-2 text-sm font-semibold ${
                  feedback.kind === "error"
                    ? "border-coral bg-coral/10 text-coral"
                    : "border-emerald bg-emerald/10 text-emerald"
                }`}
              >
                {feedback.text}
              </p>
            )}
          </>
        )}

        <MascotBuilders isSabbathRest={isSabbathRest} locale={locale} />
      </main>

      <BottomNav locale={locale} />
    </div>
  );
}
