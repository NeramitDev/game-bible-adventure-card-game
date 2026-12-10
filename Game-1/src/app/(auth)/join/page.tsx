"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import { LocaleToggle } from "@/components/shared/LocaleToggle";
import { mapApiError } from "@/lib/error-messages";
import type { AgeGroup, Locale } from "@/domain/shared/types";

export default function JoinPage(): ReactElement {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("th");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("UNDER_20");
  const [parentalConsentAccepted, setParentalConsentAccepted] = useState(false);
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const msg = locale === "en" ? enMessages : thMessages;

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);

    if (ageGroup === "UNDER_20" && !parentalConsentAccepted) {
      setError(msg.pdpaRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          displayName: displayName.trim(),
          ageGroup,
          parentalConsentAccepted: ageGroup === "UNDER_20" ? parentalConsentAccepted : false,
          pin,
          preferredLocale: locale,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { code?: string };
        setError(
          mapApiError(
            errBody.code,
            locale,
            "สมัครเข้าร่วมไม่สำเร็จ กรุณาลองอีกครั้ง",
            "Join failed. Please try again",
          ),
        );
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError(locale === "en" ? "Network error while joining" : "เชื่อมต่อไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-2xl border-2 border-wood bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 className="thai-title-safe text-2xl font-bold text-ink">{msg.joinTitle}</h1>
          <LocaleToggle locale={locale} onChange={setLocale} />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="join-invite" className="text-sm font-semibold text-ink">
              {msg.inviteCodeLabel}
            </label>
            <input
              id="join-invite"
              type="text"
              autoComplete="off"
              required
              placeholder="SANCTUARY26"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className="min-h-[48px] rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base font-medium text-ink focus:border-gold"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="join-name" className="text-sm font-semibold text-ink">
              {msg.displayNameLabel}
            </label>
            <input
              id="join-name"
              type="text"
              autoComplete="nickname"
              required
              maxLength={48}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[48px] rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink focus:border-gold"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-ink">
              {locale === "en" ? "Age Group" : "ช่วงอายุ"}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border border-wood bg-warm px-3 py-2 text-sm font-medium text-ink">
                <input
                  type="radio"
                  name="ageGroup"
                  value="UNDER_20"
                  checked={ageGroup === "UNDER_20"}
                  onChange={() => setAgeGroup("UNDER_20")}
                />
                <span>{locale === "en" ? "Under 20" : "ต่ำกว่า 20 ปี"}</span>
              </label>
              <label className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border border-wood bg-warm px-3 py-2 text-sm font-medium text-ink">
                <input
                  type="radio"
                  name="ageGroup"
                  value="ADULT"
                  checked={ageGroup === "ADULT"}
                  onChange={() => setAgeGroup("ADULT")}
                />
                <span>{locale === "en" ? "20+ (Adult)" : "20 ปีขึ้นไป"}</span>
              </label>
            </div>
          </fieldset>

          {ageGroup === "UNDER_20" && (
            <label className="flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-xl border border-gold bg-amber/50 p-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={parentalConsentAccepted}
                onChange={(e) => setParentalConsentAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 accent-emerald"
              />
              <span>{msg.pdpaConsentLabel}</span>
            </label>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="join-pin" className="text-sm font-semibold text-ink">
              {msg.pinLabel}
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="join-pin"
                type={showPin ? "text" : "password"}
                autoComplete="new-password"
                inputMode="numeric"
                pattern="\d{6}"
                minLength={6}
                maxLength={6}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="font-tabular min-h-[48px] flex-1 rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink focus:border-gold"
              />
              <button
                type="button"
                aria-pressed={showPin}
                aria-label={
                  showPin
                    ? locale === "en"
                      ? "Hide PIN"
                      : "ซ่อน PIN"
                    : locale === "en"
                      ? "Show PIN"
                      : "แสดง PIN"
                }
                onClick={() => setShowPin((prev) => !prev)}
                className="min-h-[48px] min-w-[64px] rounded-xl border border-wood bg-warm px-3 text-sm font-semibold text-ink hover:bg-parchment"
              >
                {showPin
                  ? locale === "en"
                    ? "Hide"
                    : "ซ่อน"
                  : locale === "en"
                    ? "Show"
                    : "ดู"}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-coral/10 px-3 py-2 text-sm font-medium text-coral">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] rounded-xl bg-emerald px-5 py-3 text-base font-bold text-white hover:opacity-95 disabled:opacity-60"
          >
            {submitting
              ? locale === "en"
                ? "Creating account…"
                : "กำลังสร้างบัญชี…"
              : msg.joinSubmit}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-ink-muted">
          {locale === "en" ? "Already have an account?" : "มีบัญชีอยู่แล้ว?"}{" "}
          <Link href="/login" className="font-semibold text-sky underline">
            {msg.loginSubmit}
          </Link>
        </p>
      </div>
    </main>
  );
}
