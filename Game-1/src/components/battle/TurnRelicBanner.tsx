"use client";

import type { ReactElement } from "react";
import relicsCatalog from "@/content/relics.json";
import { GameAsset } from "@/components/shared/GameAsset";
import type { Locale, RelicId, TurnRelicAward } from "@/domain/shared/types";

export function TurnRelicBanner({
  relicId,
  awardedTo,
  locale,
}: {
  relicId: RelicId | null;
  awardedTo: TurnRelicAward | null;
  locale: Locale;
}): ReactElement | null {
  if (!relicId) return null;
  const relic = relicsCatalog.find((r) => r.id === relicId);
  if (!relic) return null;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gold bg-amber/35 p-3">
      <div className="h-11 w-11 shrink-0">
        <GameAsset slot="relics" id={relic.id} alt={relic.name[locale]} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-ink">
          {locale === "en" ? "Turn Relic:" : "Relic ประจำเทิร์น:"} {relic.name[locale]}
        </p>
        <p className="text-xs text-ink-muted">{relic.effectDesc[locale]}</p>
      </div>
      {awardedTo && awardedTo !== "NONE" && (
        <span className="rounded-xl bg-emerald px-2.5 py-1 text-xs font-bold text-white">
          {awardedTo}
        </span>
      )}
    </div>
  );
}
