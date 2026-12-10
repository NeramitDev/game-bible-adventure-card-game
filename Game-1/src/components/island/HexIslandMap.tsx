"use client";

import type { ReactElement } from "react";
import { allValidIslandCoords } from "@/domain/island/engine";
import type {
  BasicTileType,
  HexCoord,
  IslandTileState,
  Locale,
  MergeHint,
} from "@/domain/shared/types";
import { SHORT_TILE_LABELS, tileName } from "./tile-labels";

const HEX_SIZE = 38;
const DRAW_RADIUS = 34;

function axialToPixel(q: number, r: number): { x: number; y: number } {
  const x = HEX_SIZE * Math.sqrt(3) * (q + r / 2);
  const y = HEX_SIZE * 1.5 * r;
  return { x, y };
}

function hexPolygonPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return pts.join(" ");
}

const ALL_COORDS = allValidIslandCoords();

export function HexIslandMap({
  tiles,
  mergeHints,
  tileInHand,
  selectedCoord,
  onSelectHex,
  locale,
}: {
  tiles: readonly IslandTileState[];
  mergeHints: readonly MergeHint[];
  tileInHand: BasicTileType | null;
  selectedCoord: HexCoord | null;
  onSelectHex: (coord: HexCoord) => void;
  locale: Locale;
}): ReactElement {
  const tileMap = new Map<string, IslandTileState>();
  for (const t of tiles) {
    tileMap.set(`${t.q},${t.r}`, t);
  }

  const hintByCoord = new Map<string, MergeHint>();
  for (const h of mergeHints) {
    if (tileInHand && h.missingTile !== tileInHand) continue;
    const key = `${h.q},${h.r}`;
    if (!hintByCoord.has(key)) {
      hintByCoord.set(key, h);
    }
  }

  return (
    <div className="rounded-2xl border-2 border-wood bg-card p-3">
      <div className="overflow-x-auto pb-1">
        <svg
          viewBox="-232 -212 464 424"
          className="mx-auto w-full min-w-[440px] max-w-[480px] select-none"
          role="group"
          aria-label={
          locale === "en" ? "37-Hex Church Island Map" : "แผนที่เกาะคริสตจักร 37 ช่อง"
        }
      >
        {ALL_COORDS.map((coord) => {
          const isCenter = coord.q === 0 && coord.r === 0;
          const key = `${coord.q},${coord.r}`;
          const tile = tileMap.get(key);
          const hint = hintByCoord.get(key);
          const isSelected =
            selectedCoord !== null &&
            selectedCoord.q === coord.q &&
            selectedCoord.r === coord.r;
          const { x, y } = axialToPixel(coord.q, coord.r);

          // Colours come from the design tokens in globals.css (never hard-coded hex).
          let fill = "var(--color-warm)";
          let fillOpacity = 1;
          let stroke = "var(--color-wood)";
          let strokeWidth = 2;
          let dash: string | undefined;

          if (isCenter) {
            fill = "var(--color-sky)";
            fillOpacity = 0.18;
            stroke = "var(--color-sky)";
            strokeWidth = 3;
          } else if (tile) {
            fill = tile.isMerged ? "var(--color-amber)" : "var(--color-card)";
            stroke = tile.isUnityHalo ? "var(--color-gold)" : "var(--color-ink)";
            strokeWidth = tile.isUnityHalo ? 3.5 : 2;
          } else if (hint) {
            fill = "var(--color-parchment)";
            stroke = "var(--color-gold)";
            strokeWidth = 2.5;
            dash = "6 4";
          }

          if (isSelected && !isCenter) {
            stroke = "var(--color-emerald)";
            strokeWidth = 4;
            dash = undefined;
          }

          const th = locale === "th";
          const cellName = isCenter
            ? th ? "น้ำพุแห่งสถานนมัสการ" : "Sanctuary Spring"
            : tile
              ? tileName(tile.tileType, locale)
              : hint
                ? `${th ? "คำใบ้รวมเป็น" : "Merge hint"} ${tileName(hint.targetLandmark, locale)}`
                : th ? "ช่องว่าง" : "Empty";

          return (
            <g
              key={key}
              data-testid={`hex-${coord.q}-${coord.r}`}
              data-merge-hint={hint?.targetLandmark ?? undefined}
              role={isCenter ? undefined : "button"}
              tabIndex={isCenter ? undefined : 0}
              aria-label={`${th ? "ช่อง" : "Hex"} (${coord.q}, ${coord.r}) ${cellName}`}
              aria-pressed={isCenter ? undefined : isSelected}
              onClick={() => {
                if (!isCenter) onSelectHex(coord);
              }}
              onKeyDown={(e) => {
                if (!isCenter && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onSelectHex(coord);
                }
              }}
              className={isCenter ? "cursor-default" : "cursor-pointer"}
            >
              <polygon
                points={hexPolygonPoints(x, y, DRAW_RADIUS)}
                fill={fill}
                fillOpacity={fillOpacity}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
              />
              {tile?.isUnityHalo && (
                <polygon
                  className="halo-pulse"
                  points={hexPolygonPoints(x, y, DRAW_RADIUS - 5)}
                  fill="none"
                  stroke="var(--color-gold)"
                  strokeWidth={2}
                />
              )}
              <text
                x={x}
                y={y + 4.5}
                textAnchor="middle"
                fontSize={tile || isCenter ? 12 : 16}
                fontWeight="700"
                fill={tile || isCenter ? "var(--color-ink)" : "var(--color-ink-muted)"}
                aria-hidden="true"
              >
                {isCenter
                  ? th ? "น้ำพุ" : "Spring"
                  : tile
                    ? (SHORT_TILE_LABELS[tile.tileType]?.[locale] ?? tile.tileType)
                    : hint
                      ? "★"
                      : tileInHand
                        ? "+"
                        : ""}
              </text>
            </g>
          );
        })}
        </svg>
      </div>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-sm text-ink">
        <li className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-gold bg-amber/50 text-xs font-bold text-ink"
          >
            ★
          </span>
          {locale === "th" ? "วางแล้วรวมเป็นอาคารพิเศษได้" : "Placing here can merge"}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 items-center justify-center rounded-md border-2 border-gold bg-card text-xs font-bold text-ink"
          >
            ◇
          </span>
          {locale === "th" ? "กรอบทอง = ช่วยกันสร้าง (Unity Halo)" : "Gold ring = built together (Unity Halo)"}
        </li>
      </ul>
    </div>
  );
}
