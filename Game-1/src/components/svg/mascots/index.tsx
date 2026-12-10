import type { ReactElement } from "react";

const MASCOT_COLORS: Record<string, { fur: string; ear: string }> = {
  chai_beaver: { fur: "#A47148", ear: "#6B5B4B" },
  eli_dove: { fur: "#FFFDF8", ear: "#DECBB1" },
  mimi_lamb: { fur: "#FAF6EE", ear: "#D99B26" },
  toby_beaver: { fur: "#8B5E34", ear: "#2E7D5B" },
};

export function MascotPlaceholderSvg({
  id,
  variant = "active",
  alt,
  className = "w-full h-full",
}: {
  id: string;
  variant?: string;
  alt?: string;
  className?: string;
}): ReactElement {
  const c = MASCOT_COLORS[id] ?? MASCOT_COLORS.chai_beaver!;
  const isSleep = variant === "sleep";

  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role="img"
      aria-label={alt || `Mascot ${id}`}
    >
      <circle cx="48" cy="48" r="42" fill={isSleep ? "#F4E3B8" : "#F2E8D5"} stroke="#DECBB1" strokeWidth="3" />
      <circle cx="28" cy="30" r="10" fill={c.ear} stroke="#2B2118" strokeWidth="2.5" />
      <circle cx="68" cy="30" r="10" fill={c.ear} stroke="#2B2118" strokeWidth="2.5" />
      <circle cx="48" cy="52" r="24" fill={c.fur} stroke="#2B2118" strokeWidth="2.5" />
      {isSleep ? (
        <g stroke="#2B2118" strokeWidth="2.5" fill="none" strokeLinecap="round">
          <path d="M36 48 Q40 52 44 48" />
          <path d="M52 48 Q56 52 60 48" />
          <text x="64" y="26" fontSize="11" fill="#2B2118" stroke="none" fontWeight="bold">Zzz</text>
        </g>
      ) : (
        <g fill="#2B2118">
          <circle cx="40" cy="48" r="2.8" />
          <circle cx="56" cy="48" r="2.8" />
          <path d="M43 58 Q48 63 53 58" fill="none" stroke="#2B2118" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
