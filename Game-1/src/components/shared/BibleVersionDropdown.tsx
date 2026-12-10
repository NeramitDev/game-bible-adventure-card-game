"use client";

import { useEffect, useState, type ReactElement } from "react";
import manifest from "@/content/bible-packs/manifest.json";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type { BiblePack, BibleVersionCode, Locale } from "@/domain/shared/types";

const packMemoryCache = new Map<BibleVersionCode, BiblePack>();

export function clearBiblePackCache(): void {
  packMemoryCache.clear();
}

export interface BibleVersionDropdownProps {
  value: BibleVersionCode;
  locale: Locale;
  onPackChange: (versionCode: BibleVersionCode, pack: BiblePack) => void;
  persistPreference?: boolean;
}

export function BibleVersionDropdown({
  value,
  locale,
  onPackChange,
  persistPreference = true,
}: BibleVersionDropdownProps): ReactElement {
  const [selected, setSelected] = useState<BibleVersionCode>(value);
  const [loading, setLoading] = useState(false);
  const [errorVersion, setErrorVersion] = useState<BibleVersionCode | null>(null);
  const msg = locale === "en" ? enMessages : thMessages;

  useEffect(() => {
    setSelected(value);
  }, [value]);

  async function switchVersion(nextVersion: BibleVersionCode): Promise<void> {
    setErrorVersion(null);

    const cached = packMemoryCache.get(nextVersion);
    if (cached) {
      if (persistPreference) {
        setLoading(true);
        try {
          const prefRes = await fetch("/api/me/preferences", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ preferredBibleVersion: nextVersion }),
          });
          if (!prefRes.ok) {
            throw new Error(`Prefs HTTP ${prefRes.status}`);
          }
        } catch {
          setErrorVersion(nextVersion);
          return;
        } finally {
          setLoading(false);
        }
      }
      setSelected(nextVersion);
      onPackChange(nextVersion, cached);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/content/bible-pack/${nextVersion}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const pack = (await res.json()) as BiblePack;
      packMemoryCache.set(nextVersion, pack);

      if (persistPreference) {
        const prefRes = await fetch("/api/me/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredBibleVersion: nextVersion }),
        });
        if (!prefRes.ok) {
          throw new Error(`Prefs HTTP ${prefRes.status}`);
        }
      }

      setSelected(nextVersion);
      onPackChange(nextVersion, pack);
    } catch {
      setErrorVersion(nextVersion);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label htmlFor="bible-version-select" className="text-xs font-medium text-ink-muted">
          {msg.bibleVersionLabel}
        </label>
        <select
          id="bible-version-select"
          aria-label={msg.bibleVersionLabel}
          aria-busy={loading}
          disabled={loading}
          value={selected}
          onChange={(e) => void switchVersion(e.target.value as BibleVersionCode)}
          className="min-h-[44px] rounded-xl border border-wood bg-card px-3 py-1.5 text-sm font-semibold text-ink focus:border-gold"
        >
          {manifest.versions.map((v) => (
            <option key={v.code} value={v.code}>
              {v.shortLabel}
            </option>
          ))}
        </select>
        {loading && (
          <span className="inline-flex items-center gap-1 text-xs text-sky font-medium" aria-live="polite">
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-wood border-t-sky"
            />
            {msg.bibleVersionLoading}
          </span>
        )}
      </div>

      {errorVersion && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-coral/40 bg-coral/10 px-3 py-1.5 text-xs text-ink"
        >
          <span>{msg.bibleVersionError}</span>
          <button
            type="button"
            onClick={() => void switchVersion(errorVersion)}
            className="min-h-[44px] rounded-lg border border-coral bg-card px-3 py-1 font-semibold text-coral hover:bg-coral hover:text-white"
          >
            {msg.retry}
          </button>
        </div>
      )}
    </div>
  );
}
