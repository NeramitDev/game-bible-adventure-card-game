"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import type {
  BossId,
  OverrideMode,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";
import type { PrintableElderCard } from "@/server/services/elder";

const WEEKDAYS = [
  { th: "อาทิตย์", en: "Sunday" },
  { th: "จันทร์", en: "Monday" },
  { th: "อังคาร", en: "Tuesday" },
  { th: "พุธ", en: "Wednesday" },
  { th: "พฤหัสบดี", en: "Thursday" },
  { th: "ศุกร์", en: "Friday" },
  { th: "เสาร์", en: "Saturday" },
];

function weekdayLabel(day: number): string {
  const d = WEEKDAYS[day];
  return d ? `${d.th} / ${d.en}` : `Day ${day}`;
}

const FIELD =
  "min-h-[48px] w-full rounded-xl border border-wood bg-parchment px-3 text-base text-ink";
const LABEL = "flex flex-col gap-1 text-sm font-semibold text-ink-muted";

interface ScheduleItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  windowMode: Exclude<SanctuaryWindowStatus, "AT_HOME">;
  labelI18n: { th: string; en: string };
}

interface YouthSummary {
  id: string;
  displayName: string;
  swordCarrierUntil: string | null;
}

interface PendingQuestionItem {
  id: string;
  promptTh: string;
  bookId: string;
  chapter: number;
  verseStart: number;
}

