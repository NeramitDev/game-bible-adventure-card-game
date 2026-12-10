"use client";

import { useState, type ReactElement } from "react";
import { Flame, Church, Home, LogOut } from "lucide-react";
import { BALANCE } from "@/content/balance";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type {
  BiblePack,
  BibleVersionCode,
  Locale,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";
import { LocaleToggle } from "./LocaleToggle";
import { BibleVersionDropdown } from "./BibleVersionDropdown";

export interface SanctuaryBannerProps {
  lampOil: number;
  windowStatus: SanctuaryWindowStatus;
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
  bibleVersion: BibleVersionCode;
  onBiblePackChange: (code: BibleVersionCode, pack: BiblePack) => void;
  hasSwordCarrier?: boolean;
  sticky?: boolean;
}

export function SanctuaryBanner({
  lampOil,
  windowStatus,
  locale,
  onLocaleChange,
  bibleVersion,
  onBiblePackChange,
  hasSwordCarrier = false,
  sticky = true,
}: SanctuaryBannerProps): ReactElement {
  const msg = locale === "en" ? enMessages : thMessages;
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut(): Promise<void> {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
      window.location.assign("/login");
    } finally {
      setSigningOut(false);
    }
  }

  const statusPill =
    windowStatus === "SANCTUARY_OPEN"
      ? {
          label: msg.sanctuaryOpen,
          cls: "bg-emerald text-white",
          icon: <Church className="h-4 w-4" aria-hidden="true" />,
        }
      : windowStatus === "WORSHIP_LOCK"
        ? {
            label: msg.worshipLockTitle,
            cls: "bg-amber text-ink border border-gold",
            icon: <Flame className="h-4 w-4" aria-hidden="true" />,
          }
        : {
            label: msg.sanctuaryAtHome,
            cls: "bg-warm text-ink border border-wood",
            icon: <Home className="h-4 w-4" aria-hidden="true" />,
          };

  return (
    <header
      className={`${
        sticky ? "sticky top-0 z-20" : "relative"
      } border-b border-wood bg-card/95 backdrop-blur px-4 py-3`}
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center gap-1.5 rounded-xl border border-wood bg-warm px-3 py-1.5"
            aria-label={`${msg.lampOilLabel} ${lampOil}/${BALANCE.MAX_LAMP_OIL}`}
          >
            <span className="text-xs font-semibold text-ink-muted">
              {msg.lampOilLabel}
            </span>
            <span className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: BALANCE.MAX_LAMP_OIL }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 w-2.5 rounded-full border border-ink/30 ${
                    idx < lampOil ? "bg-gold" : "bg-parchment"
                  }`}
                />
              ))}
            </span>
            <span className="font-tabular text-xs font-bold tabular-nums text-ink">
              {lampOil}/{BALANCE.MAX_LAMP_OIL}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${statusPill.cls}`}
          >
            {statusPill.icon}
            {statusPill.label}
          </span>

          {hasSwordCarrier && (
            <span className="inline-flex items-center rounded-xl border border-gold bg-amber px-2.5 py-1 text-xs font-semibold text-ink">
              Sword Carrier (+15%)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <BibleVersionDropdown
            value={bibleVersion}
            locale={locale}
            onPackChange={onBiblePackChange}
          />
          <LocaleToggle locale={locale} onChange={onLocaleChange} />
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            aria-label={locale === "en" ? "Sign out" : "ออกจากระบบ"}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-wood bg-warm px-3 py-1.5 text-xs font-semibold text-ink hover:bg-parchment disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Sign Out" : "ออก"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
