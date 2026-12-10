import type { ReactElement } from "react";

const RELIC_PALETTE: Record<string, { bg: string; main: string }> = {
  shield_of_faith: { bg: "#F4E3B8", main: "#D99B26" },
  davids_sling: { bg: "#E5EFFA", main: "#2B6CB0" },
  oil_lamp: { bg: "#FCEAE6", main: "#C84B31" },
  scroll_of_wisdom: { bg: "#E3F2EC", main: "#2E7D5B" },
};

export function RelicPlaceholderSvg({
  id,
  alt,
  className = "w-full h-full",
}: {
  id: string;
  variant?: string;
  alt?: string;
  className?: string;
}): ReactElement {
  const c = RELIC_PALETTE[id] ?? RELIC_PALETTE.shield_of_faith!;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={alt || `Relic ${id}`}
    >
      <circle cx="32" cy="32" r="28" fill={c.bg} stroke="#2B2118" strokeWidth="2.5" />
      <path d="M20 18 L44 18 L42 36 Q32 48 22 36 Z" fill={c.main} stroke="#2B2118" strokeWidth="2.5" />
    </svg>
  );
}
