"use client";

import type { ReactElement } from "react";
import type { Locale } from "@/domain/shared/types";

export interface LocaleToggleProps {
  locale: Locale;
  onChange: (nextLocale: Locale) => void;
  disabled?: boolean;
}

export function LocaleToggle({
  locale,
  onChange,
  disabled = false,
}: LocaleToggleProps): ReactElement {
  return (
    <div
      className="inline-flex items-center rounded-xl border border-wood bg-warm p-1"
      role="group"
      aria-label="Language switcher"
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={locale === "th"}
        onClick={() => onChange("th")}
        className={`min-h-[44px] rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
          locale === "th"
            ? "bg-card text-ink shadow-sm border border-gold"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        TH
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={locale === "en"}
        onClick={() => onChange("en")}
        className={`min-h-[44px] rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
          locale === "en"
            ? "bg-card text-ink shadow-sm border border-gold"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        EN
      </button>
    </div>
  );
}
