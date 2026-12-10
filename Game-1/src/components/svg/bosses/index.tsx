import type { ReactElement } from "react";

const BOSS_PALETTES: Record<string, { bg: string; primary: string; secondary: string }> = {
  goliath_of_doubt: { bg: "#F4ECE6", primary: "#6B5B4B", secondary: "#C84B31" },
  walls_of_fear: { bg: "#F2E8D5", primary: "#8B5E34", secondary: "#DECBB1" },
  storm_of_anxiety: { bg: "#E5EFFA", primary: "#2B6CB0", secondary: "#F5C451" },
  wilderness_fatigue: { bg: "#F4E3B8", primary: "#9C6B3B", secondary: "#D99B26" },
};

export function BossPlaceholderSvg({
  id,
  alt,
  className = "w-full h-full",
}: {
  id: string;
  variant?: string;
  alt?: string;
  className?: string;
}): ReactElement {
  const p = BOSS_PALETTES[id] ?? BOSS_PALETTES.goliath_of_doubt!;

  return (
    <svg
      viewBox="0 0 320 200"
      className={className}
      role="img"
      aria-label={alt || `Boss ${id}`}
    >
      <rect x="4" y="4" width="312" height="192" rx="22" fill={p.bg} stroke="#DECBB1" strokeWidth="4" />
      {id === "walls_of_fear" ? (
        <g stroke="#2B2118" strokeWidth="3">
          <rect x="64" y="54" width="76" height="106" rx="8" fill={p.primary} />
          <rect x="180" y="54" width="76" height="106" rx="8" fill={p.primary} />
          <rect x="82" y="72" width="40" height="22" rx="4" fill={p.secondary} />
          <rect x="198" y="72" width="40" height="22" rx="4" fill={p.secondary} />
        </g>
      ) : id === "storm_of_anxiety" ? (
        <g stroke="#2B2118" strokeWidth="3">
          <path d="M84 110 C60 110, 56 76, 86 74 C96 48, 148 44, 166 66 C192 52, 232 68, 228 96 C252 100, 246 130, 218 130 L92 130 Z" fill={p.primary} />
          <polygon points="154,126 172,126 158,154 172,154 146,180 156,154 142,154" fill={p.secondary} />
        </g>
      ) : (
        <g stroke="#2B2118" strokeWidth="3">
          <path d="M98 168 L112 78 Q160 50 208 78 L222 168 Z" fill={p.primary} />
          <circle cx="160" cy="68" r="24" fill={p.secondary} />
          <line x1="148" y1="64" x2="156" y2="68" strokeLinecap="round" />
          <line x1="172" y1="64" x2="164" y2="68" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
