import type { ReactElement } from "react";

const TILE_COLORS: Record<string, { fill: string; roof: string }> = {
  sanctuary_spring: { fill: "#E5EFFA", roof: "#2B6CB0" },
  prayer_tent: { fill: "#F4E3B8", roof: "#D99B26" },
  worship_camp: { fill: "#FCEAE6", roof: "#C84B31" },
  word_scroll: { fill: "#FFFDF8", roof: "#2B6CB0" },
  fellowship_fire: { fill: "#F4E3B8", roof: "#C84B31" },
  water_dam: { fill: "#E5EFFA", roof: "#2B6CB0" },
  garden_plot: { fill: "#E3F2EC", roof: "#2E7D5B" },
  upper_room: { fill: "#F4E3B8", roof: "#D99B26" },
  lighthouse_tower: { fill: "#E5EFFA", roof: "#D99B26" },
  agape_feast_hall: { fill: "#F4E3B8", roof: "#C84B31" },
  youth_cell_hub: { fill: "#E3F2EC", roof: "#2B6CB0" },
  sanctuary_amphitheater: { fill: "#F4E3B8", roof: "#2E7D5B" },
};

export function TilePlaceholderSvg({
  id,
  alt,
  className = "w-full h-full",
}: {
  id: string;
  variant?: string;
  alt?: string;
  className?: string;
}): ReactElement {
  const c = TILE_COLORS[id] ?? TILE_COLORS.prayer_tent!;

  return (
    <svg
      viewBox="0 0 120 104"
      className={className}
      role="img"
      aria-label={alt || `Tile ${id}`}
    >
      <polygon
        points="60,4 112,28 112,76 60,100 8,76 8,28"
        fill={c.fill}
        stroke="#2B2118"
        strokeWidth="3"
      />
      {id === "sanctuary_spring" || id === "water_dam" ? (
        <g stroke="#2B2118" strokeWidth="2.5">
          <ellipse cx="60" cy="58" rx="28" ry="16" fill={c.roof} />
          <path d="M44 56 Q60 44 76 56" fill="none" stroke="#FFFDF8" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <g stroke="#2B2118" strokeWidth="2.5">
          <polygon points="34,54 60,30 86,54" fill={c.roof} />
          <rect x="40" y="54" width="40" height="22" rx="4" fill="#FFFDF8" />
        </g>
      )}
    </svg>
  );
}
