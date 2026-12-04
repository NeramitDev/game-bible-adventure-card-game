"use client";

import type { ReactElement } from "react";
import relicsCatalog from "@/content/relics.json";
import { GameAsset } from "@/components/shared/GameAsset";
import type {
  Locale,
  PlayerSide,
  RelicId,
  TurnRelicAward,
} from "@/domain/shared/types";

function awardLabel(
  awardedTo: TurnRelicAward,
  actorSide: PlayerSide | null | undefined,
  th: boolean,
): string | null {
  if (awardedTo === "NONE") return null;
  if (awardedTo === "TIE_BLESSING") return th ? "ได้ทั้งคู่" : "Both of you";
  if (!actorSide) return awardedTo;
  return awardedTo === actorSide ? (th ? "คุณได้รับ" : "You") : th ? "คู่ต่อสู้ได้รับ" : "Opponent";
}

export function TurnRelicBanner({
  relicId,
  awardedTo,
  actorSide,
  locale,
}: {
  relicId: RelicId | null;
  awardedTo: TurnRelicAward | null;
  actorSide?: PlayerSide | null;
  locale: Locale;
}): ReactElement | null {
  if (!relicId) return null;
  const relic = relicsCatalog.find((r) => r.id === relicId);
  if (!relic) return null;
  const th = locale === "th";
  const badge = awardedTo ? awardLabel(awardedTo, actorSide, th) : null;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gold bg-amber/35 p-3">
      <div className="h-11 w-11 shrink-0">
        <GameAsset slot="relics" id={relic.id} alt={relic.name[locale]} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">
          {th ? "Relic ประจำเทิร์น:" : "Turn Relic:"} {relic.name[locale]}
        </p>
        <p className="text-sm text-ink-muted">{relic.effectDesc[locale]}</p>
      </div>
      {badge && (
        <span className="shrink-0 rounded-xl bg-emerald px-2.5 py-1 text-sm font-bold text-white">
          {badge}
        </span>
      )}
    </div>
  );
}
