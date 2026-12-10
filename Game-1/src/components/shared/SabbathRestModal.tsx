"use client";

import { useRef, type ReactElement } from "react";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type { Locale } from "@/domain/shared/types";
import { GameAsset } from "./GameAsset";
import { useDialogFocus } from "./useDialogFocus";

export interface SabbathRestModalProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onOpenSparring?: () => void;
}

export function SabbathRestModal(props: SabbathRestModalProps): ReactElement | null {
  return props.open ? <SabbathRestDialog {...props} /> : null;
}

function SabbathRestDialog({
  locale,
  onClose,
  onOpenSparring,
}: SabbathRestModalProps): ReactElement {
  const msg = locale === "en" ? enMessages : thMessages;
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onClose);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sabbath-rest-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-gold bg-card p-6 text-center">
        <div className="mx-auto mb-3 h-24 w-24">
          <GameAsset
            slot="mascots"
            id="chai_beaver"
            variant="sleep"
            alt="Sleeping Chai Beaver"
          />
        </div>
        <h2 id="sabbath-rest-title" className="thai-title-safe text-xl font-bold text-ink">
          {msg.sabbathRestTitle}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">{msg.sabbathRestDesc}</p>
        <div className="mt-5 flex flex-col gap-2.5">
          {onOpenSparring && (
            <button
              type="button"
              onClick={onOpenSparring}
              className="min-h-[48px] w-full rounded-xl bg-emerald px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
            >
              {msg.sabbathSparringCta}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] w-full rounded-xl border border-wood bg-warm px-4 py-2.5 text-sm font-semibold text-ink hover:bg-parchment"
          >
            {msg.sabbathGotIt}
          </button>
        </div>
      </div>
    </div>
  );
}
