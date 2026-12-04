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
      aria-label={locale === "en" ? "Language switcher" : "สลับภาษา"}
    >
      {(["th", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          disabled={disabled}
          aria-pressed={locale === code}
          onClick={() => onChange(code)}
          className={`min-h-[44px] rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
            locale === code
              ? "bg-card text-ink border border-gold"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
