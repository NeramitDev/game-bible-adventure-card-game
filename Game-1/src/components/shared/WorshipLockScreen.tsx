"use client";

import type { ReactElement } from "react";
import { Flame } from "lucide-react";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type { Locale } from "@/domain/shared/types";

export interface WorshipLockScreenProps {
  locale: Locale;
  activeLabel?: string | null;
  onAbandonMatch?: () => void;
  abandonLabel?: string;
  abandonDisabled?: boolean;
}

export function WorshipLockScreen({
  locale,
  activeLabel,
  onAbandonMatch,
  abandonLabel,
  abandonDisabled = false,
}: WorshipLockScreenProps): ReactElement {
  const msg = locale === "en" ? enMessages : thMessages;

  return (
    <section
      role="status"
      className="mx-auto my-8 max-w-lg rounded-2xl border-2 border-gold bg-amber p-6 text-center text-ink"
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-card border border-gold">
        <Flame className="h-7 w-7 text-gold" aria-hidden="true" />
      </div>
      <h2 className="thai-title-safe text-xl font-bold text-ink">
        {activeLabel ?? msg.worshipLockTitle}
      </h2>
      <p className="mt-2 text-base text-ink">{msg.worshipLockDesc}</p>
      {onAbandonMatch && (
        <button
          type="button"
          disabled={abandonDisabled}
          onClick={onAbandonMatch}
          className="mt-5 min-h-[48px] rounded-xl border border-ink/30 bg-card px-5 py-2.5 text-sm font-semibold text-ink hover:bg-warm disabled:opacity-60"
        >
          {abandonLabel ?? msg.worshipRefundCta}
        </button>
      )}
    </section>
  );
}
