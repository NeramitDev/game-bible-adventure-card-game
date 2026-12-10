"use client";

import { useState, type ReactElement } from "react";
import { BookOpen, Check } from "lucide-react";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { BottomNav } from "@/components/shared/BottomNav";
import { mapApiError } from "@/lib/error-messages";
import type {
  BiblePack,
  BibleVersionCode,
  Locale,
  LocalizedText,
  QuizFormat,
  SanctuaryWindowStatus,
  ScriptureRef,
} from "@/domain/shared/types";

export type SerializableCipherState =
  | {
      ok: true;
      dayKey: string;
      alreadyCompleted: boolean;
      sanctuaryWindow: {
        status: SanctuaryWindowStatus;
        activeLabel: LocalizedText | null;
        nextOpenAtUtc: string | null;
      };
      cipher: {
        id: string;
        format: QuizFormat;
        prompt: string;
        options: string[];
        scriptureRef: ScriptureRef;
        scriptureRefFormatted: string;
      };
    }
  | { ok: false; error: string };

export function CipherClient({
  initialLocale,
  initialBibleVersion,
  initialLampOil,
  hasSwordCarrier,
  initialAwakeningShards,
  initialCipherState,
}: {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  initialAwakeningShards: number;
  initialCipherState: SerializableCipherState;
}): ReactElement {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [cipherState, setCipherState] =
    useState<SerializableCipherState>(initialCipherState);
  const [activePack, setActivePack] = useState<BiblePack | null>(null);
  const [shards, setShards] = useState(initialAwakeningShards);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(
    initialCipherState.ok ? initialCipherState.alreadyCompleted : false,
  );
  const [result, setResult] = useState<{
    isCorrect: boolean;
    shardsAwarded: number;
    basicTileGranted: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    try {
      const prefRes = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLocale: next }),
      });
      if (prefRes.ok) {
        const freshRes = await fetch("/api/cipher/today");
        if (freshRes.ok) {
          const fresh = (await freshRes.json()) as SerializableCipherState;
          if (fresh && typeof fresh.ok === "boolean") {
            setCipherState(fresh);
          }
        }
      }
    } catch {
      // ignore transient preference errors
    }
  }

  function handlePackChange(code: BibleVersionCode, pack: BiblePack): void {
    setBibleVersion(code);
    setActivePack(pack);
  }

  async function handleSubmit(): Promise<void> {
    if (selectedIndex === null) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/cipher/today", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choiceIndex: selectedIndex }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
        isCorrect?: boolean;
        shardsAwarded?: number;
        nextAwakeningShards?: number;
        basicTileGranted?: string | null;
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "ส่งคำตอบไม่สำเร็จ ลองอีกครั้ง",
            "Failed to submit Daily Cipher. Please try again.",
          ),
        );
        return;
      }
      setCompleted(true);
      setResult({
        isCorrect: Boolean(body.isCorrect),
        shardsAwarded: body.shardsAwarded ?? 0,
        basicTileGranted: body.basicTileGranted ?? null,
      });
      if (typeof body.nextAwakeningShards === "number") {
        setShards(body.nextAwakeningShards);
      }
    } catch {
      setError(
        locale === "en"
          ? "Network error while submitting answer. Please try again."
          : "เชื่อมต่อไม่สำเร็จขณะส่งคำตอบ กรุณาลองใหม่",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const windowStatus = cipherState.ok
    ? cipherState.sanctuaryWindow.status
    : "AT_HOME";

  const formattedRef = cipherState.ok
    ? activePack
      ? formatScriptureRef(cipherState.cipher.scriptureRef, activePack)
      : cipherState.cipher.scriptureRefFormatted
    : "";

  return (
    <div className="min-h-screen bg-parchment pb-24">
      <SanctuaryBanner
        lampOil={initialLampOil}
        windowStatus={windowStatus}
        locale={locale}
        onLocaleChange={(n) => void handleLocaleChange(n)}
        bibleVersion={bibleVersion}
        onBiblePackChange={handlePackChange}
        hasSwordCarrier={hasSwordCarrier}
      />

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <div className="flex items-center justify-between rounded-2xl border border-wood bg-card p-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-6 w-6 text-emerald" aria-hidden="true" />
            <div>
              <h1 className="thai-title-safe text-xl font-bold text-ink">
                {locale === "en" ? "Daily Paper Bible Cipher" : "รหัสพระคัมภีร์ประจำวัน (ไม่จับเวลา)"}
              </h1>
              <p className="text-sm text-ink-muted">
                {locale === "en"
                  ? "Open your physical Bible to read and unlock Awakening Shards."
                  : "เปิดพระคัมภีร์เล่มจริงคู่กัน เพื่อรับ Awakening Shards"}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl border border-gold bg-amber/50 px-3 py-1.5 text-sm font-bold tabular-nums text-ink">
            {shards} Shards
          </span>
        </div>

        {!cipherState.ok ? (
          <p className="rounded-2xl border border-wood bg-card p-5 text-sm text-ink-muted">
            {cipherState.error}
          </p>
        ) : windowStatus === "WORSHIP_LOCK" ? (
          <WorshipLockScreen
            locale={locale}
            activeLabel={
              cipherState.sanctuaryWindow.activeLabel?.[locale] ?? null
            }
          />
        ) : (
          <section className="rounded-2xl border-2 border-wood bg-card p-5 shadow-xs">
            <div className="mb-3 inline-flex items-center gap-2 rounded-xl border border-gold bg-amber/40 px-3.5 py-1.5 text-sm font-bold text-ink">
              <span>{formattedRef}</span>
            </div>

            <p className="text-base font-semibold text-ink">
              {cipherState.cipher.prompt}
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {cipherState.cipher.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={completed}
                  aria-pressed={selectedIndex === idx}
                  onClick={() => setSelectedIndex(idx)}
                  className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-base font-semibold leading-relaxed transition-colors disabled:cursor-not-allowed ${
                    selectedIndex === idx
                      ? "border-2 border-emerald bg-emerald/10 text-ink"
                      : "border-wood bg-parchment text-ink hover:bg-warm disabled:hover:bg-parchment"
                  } ${completed && selectedIndex !== idx ? "opacity-70" : ""}`}
                >
                  <span>{opt}</span>
                  {selectedIndex === idx && (
                    <Check className="h-5 w-5 shrink-0 text-emerald" aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-coral/10 px-3 py-2 text-sm text-coral">
                {error}
              </p>
            )}

            {result ? (
              <div
                role="status"
                className={`mt-4 rounded-xl border p-4 text-sm font-semibold text-ink ${
                  result.isCorrect
                    ? "border-emerald bg-emerald/10"
                    : "border-gold bg-amber/35"
                }`}
              >
                {result.isCorrect
                  ? locale === "en"
                    ? `Correct! +${result.shardsAwarded} Awakening Shards earned.`
                    : `ถูกต้อง! ได้รับ +${result.shardsAwarded} Awakening Shards`
                  : locale === "en"
                    ? `Nice try! +${result.shardsAwarded} Shard consolation reward.`
                    : `ดีมากที่ร่วมอ่าน! ได้รับ +${result.shardsAwarded} Shard`}
              </div>
            ) : completed ? (
              <p className="mt-4 rounded-xl bg-warm px-4 py-3 text-sm font-semibold text-ink">
                {locale === "en"
                  ? "You already completed today's Cipher. See you tomorrow!"
                  : "คุณทำรหัสพระคัมภีร์วันนี้ครบแล้ว พบกันใหม่พรุ่งนี้!"}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  disabled={selectedIndex === null || submitting}
                  onClick={() => void handleSubmit()}
                  className="mt-5 min-h-[48px] w-full rounded-xl bg-emerald px-5 py-3 text-base font-bold text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
                >
                  {submitting
                    ? locale === "en" ? "Submitting…" : "กำลังส่ง…"
                    : locale === "en" ? "Submit Cipher Answer" : "ส่งคำตอบ"}
                </button>
                {selectedIndex === null && (
                  <p className="mt-2 text-center text-sm text-ink-muted">
                    {locale === "en" ? "Pick an answer first" : "เลือกคำตอบก่อน"}
                  </p>
                )}
              </>
            )}
          </section>
        )}
      </main>

      <BottomNav locale={locale} />
    </div>
  );
}
