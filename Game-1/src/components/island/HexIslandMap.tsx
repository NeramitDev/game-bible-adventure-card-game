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

const SHORT_LABELS: Record<string, string> = {
  prayer_tent: "Pray",
  worship_camp: "Camp",
  word_scroll: "Word",
  fellowship_fire: "Fire",
  water_dam: "Dam",
  garden_plot: "Farm",
  upper_room: "Upper",
  lighthouse_tower: "Light",
  agape_feast_hall: "Agape",
  youth_cell_hub: "Cell",
  sanctuary_amphitheater: "Hall",
};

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
      <svg
        viewBox="-260 -260 520 520"
        className="mx-auto w-full max-w-[440px] select-none"
        role="img"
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

          let fill = "#F2E8D5";
          let stroke = "#DECBB1";
          let strokeWidth = 2;
          let dash: string | undefined;

          if (isCenter) {
            fill = "#E5EFFA";
            stroke = "#2B6CB0";
            strokeWidth = 3;
          } else if (tile) {
            fill = tile.isMerged ? "#F4E3B8" : "#FFFDF8";
            stroke = tile.isUnityHalo ? "#D99B26" : "#2B2118";
            strokeWidth = tile.isUnityHalo ? 3.5 : 2;
          } else if (hint) {
            fill = "#FAF6EE";
            stroke = "#D99B26";
            strokeWidth = 2.5;
            dash = "6 4";
          }

          if (isSelected && !isCenter) {
            stroke = "#2E7D5B";
            strokeWidth = 3.5;
            dash = undefined;
          }

          return (
            <g
              key={key}
              data-testid={`hex-${coord.q}-${coord.r}`}
              data-merge-hint={hint?.targetLandmark ?? undefined}
              role={isCenter ? undefined : "button"}
              tabIndex={isCenter ? undefined : 0}
              aria-label={`Hex (${coord.q}, ${coord.r})${
                isCenter
                  ? " Sanctuary Spring"
                  : tile
                    ? ` ${tile.tileType}`
                    : hint
                      ? ` Merge hint ${hint.targetLandmark}`
                      : " Empty"
              }`}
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
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
              />
              {tile?.isUnityHalo && (
                <polygon
                  points={hexPolygonPoints(x, y, DRAW_RADIUS - 5)}
                  fill="none"
                  stroke="#D99B26"
                  strokeWidth={1.5}
                />
              )}
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                fontSize={isCenter ? 10 : 9.5}
                fontWeight="700"
                fill="#2B2118"
              >
                {isCenter
                  ? "Spring"
                  : tile
                    ? SHORT_LABELS[tile.tileType] ?? tile.tileType
                    : hint
                      ? "★"
                      : `${coord.q},${coord.r}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
