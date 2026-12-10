"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import { LocaleToggle } from "@/components/shared/LocaleToggle";
import { mapApiError } from "@/lib/error-messages";
import type { Locale } from "@/domain/shared/types";

export default function LoginPage(): ReactElement {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("th");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const msg = locale === "en" ? enMessages : thMessages;

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          displayName: displayName.trim(),
          secret,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        user?: { role: "YOUTH" | "LEADER" };
      };
      if (!res.ok) {
        setError(
          mapApiError(
            body.code,
            locale,
            "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
            "Login failed. Please try again",
          ),
        );
        return;
      }
      router.push(body.user?.role === "LEADER" ? "/leader" : "/");
      router.refresh();
    } catch {
      setError(locale === "en" ? "Network error while signing in" : "เชื่อมต่อไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-2xl border-2 border-wood bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 className="thai-title-safe text-2xl font-bold text-ink">{msg.loginTitle}</h1>
          <LocaleToggle locale={locale} onChange={setLocale} />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="login-invite" className="text-sm font-semibold text-ink">
              {msg.inviteCodeLabel}
            </label>
            <input
              id="login-invite"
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
            <label htmlFor="login-name" className="text-sm font-semibold text-ink">
              {msg.displayNameLabel}
            </label>
            <input
              id="login-name"
              type="text"
              autoComplete="nickname"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[48px] rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink focus:border-gold"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="login-secret" className="text-sm font-semibold text-ink">
              {msg.passphraseOrPinLabel}
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="login-secret"
                type={showSecret ? "text" : "password"}
                autoComplete="current-password"
                required
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                className="font-tabular min-h-[48px] flex-1 rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink focus:border-gold"
              />
              <button
                type="button"
                aria-pressed={showSecret}
                aria-label={
                  showSecret
                    ? locale === "en"
                      ? "Hide PIN or passphrase"
                      : "ซ่อน PIN หรือรหัสผ่าน"
                    : locale === "en"
                      ? "Show PIN or passphrase"
                      : "แสดง PIN หรือรหัสผ่าน"
                }
                onClick={() => setShowSecret((prev) => !prev)}
                className="min-h-[48px] min-w-[64px] rounded-xl border border-wood bg-warm px-3 text-sm font-semibold text-ink hover:bg-parchment"
              >
                {showSecret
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
            className="min-h-[48px] rounded-xl bg-sky px-5 py-3 text-base font-bold text-white hover:opacity-95 disabled:opacity-60"
          >
            {submitting
              ? locale === "en"
                ? "Signing in…"
                : "กำลังเข้าสู่ระบบ…"
              : msg.loginSubmit}
          </button>
        </form>

        <p className="mt-3 text-center text-xs text-ink-muted">
          {locale === "en"
            ? "Forgot your PIN? Ask your Youth Leader to reset it or join with a new code."
            : "ลืม PIN? แจ้งพี่เลี้ยงอนุชนให้ช่วยรีเซ็ตหรือสร้างบัญชีใหม่ได้เลย"}
        </p>

        <p className="mt-4 text-center text-sm text-ink-muted">
          {locale === "en" ? "New here?" : "เพิ่งมาครั้งแรก?"}{" "}
          <Link href="/join" className="font-semibold text-emerald underline">
            {msg.joinSubmit}
          </Link>
        </p>
      </div>
    </main>
  );
}