export function LeaderDashboardClient({
  churchName,
  inviteCode,
  rotatingPin,
  initialOverrideMode,
  initialWindowStatus,
  initialSchedules,
  initialWeekKey,
  initialCards,
  initialYouth,
  initialPendingQuestions,
  initialTelemetry,
}: {
  churchName: string;
  inviteCode: string;
  rotatingPin: string;
  initialOverrideMode: OverrideMode;
  initialWindowStatus: SanctuaryWindowStatus;
  initialSchedules: ScheduleItem[];
  initialWeekKey: string;
  initialCards: PrintableElderCard[];
  initialYouth: YouthSummary[];
  initialPendingQuestions: PendingQuestionItem[];
  initialTelemetry: {
    activeYouthCount: number;
    todayCheckins: number;
    pendingQuestionsCount: number;
    approvedQuestionsCount: number;
    islandWellbeingScore: number;
    islandXp: number;
  };
}): ReactElement {
  const [overrideMode, setOverrideMode] =
    useState<OverrideMode>(initialOverrideMode);
  const [windowStatus, setWindowStatus] =
    useState<SanctuaryWindowStatus>(initialWindowStatus);
  const [schedules, setSchedules] = useState<ScheduleItem[]>(initialSchedules);
  const [cards, setCards] = useState<PrintableElderCard[]>(initialCards);
  const [pendingQuestions, setPendingQuestions] = useState<PendingQuestionItem[]>(
    initialPendingQuestions,
  );
  const [newElderName, setNewElderName] = useState("");
  const [latestMagicLink, setLatestMagicLink] = useState<string | null>(null);
  const [launchedRaid, setLaunchedRaid] = useState<{
    id: string;
    roomCode: string;
    projectorToken: string;
  } | null>(null);
  const [importJson, setImportJson] = useState("");
  const [resetTargetId, setResetTargetId] = useState(initialYouth[0]?.id ?? "");
  const [newPin, setNewPin] = useState("");
  const [schedDay, setSchedDay] = useState(0);
  const [schedStart, setSchedStart] = useState("09:45");
  const [schedEnd, setSchedEnd] = useState("11:30");
  const [schedMode, setSchedMode] =
    useState<Exclude<SanctuaryWindowStatus, "AT_HOME">>("WORSHIP_LOCK");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function applyOverride(mode: OverrideMode): Promise<void> {
    setStatusMsg(null);
    const res = await fetch("/api/leader/override", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ overrideMode: mode }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      overrideMode?: OverrideMode;
      sanctuaryWindow?: { status: SanctuaryWindowStatus };
      error?: string;
    };
    if (!res.ok) {
      setStatusMsg(body.error ?? "Override failed");
      return;
    }
    setOverrideMode(body.overrideMode ?? mode);
    if (body.sanctuaryWindow?.status) {
      setWindowStatus(body.sanctuaryWindow.status);
    }
    setStatusMsg(`Override updated: ${mode}`);
  }

  async function handleLaunchRaid(bossId: BossId = "goliath_of_doubt"): Promise<void> {
    setStatusMsg(null);
    const res = await fetch("/api/raids", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bossId }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      raid?: { id: string; roomCode: string };
      projectorToken?: string;
      error?: string;
    };
    if (!res.ok || !body.raid || !body.projectorToken) {
      setStatusMsg(body.error ?? "Could not launch Raid");
      return;
    }
    setLaunchedRaid({
      id: body.raid.id,
      roomCode: body.raid.roomCode,
      projectorToken: body.projectorToken,
    });
  }

  async function handleAddElder(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!newElderName.trim()) return;
    const res = await fetch("/api/leader/elders/print-cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: newElderName.trim() }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      card?: PrintableElderCard;
      magicLinkPath?: string;
      error?: string;
    };
    if (!res.ok || !body.card) {
      setStatusMsg(body.error ?? "Failed to add elder");
      return;
    }
    setCards((prev) => [...prev, body.card!]);
    setLatestMagicLink(body.magicLinkPath ?? null);
    setNewElderName("");
  }

  async function handleAddSchedule(e: FormEvent): Promise<void> {
    e.preventDefault();
    const res = await fetch("/api/leader/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dayOfWeek: schedDay,
        startTime: schedStart,
        endTime: schedEnd,
        windowMode: schedMode,
        labelI18n: {
          th: schedMode === "WORSHIP_LOCK" ? "ช่วงนมัสการ" : "เปิดโบสถ์",
          en: schedMode === "WORSHIP_LOCK" ? "Worship Lock" : "Sanctuary Open",
        },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      schedule?: ScheduleItem;
      error?: string;
    };
    if (!res.ok || !body.schedule) {
      setStatusMsg(body.error ?? "Failed to create schedule");
      return;
    }
    setSchedules((prev) => [...prev, body.schedule!]);
  }

  async function handleDeleteSchedule(scheduleId: string): Promise<void> {
    const res = await fetch("/api/leader/schedules", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduleId }),
    });
    if (res.ok) {
      setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
    } else {
      setStatusMsg("Could not delete the schedule. Try again.");
    }
  }

  async function handleVerifyBible(userId: string): Promise<void> {
    const res = await fetch(`/api/leader/bible-verify/${userId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const name = initialYouth.find((y) => y.id === userId)?.displayName ?? "";
    setStatusMsg(
      res.ok
        ? `Granted 7-day Sword Carrier (+15% Spirit) to ${name}!`
        : `Could not verify ${name}'s Bible. Try again.`,
    );
  }

  async function handleResetPin(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!resetTargetId) return;
    const res = await fetch("/api/leader/reset-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: resetTargetId, newPin }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    const name = initialYouth.find((y) => y.id === resetTargetId)?.displayName ?? "";
    setStatusMsg(
      res.ok ? `PIN reset for ${name}. Old sessions revoked.` : body.error ?? "PIN reset failed",
    );
    if (res.ok) setNewPin("");
  }

  async function handleApproveQuestion(questionId: string): Promise<void> {
    const res = await fetch("/api/leader/questions/import", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionIds: [questionId],
        approvalStatus: "APPROVED",
      }),
    });
    if (res.ok) {
      setPendingQuestions((prev) => prev.filter((q) => q.id !== questionId));
      setStatusMsg("Question APPROVED!");
    } else {
      setStatusMsg("Could not approve the question. Try again.");
    }
  }

  async function handleImportJson(e: FormEvent): Promise<void> {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importJson) as unknown;
      const res = await fetch("/api/leader/questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const body = (await res.json().catch(() => ({}))) as {
        importedCount?: number;
        error?: string;
      };
      setStatusMsg(
        res.ok
          ? `Imported ${body.importedCount ?? 0} PENDING questions!`
          : body.error ?? "Import failed",
      );
      if (res.ok) setImportJson("");
    } catch {
      setStatusMsg("Invalid JSON import format");
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 text-ink">
      <div className="no-print flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-wood bg-card p-5">
          <div>
            <p className="text-sm font-bold text-ink-muted">
              Invite: {inviteCode} · Window: {windowStatus} ({overrideMode})
            </p>
            <h1 className="thai-title-safe text-2xl font-bold text-ink">
              Leader Sanctuary Panel — {churchName}
            </h1>
          </div>
          <div className="rounded-2xl border-2 border-gold bg-amber/50 px-5 py-3 text-center">
            <p className="text-sm font-bold text-ink">Church Check-in PIN (5m)</p>
            <p className="font-tabular text-2xl font-bold tracking-widest text-ink">
              {rotatingPin}
            </p>
          </div>
        </header>

        {statusMsg && (
          <p role="status" className="rounded-xl border border-gold bg-amber/40 px-4 py-2.5 text-sm font-bold text-ink">
            {statusMsg}
          </p>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Youth</p>
            <p className="tabular-nums text-xl font-bold">{initialTelemetry.activeYouthCount}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Today Check-ins</p>
            <p className="tabular-nums text-xl font-bold">{initialTelemetry.todayCheckins}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Approved Qs</p>
            <p className="tabular-nums text-xl font-bold">{initialTelemetry.approvedQuestionsCount}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Pending Qs</p>
            <p className="tabular-nums text-xl font-bold">{pendingQuestions.length}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Island Wellbeing</p>
            <p className="tabular-nums text-xl font-bold">{initialTelemetry.islandWellbeingScore}/100</p>
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <h2 className="text-lg font-bold">1. Sanctuary Window & Worship Lock Controls</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Current override: <span className="font-bold text-ink">{overrideMode}</span>. Players see the change immediately.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              aria-pressed={overrideMode === "FORCE_WORSHIP_LOCK"}
              onClick={() => void applyOverride("FORCE_WORSHIP_LOCK")}
              className="min-h-[48px] rounded-xl bg-amber border-2 border-gold px-4 py-2 text-sm font-bold text-ink"
            >
              1-Tap WORSHIP_LOCK
            </button>
            <button
              type="button"
              aria-pressed={overrideMode === "FORCE_OPEN"}
              onClick={() => void applyOverride("FORCE_OPEN")}
              className="min-h-[48px] rounded-xl bg-emerald px-4 py-2 text-sm font-bold text-white"
            >
              Force SANCTUARY_OPEN
            </button>
            <button
              type="button"
              aria-pressed={overrideMode === "FORCE_AT_HOME"}
              onClick={() => void applyOverride("FORCE_AT_HOME")}
              className="min-h-[48px] rounded-xl border border-wood bg-warm px-4 py-2 text-sm font-bold text-ink"
            >
              Force AT_HOME
            </button>
            <button
              type="button"
              aria-pressed={overrideMode === "AUTO"}
              onClick={() => void applyOverride("AUTO")}
              className="min-h-[48px] rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white"
            >
              Reset to AUTO
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <h2 className="text-lg font-bold">2. Sunday Raid & Projector Launcher</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleLaunchRaid("goliath_of_doubt")}
              className="min-h-[48px] rounded-xl bg-coral px-5 py-2.5 text-sm font-bold text-white"
            >
              Launch Sunday Live Raid
            </button>
            {launchedRaid && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gold bg-amber/30 px-4 py-2 text-sm font-semibold">
                <span className="font-tabular">Room: {launchedRaid.roomCode}</span>
                <Link
                  href={`/projector/${launchedRaid.id}?token=${encodeURIComponent(launchedRaid.projectorToken)}`}
                  className="text-sky underline"
                >
                  Open Dark 16:9 Projector
                </Link>
                <Link href={`/raid/${launchedRaid.id}`} className="text-emerald underline">
                  Player Raid View
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">3. Printable Elder QR Cards ({initialWeekKey})</h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[48px] rounded-xl border border-ink bg-warm px-4 py-2 text-sm font-bold text-ink"
            >
              Print A4 Cards (2x4)
            </button>
          </div>

          <form onSubmit={(e) => void handleAddElder(e)} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Elder display name"
              aria-label="Elder display name"
              value={newElderName}
              onChange={(e) => setNewElderName(e.target.value)}
              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-wood bg-parchment px-3.5 text-base"
            />
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-emerald px-5 py-2 text-sm font-bold text-white"
            >
              Add Elder & Card
            </button>
          </form>

          {latestMagicLink && (
            <p className="mt-2 break-all rounded-xl bg-sky/10 px-3.5 py-2 text-sm font-semibold text-sky">
              One-time Elder Magic Link: {latestMagicLink}
            </p>
          )}
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-wood bg-card p-5">
            <h2 className="text-lg font-bold">4. Schedules</h2>
            <form onSubmit={(e) => void handleAddSchedule(e)} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className={LABEL}>
                Day of week
                <select
                  value={schedDay}
                  onChange={(e) => setSchedDay(Number(e.target.value))}
                  className={FIELD}
                >
                  {WEEKDAYS.map((_, i) => (
                    <option key={i} value={i}>
                      {weekdayLabel(i)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                Window mode
                <select
                  value={schedMode}
                  onChange={(e) =>
                    setSchedMode(e.target.value as Exclude<SanctuaryWindowStatus, "AT_HOME">)
                  }
                  className={FIELD}
                >
                  <option value="SANCTUARY_OPEN">SANCTUARY_OPEN</option>
                  <option value="WORSHIP_LOCK">WORSHIP_LOCK</option>
                </select>
              </label>
              <label className={LABEL}>
                Start (24h)
                <input
                  type="time"
                  required
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  className={FIELD}
                />
              </label>
              <label className={LABEL}>
                End (24h)
                <input
                  type="time"
                  required
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  className={FIELD}
                />
              </label>
              <button
                type="submit"
                className="min-h-[48px] rounded-xl bg-emerald px-4 py-2 text-sm font-bold text-white sm:col-span-2"
              >
                Add Schedule Rule
              </button>
            </form>
            {schedules.length === 0 && (
              <p className="mt-3 text-sm text-ink-muted">No schedule rules yet. Add one above.</p>
            )}
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {schedules.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-warm/60 px-3 py-2">
                  <span>
                    {weekdayLabel(s.dayOfWeek)} · <span className="tabular-nums">{s.startTime}-{s.endTime}</span> · {s.windowMode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSchedule(s.id)}
                    aria-label={`Delete schedule ${weekdayLabel(s.dayOfWeek)} ${s.startTime}-${s.endTime}`}
                    className="min-h-[44px] shrink-0 px-2 font-bold text-coral"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-wood bg-card p-5">
            <h2 className="text-lg font-bold">5. Youth Physical Bible & PIN Reset</h2>
            {initialYouth.length === 0 && (
              <p className="mt-2 text-sm text-ink-muted">No youth have joined yet.</p>
            )}
            <ul className="mt-2 flex max-h-56 flex-col gap-1.5 overflow-y-auto text-sm">
              {initialYouth.map((y) => (
                <li key={y.id} className="flex items-center justify-between gap-2 rounded-xl bg-warm/60 px-3 py-2">
                  <span className="font-semibold">{y.displayName}</span>
                  <button
                    type="button"
                    onClick={() => void handleVerifyBible(y.id)}
                    className="min-h-[44px] shrink-0 rounded-lg bg-emerald px-3 py-1 text-sm font-bold text-white"
                  >
                    Verify Paper Bible (7d)
                  </button>
                </li>
              ))}
            </ul>
            {initialYouth.length > 0 && (
            <form onSubmit={(e) => void handleResetPin(e)} className="mt-3 flex flex-wrap items-end gap-2">
              <label className={`${LABEL} min-w-[10rem] flex-1`}>
                Youth
              <select
                value={resetTargetId}
                onChange={(e) => setResetTargetId(e.target.value)}
                className={FIELD}
              >
                {initialYouth.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.displayName}
                  </option>
                ))}
              </select>
              </label>
              <label className={`${LABEL} w-32`}>
                New 6-digit PIN
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="off"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className={`${FIELD} font-tabular tracking-widest`}
              />
              </label>
              <button
                type="submit"
                className="min-h-[48px] rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white"
              >
                Reset PIN
              </button>
            </form>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <h2 className="text-lg font-bold">6. Question Approval Queue & Importer</h2>
          {pendingQuestions.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {pendingQuestions.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-2 rounded-xl bg-warm/60 px-3 py-2">
                  <span>
                    {q.promptTh} ({q.bookId} {q.chapter}:{q.verseStart})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleApproveQuestion(q.id)}
                    className="min-h-[44px] shrink-0 rounded-lg bg-emerald px-3 py-1 font-bold text-white"
                  >
                    Approve
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => void handleImportJson(e)} className="mt-3 flex flex-col gap-2">
            <textarea
              rows={4}
              placeholder='{"questions":[...]} (full verseText forbidden)'
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              aria-label="Question import JSON"
              className="w-full rounded-xl border border-wood bg-parchment p-2.5 font-mono text-sm"
            />
            <button
              type="submit"
              className="min-h-[48px] self-start rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white"
            >
              Import JSON Questions (PENDING)
            </button>
          </form>
        </section>
      </div>

      {/* A4 2x4 (85x55mm) Printable Elder QR Cards */}
      <section className="elder-print-grid mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <article
            key={card.elderId}
            className="elder-print-card flex items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3 text-ink"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={card.qrDataUrl}
              alt={`Elder QR ${card.displayName}`}
              className="h-24 w-24 shrink-0 object-contain"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase">{churchName}</p>
              <h3 className="text-base font-bold">{card.displayName}</h3>
              <p className="tabular-nums text-xs font-semibold">
                Week {card.weekKey} · Code: {card.backupCode}
              </p>
              <p className="mt-1 text-xs font-medium">
                Scan for Elder Blessing (+10 HP Raid)
              </p>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
