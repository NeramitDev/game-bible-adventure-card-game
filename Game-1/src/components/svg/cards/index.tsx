import type { ReactElement } from "react";

const CARD_THEMES: Record<string, { sky: string; tunic: string; badge: string }> = {
  david: { sky: "#E5EFFA", tunic: "#2B6CB0", badge: "#D99B26" },
  esther: { sky: "#F4E3B8", tunic: "#9D4EDD", badge: "#F5C451" },
  daniel: { sky: "#E3F2EC", tunic: "#2E7D5B", badge: "#D99B26" },
  peter: { sky: "#F2E8D5", tunic: "#6B5B4B", badge: "#DECBB1" },
  paul: { sky: "#E5EFFA", tunic: "#2B6CB0", badge: "#F4E3B8" },
  nehemiah: { sky: "#F2E8D5", tunic: "#8B5E34", badge: "#2E7D5B" },
  moses: { sky: "#E3F2EC", tunic: "#2B6CB0", badge: "#F5C451" },
  ruth: { sky: "#F4E3B8", tunic: "#2E7D5B", badge: "#D99B26" },
  joshua: { sky: "#FCEAE6", tunic: "#C84B31", badge: "#D99B26" },
  hannah: { sky: "#E3F2EC", tunic: "#2E7D5B", badge: "#F4E3B8" },
  elijah: { sky: "#FCEAE6", tunic: "#C84B31", badge: "#F5C451" },
  mary: { sky: "#E5EFFA", tunic: "#2B6CB0", badge: "#FFFDF8" },
};

export function CardPlaceholderSvg({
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
  const theme = CARD_THEMES[id] ?? CARD_THEMES.david!;
  const is2A = variant === "2a" || variant === "awakened";

  return (
    <svg
      viewBox="0 0 240 192"
      className={className}
      role="img"
      aria-label={alt || `Card ${id}`}
    >
      <rect x="4" y="4" width="232" height="184" rx="18" fill={theme.sky} stroke={is2A ? "#D99B26" : "#DECBB1"} strokeWidth={is2A ? 5 : 3} />
      <path d="M12 162 Q70 130 130 156 T228 150 L228 184 L12 184 Z" fill="#E6D7BA" />
      {is2A && (
        <circle cx="120" cy="84" r="56" fill="none" stroke="#D99B26" strokeWidth="4" strokeDasharray="8 6" />
      )}
      <circle cx="120" cy="70" r="24" fill="#F6D5B0" stroke="#2B2118" strokeWidth="3" />
      <circle cx="112" cy="68" r="2.8" fill="#2B2118" />
      <circle cx="128" cy="68" r="2.8" fill="#2B2118" />
      <path d="M114 78 Q120 83 126 78" fill="none" stroke="#2B2118" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M84 156 C86 110, 154 110, 156 156 Z" fill={theme.tunic} stroke="#2B2118" strokeWidth="3" />
      <circle cx="164" cy="126" r="14" fill={theme.badge} stroke="#2B2118" strokeWidth="2.5" />
    </svg>
  );
}
