import type { ReactElement } from "react";

const PALETTES: Record<string, { bg: string; cloak: string; accent: string; emblem: string }> = {
  worshipper: { bg: "#F4E3B8", cloak: "#D99B26", accent: "#FFFDF8", emblem: "harp" },
  intercessor: { bg: "#E3F2EC", cloak: "#2E7D5B", accent: "#F4E3B8", emblem: "shield" },
  messenger: { bg: "#E5EFFA", cloak: "#2B6CB0", accent: "#F5C451", emblem: "scroll" },
  servant_builder: { bg: "#F2E8D5", cloak: "#8B5E34", accent: "#2E7D5B", emblem: "hammer" },
};

export function HeroPlaceholderSvg({
  id,
  variant = "base",
  alt,
  className = "w-full h-full",
}: {
  id: string;
  variant?: string;
  alt?: string;
  className?: string;
}): ReactElement {
  const palette = PALETTES[id] ?? PALETTES.worshipper!;
  const isAwakened = variant === "awakened";

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      role="img"
      aria-label={alt || `Hero ${id}`}
    >
      <rect x="6" y="6" width="188" height="188" rx="32" fill={palette.bg} stroke="#DECBB1" strokeWidth="4" />
      {isAwakened && (
        <circle
          cx="100"
          cy="100"
          r="76"
          fill="none"
          stroke="#D99B26"
          strokeWidth="5"
          strokeDasharray="10 6"
        />
      )}
      <circle cx="100" cy="74" r="30" fill="#F6D5B0" stroke="#2B2118" strokeWidth="3" />
      <path d="M74 68 C78 44, 122 44, 126 68" fill="#5A3E2B" />
      <circle cx="90" cy="74" r="3" fill="#2B2118" />
      <circle cx="110" cy="74" r="3" fill="#2B2118" />
      <path d="M93 84 Q100 90 107 84" fill="none" stroke="#2B2118" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M58 164 C60 120, 140 120, 142 164 Z"
        fill={palette.cloak}
        stroke="#2B2118"
        strokeWidth="3"
      />
      <circle cx="100" cy="142" r="14" fill={palette.accent} stroke="#2B2118" strokeWidth="2.5" />
      {isAwakened && (
        <polygon points="100,20 106,34 120,34 109,42 113,55 100,47 87,55 91,42 80,34 94,34" fill="#D99B26" />
      )}
    </svg>
  );
}
