"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { QrCode, MapPin, Sparkles } from "lucide-react";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { WorshipLockScreen } from "@/components/shared/WorshipLockScreen";
import { BottomNav } from "@/components/shared/BottomNav";
import type {
  BiblePack,
  BibleVersionCode,
  Locale,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

export function CheckinClient({
  initialLocale,
  initialBibleVersion,
  initialLampOil,
  hasSwordCarrier,
  initialWindowStatus,
  initialCheckedInToday,
}: {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  initialWindowStatus: SanctuaryWindowStatus;
  initialCheckedInToday: boolean;
}): ReactElement {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [windowStatus, setWindowStatus] =
    useState<SanctuaryWindowStatus>(initialWindowStatus);
  const [checkedIn, setCheckedIn] = useState(initialCheckedInToday);
  const [nearSanctuary, setNearSanctuary] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pin, setPin] = useState("");
  const [elderId, setElderId] = useState("");
  const [elderCode, setElderCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [elderMessage, setElderMessage] = useState<string | null>(null);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    await fetch("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLocale: next }),
    }).catch(() => {});
  }

  function handlePackChange(code: BibleVersionCode, _pack: BiblePack): void {
    void _pack;
    setBibleVersion(code);
  }

  function handleArrivalPulse(): void {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMessage(
        locale === "en"
          ? "GPS not available on this device; use Church PIN directly."
          : "อุปกรณ์นี้ไม่รองรับ GPS สามารถใช้ PIN หน้าห้องโบสถ์ได้เลย",
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setCoords(nextCoords);
        void fetch("/api/sanctuary/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nextCoords),
        })
          .then((r) => r.json())
          .then((data: { nearSanctuary?: boolean; sanctuaryWindow?: { status: SanctuaryWindowStatus } }) => {
            setNearSanctuary(Boolean(data.nearSanctuary));
            if (data.sanctuaryWindow?.status) {
              setWindowStatus(data.sanctuaryWindow.status);
            }
          })
          .catch(() => {});
      },
      () => {
        setMessage(
          locale === "en"
            ? "Location skipped; Church Check-in PIN still works normally."
            : "ข้ามการตรวจ GPS แล้ว สามารถกรอก PIN เช็คอินได้ตามปกติ",
        );
      },
    );
  }

  async function handleCheckin(e: FormEvent): Promise<void> {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/sanctuary/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: pin.trim(),
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setMessage(body.error ?? "Check-in failed");
      return;
    }
    setCheckedIn(true);
    setMessage(
      locale === "en"
        ? "Checked in at Church! Elder QR scanning unlocked."
        : "เช็คอินที่โบสถ์สำเร็จ! ปลดล็อกการสแกน QR ผู้ใหญ่แล้ว",
    );
  }

  async function handleElderScan(e: FormEvent): Promise<void> {
    e.preventDefault();
    setElderMessage(null);
    const trimmedCode = elderCode.trim();
    const payload =
      trimmedCode.length <= 8
        ? { elderId: elderId.trim(), backupCode: trimmedCode.toUpperCase() }
        : { elderId: elderId.trim(), weeklyToken: trimmedCode };

    const res = await fetch("/api/elders/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      blessing?: { elderDisplayName: string; noteI18n: { th: string; en: string } | null };
    };
    if (!res.ok) {
      setElderMessage(body.error ?? "Elder blessing scan failed");
      return;
    }
    const note = body.blessing?.noteI18n?.[locale];
    setElderMessage(
      note
        ? `${body.blessing?.elderDisplayName}: "${note}" (+10 HP Raid Shield!)`
        : `${body.blessing?.elderDisplayName} blessing received (+10 HP Raid Shield!)`,
    );
  }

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

      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-5">
        <h1 className="thai-title-safe text-xl font-bold text-ink">
          {locale === "en" ? "Sanctuary Check-in & Elder Blessing" : "เช็คอินโบสถ์ & คำอวยพรผู้ใหญ่"}
        </h1>

        {windowStatus === "WORSHIP_LOCK" ? (
          <WorshipLockScreen locale={locale} />
        ) : (
          <>
            <section className="rounded-2xl border border-wood bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-emerald" aria-hidden="true" />
                  <h2 className="text-base font-bold text-ink">
                    {locale === "en" ? "1. Church QR / 6-Digit PIN" : "1. กรอก PIN เช็คอิน 6 หลัก"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleArrivalPulse}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-wood bg-warm px-3 py-1.5 text-sm font-semibold text-ink"
                >
                  <MapPin className="h-4 w-4 text-sky" aria-hidden="true" />
                  {nearSanctuary
                    ? locale === "en"
                      ? "Near Church"
                      : "ใกล้โบสถ์แล้ว"
                    : locale === "en"
                      ? "Check GPS Arrival"
                      : "เช็คระยะ GPS (ทางเลือก)"}
                </button>
              </div>

              {checkedIn ? (
                <p className="mt-3 rounded-xl bg-emerald/10 px-4 py-3 text-sm font-semibold text-emerald">
                  {locale === "en" ? "Checked in for today!" : "เช็คอินวันนี้เรียบร้อยแล้ว!"}
                </p>
              ) : (
                <form onSubmit={(e) => void handleCheckin(e)} className="mt-3 flex flex-col gap-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    aria-label={locale === "en" ? "Rotating 6-Digit Church PIN" : "PIN โบสถ์ 6 หลัก"}
                    autoComplete="one-time-code"
                    className="font-tabular min-h-[48px] rounded-xl border border-wood bg-parchment px-4 py-2 text-lg font-bold tracking-widest text-ink"
                  />
                  <button
                    type="submit"
                    className="min-h-[48px] rounded-xl bg-emerald px-5 py-2.5 text-sm font-bold text-white"
                  >
                    {locale === "en" ? "Confirm Sanctuary Check-in" : "ยืนยันเช็คอินที่โบสถ์"}
                  </button>
                </form>
              )}

              {message && (
                <p role="status" className="mt-3 text-sm font-semibold text-ink">
                  {message}
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-wood bg-card p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-gold" aria-hidden="true" />
                <h2 className="text-base font-bold text-ink">
                  {locale === "en" ? "2. Elder Blessing Card (Max 3/wk)" : "2. รับคำอวยพรจากการ์ดผู้ใหญ่ (สูงสุด 3/สัปดาห์)"}
                </h2>
              </div>

              <form onSubmit={(e) => void handleElderScan(e)} className="mt-3 flex flex-col gap-3">
                <input
                  type="text"
                  required
                  placeholder={locale === "en" ? "Elder ID (from QR card)" : "รหัสผู้ใหญ่ (Elder ID)"}
                  value={elderId}
                  onChange={(e) => setElderId(e.target.value)}
                  aria-label={locale === "en" ? "Elder ID" : "รหัสผู้ใหญ่ (Elder ID)"}
                  className="min-h-[48px] rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink"
                />
                <input
                  type="text"
                  required
                  placeholder={locale === "en" ? "4-Char Backup Code or QR Token" : "รหัส 4 ตัวบนการ์ด หรือ Token"}
                  value={elderCode}
                  onChange={(e) => setElderCode(e.target.value)}
                  aria-label={locale === "en" ? "Elder backup code or QR token" : "รหัสสำรองหรือ Token ของการ์ด"}
                  className="font-tabular min-h-[48px] rounded-xl border border-wood bg-parchment px-3.5 py-2 text-base text-ink"
                />
                <button
                  type="submit"
                  className="min-h-[48px] rounded-xl bg-sky px-5 py-2.5 text-sm font-bold text-white"
                >
                  {locale === "en" ? "Receive Elder Blessing (+10 HP)" : "รับคำอวยพรผู้ใหญ่ (+10 HP)"}
                </button>
              </form>

              {elderMessage && (
                <p role="status" className="mt-3 rounded-xl bg-amber/40 px-3 py-2 text-sm font-semibold text-ink">
                  {elderMessage}
                </p>
              )}
            </section>
          </>
        )}
      </main>

      <BottomNav locale={locale} />
    </div>
  );
}
