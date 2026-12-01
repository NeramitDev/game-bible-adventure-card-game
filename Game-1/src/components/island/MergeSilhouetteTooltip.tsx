"use client";

import type { ReactElement } from "react";
import mergesCatalog from "@/content/merges.json";
import type { Locale, MergeHint, MergeRecipe } from "@/domain/shared/types";
import { GameAsset } from "@/components/shared/GameAsset";

const RECIPES = mergesCatalog as MergeRecipe[];

export function MergeSilhouetteTooltip({
  hints,
  locale,
  selectedCoord,
}: {
  hints: MergeHint[];
  locale: Locale;
  selectedCoord: { q: number; r: number } | null;
}): ReactElement | null {
  if (!selectedCoord || hints.length === 0) return null;

  const coordHints = hints.filter(
    (h) => h.q === selectedCoord.q && h.r === selectedCoord.r,
  );
  if (coordHints.length === 0) return null;

  return (
    <div
      role="region"
      aria-label={locale === "en" ? "Merge preview" : "ตัวอย่างการรวมไทล์"}
      className="rounded-2xl border-2 border-gold bg-amber/40 p-3.5 text-ink"
    >
      <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">
        {locale === "en"
          ? `Merge Preview at (${selectedCoord.q}, ${selectedCoord.r})`
          : `คำใบ้ Merge ที่ช่อง (${selectedCoord.q}, ${selectedCoord.r})`}
      </p>
      <div className="mt-2 flex flex-col gap-2">
        {coordHints.map((hint) => {
          const recipe = RECIPES.find((r) => r.id === hint.targetLandmark);
          if (!recipe) return null;
          return (
            <div
              key={`${hint.targetLandmark}-${hint.missingTile}`}
              className="flex items-center gap-3 rounded-xl border border-wood bg-card p-2.5"
            >
              <div className="h-11 w-11 shrink-0">
                <GameAsset
                  slot="tiles"
                  id={recipe.id}
                  alt={recipe.name[locale]}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="thai-title-safe text-sm font-bold text-ink">
                  {locale === "en" ? "Merge → " : "รวมเป็น → "}
                  {recipe.name[locale]}
                </p>
                <p className="text-xs text-ink-muted">{recipe.effectDesc[locale]}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
