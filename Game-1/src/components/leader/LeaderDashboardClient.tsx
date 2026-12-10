"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import bossesCatalog from "@/content/bosses.json";
import { mapApiError } from "@/lib/error-messages";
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
  format?: "MCQ_4" | "TRUE_FALSE";
  promptTh: string;
  promptEn?: string;
  optionsI18n?: Array<{ th: string; en: string }>;
  correctIndex?: number;
  bookId: string;
  chapter: number;
  verseStart: number;
}

type ConfirmAction =
  | { type: "RESET_PIN"; userId: string; displayName: string }
  | { type: "DELETE_SCHEDULE"; scheduleId: string; label: string }
  | null;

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
  const [rotatingPinState, setRotatingPinState] = useState(rotatingPin);
  const [overrideMode, setOverrideMode] =
    useState<OverrideMode>(initialOverrideMode);
  const [overrideExpiresMin, setOverrideExpiresMin] = useState<string>("");
  const [windowStatus, setWindowStatus] =
    useState<SanctuaryWindowStatus>(initialWindowStatus);
  const [schedules, setSchedules] = useState<ScheduleItem[]>(initialSchedules);
  const [cards, setCards] = useState<PrintableElderCard[]>(initialCards);
  const [youthList, setYouthList] = useState<YouthSummary[]>(initialYouth);
  const [pendingQuestions, setPendingQuestions] = useState<PendingQuestionItem[]>(
    initialPendingQuestions,
  );
  const [telemetry, setTelemetry] = useState(initialTelemetry);
  const [raidBossId, setRaidBossId] = useState<BossId>("goliath_of_doubt");
  const [newElderName, setNewElderName] = useState("");
  const [latestMagicLink, setLatestMagicLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [launchedRaid, setLaunchedRaid] = useState<{
    id: string;
    roomCode: string;
    projectorToken: string;
  } | null>(null);
  const [importPayload, setImportPayload] = useState("");
  const [importMode, setImportMode] = useState<"json" | "csv">("json");
  const [resetTargetId, setResetTargetId] = useState(initialYouth[0]?.id ?? "");
  const [newPin, setNewPin] = useState("");
  const [schedDay, setSchedDay] = useState(0);
  const [schedStart, setSchedStart] = useState("09:45");
  const [schedEnd, setSchedEnd] = useState("11:30");
  const [schedMode, setSchedMode] =
    useState<Exclude<SanctuaryWindowStatus, "AT_HOME">>("WORSHIP_LOCK");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: "info" | "error"; text: string } | null>(
    null,
  );
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  async function refreshTelemetry(): Promise<void> {
    try {
      const res = await fetch("/api/leader/telemetry");
      if (!res.ok) return;
      const data = (await res.json()) as {
        rotatingPin?: string;
        sanctuaryWindow?: { status: SanctuaryWindowStatus };
        activeYouthCount?: number;
        todayCheckins?: number;
        pendingQuestionsCount?: number;
        approvedQuestionsCount?: number;
        islandWellbeingScore?: number;
        islandXp?: number;
      };
      if (data.rotatingPin) setRotatingPinState(data.rotatingPin);
      if (data.sanctuaryWindow?.status) setWindowStatus(data.sanctuaryWindow.status);
      setTelemetry((prev) => ({
        activeYouthCount: data.activeYouthCount ?? prev.activeYouthCount,
        todayCheckins: data.todayCheckins ?? prev.todayCheckins,
        pendingQuestionsCount: data.pendingQuestionsCount ?? prev.pendingQuestionsCount,
        approvedQuestionsCount: data.approvedQuestionsCount ?? prev.approvedQuestionsCount,
        islandWellbeingScore: data.islandWellbeingScore ?? prev.islandWellbeingScore,
        islandXp: data.islandXp ?? prev.islandXp,
      }));
    } catch {
      // ignore background poll failures
    }
  }

  useEffect(() => {
    const timer = setInterval(() => {
      void refreshTelemetry();
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  async function handleSignOut(): Promise<void> {
    setBusyAction("signout");
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
      window.location.assign("/login");
    } finally {
      setBusyAction(null);
    }
  }

  async function applyOverride(mode: OverrideMode): Promise<void> {
    if (busyAction) return;
    setBusyAction(`override:${mode}`);
    setStatusMsg(null);
    const parsedMinutes = overrideExpiresMin ? Number.parseInt(overrideExpiresMin, 10) : undefined;
    try {
      const res = await fetch("/api/leader/override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          overrideMode: mode,
          ...(mode !== "AUTO" && parsedMinutes ? { expiresInMinutes: parsedMinutes } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        overrideMode?: OverrideMode;
        sanctuaryWindow?: { status: SanctuaryWindowStatus };
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: body.error ?? mapApiError(body.code, "en", "Override failed", "Override failed"),
        });
        return;
      }
      setOverrideMode(body.overrideMode ?? mode);
      if (body.sanctuaryWindow?.status) {
        setWindowStatus(body.sanctuaryWindow.status);
      }
      setStatusMsg({
        kind: "info",
        text: `Override updated: ${mode}${mode !== "AUTO" && parsedMinutes ? ` (${parsedMinutes}m)` : ""}`,
      });
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while updating override." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLaunchRaid(bossId: BossId = raidBossId): Promise<void> {
    if (busyAction) return;
    setBusyAction("raid");
    setStatusMsg(null);
    try {
      const res = await fetch("/api/raids", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bossId }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        raid?: { id: string; roomCode: string };
        projectorToken?: string;
        error?: string;
      };
      if (!res.ok || !body.raid || !body.projectorToken) {
        setStatusMsg({
          kind: "error",
          text: body.error ?? mapApiError(body.code, "en", "Could not launch Raid", "Could not launch Raid"),
        });
        return;
      }
      setLaunchedRaid({
        id: body.raid.id,
        roomCode: body.raid.roomCode,
        projectorToken: body.projectorToken,
      });
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while launching Raid." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddElder(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (busyAction || !newElderName.trim()) return;
    setBusyAction("add_elder");
    setStatusMsg(null);
    try {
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
        setStatusMsg({ kind: "error", text: body.error ?? "Failed to add elder" });
        return;
      }
      setCards((prev) => [...prev, body.card!]);
      setLatestMagicLink(body.magicLinkPath ?? null);
      setCopiedLink(false);
      setNewElderName("");
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while adding elder." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleManageElder(
    elderId: string,
    action: "ROTATE_LINK" | "DEACTIVATE",
  ): Promise<void> {
    if (busyAction) return;
    setBusyAction(`elder:${elderId}`);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/leader/elders/print-cards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ elderId, action }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        displayName?: string;
        magicLinkPath?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg({ kind: "error", text: body.error ?? "Failed to update elder" });
        return;
      }
      if (action === "ROTATE_LINK" && body.magicLinkPath) {
        setLatestMagicLink(body.magicLinkPath);
        setCopiedLink(false);
        setStatusMsg({
          kind: "info",
          text: `Rotated one-time Elder magic link for ${body.displayName ?? "Elder"}. Old link revoked.`,
        });
      } else if (action === "DEACTIVATE") {
        setCards((prev) => prev.filter((c) => c.elderId !== elderId));
        setStatusMsg({ kind: "info", text: "Elder card deactivated." });
      }
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while updating elder." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddSchedule(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (busyAction) return;
    if (schedStart >= schedEnd) {
      setStatusMsg({ kind: "error", text: "Schedule start time must be earlier than end time." });
      return;
    }
    setBusyAction("add_schedule");
    setStatusMsg(null);
    try {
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
        setStatusMsg({ kind: "error", text: body.error ?? "Failed to create schedule" });
        return;
      }
      setSchedules((prev) => [...prev, body.schedule!]);
      setStatusMsg({ kind: "info", text: "Schedule rule added." });
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while adding schedule." });
    } finally {
      setBusyAction(null);
    }
  }

  async function executeDeleteSchedule(scheduleId: string): Promise<void> {
    if (busyAction) return;
    setBusyAction(`del_sched:${scheduleId}`);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/leader/schedules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduleId }),
      });
      if (res.ok) {
        setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
        setStatusMsg({ kind: "info", text: "Schedule deleted." });
      } else {
        setStatusMsg({ kind: "error", text: "Could not delete the schedule. Try again." });
      }
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while deleting schedule." });
    } finally {
      setBusyAction(null);
      setConfirmAction(null);
    }
  }

  async function handleVerifyBible(userId: string): Promise<void> {
    if (busyAction) return;
    setBusyAction(`verify:${userId}`);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/leader/bible-verify/${userId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = (await res.json().catch(() => ({}))) as {
        swordCarrierUntil?: string;
        error?: string;
      };
      const name = youthList.find((y) => y.id === userId)?.displayName ?? "";
      if (!res.ok) {
        setStatusMsg({ kind: "error", text: body.error ?? `Could not verify ${name}'s Bible.` });
        return;
      }
      const nextUntil =
        body.swordCarrierUntil ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      setYouthList((prev) =>
        prev.map((y) => (y.id === userId ? { ...y, swordCarrierUntil: nextUntil } : y)),
      );
      setStatusMsg({
        kind: "info",
        text: `Granted 7-day Sword Carrier (+15% Spirit) to ${name}!`,
      });
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while verifying paper Bible." });
    } finally {
      setBusyAction(null);
    }
  }

  async function executeResetPin(userId: string, displayName: string): Promise<void> {
    if (busyAction || !userId) return;
    setBusyAction("reset_pin");
    setStatusMsg(null);
    try {
      const res = await fetch("/api/leader/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: userId, newPin }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatusMsg({ kind: "error", text: body.error ?? "PIN reset failed" });
        return;
      }
      setStatusMsg({
        kind: "info",
        text: `PIN reset for ${displayName}. Old sessions revoked.`,
      });
      setNewPin("");
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while resetting PIN." });
    } finally {
      setBusyAction(null);
      setConfirmAction(null);
    }
  }

  async function handleReviewQuestion(
    questionId: string,
    approvalStatus: "APPROVED" | "REJECTED",
  ): Promise<void> {
    if (busyAction) return;
    setBusyAction(`q:${questionId}`);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/leader/questions/import", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionIds: [questionId],
          approvalStatus,
        }),
      });
      if (res.ok) {
        setPendingQuestions((prev) => prev.filter((q) => q.id !== questionId));
        if (approvalStatus === "APPROVED") {
          setTelemetry((prev) => ({
            ...prev,
            approvedQuestionsCount: prev.approvedQuestionsCount + 1,
          }));
        }
        setStatusMsg({ kind: "info", text: `Question ${approvalStatus}!` });
      } else {
        setStatusMsg({ kind: "error", text: "Could not update question status. Try again." });
      }
    } catch {
      setStatusMsg({ kind: "error", text: "Network error while updating question status." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportPayload(text);
      if (file.name.toLowerCase().endsWith(".csv") || !text.trimStart().startsWith("{")) {
        setImportMode("csv");
      } else {
        setImportMode("json");
      }
    } catch {
      setStatusMsg({ kind: "error", text: "Could not read selected file." });
    }
  }

  async function handleImportQuestions(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (busyAction || !importPayload.trim()) return;
    setBusyAction("import");
    setStatusMsg(null);
    try {
      let res: Response;
      if (importMode === "csv") {
        res = await fetch("/api/leader/questions/import", {
          method: "POST",
          headers: { "Content-Type": "text/csv" },
          body: importPayload,
        });
      } else {
        const parsed = JSON.parse(importPayload) as unknown;
        res = await fetch("/api/leader/questions/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
      }
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        importedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: body.error ?? mapApiError(body.code, "en", "Import failed", "Import failed"),
        });
        return;
      }
      setStatusMsg({
        kind: "info",
        text: `Imported ${body.importedCount ?? 0} PENDING questions!`,
      });
      setImportPayload("");
      await refreshTelemetry();
    } catch {
      setStatusMsg({ kind: "error", text: "Invalid JSON or network error during import." });
    } finally {
      setBusyAction(null);
    }
  }

  const nowMs = Date.now();
  const fullMagicLink =
    latestMagicLink && typeof window !== "undefined"
      ? `${window.location.origin}${latestMagicLink}`
      : latestMagicLink;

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
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-wood bg-parchment px-3 text-xs font-bold text-ink hover:bg-warm"
              >
                Home Hub
              </Link>
              <button
                type="button"
                onClick={() => void refreshTelemetry()}
                className="min-h-[44px] rounded-xl border border-wood bg-warm px-3 text-xs font-bold text-ink hover:bg-parchment"
              >
                Refresh Stats & PIN
              </button>
              <button
                type="button"
                disabled={busyAction === "signout"}
                onClick={() => void handleSignOut()}
                className="min-h-[44px] rounded-xl border border-coral/50 bg-coral/10 px-3 text-xs font-bold text-coral"
              >
                Sign Out
              </button>
            </div>
          </div>
          <div className="rounded-2xl border-2 border-gold bg-amber/50 px-5 py-3 text-center">
            <p className="text-sm font-bold text-ink">Church Check-in PIN (5m)</p>
            <p className="font-tabular text-2xl font-bold tracking-widest text-ink">
              {rotatingPinState}
            </p>
          </div>
        </header>

        {statusMsg && (
          <p
            role={statusMsg.kind === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-2.5 text-sm font-bold text-ink ${
              statusMsg.kind === "error"
                ? "border-coral bg-coral/10 text-coral"
                : "border-gold bg-amber/40"
            }`}
          >
            {statusMsg.text}
          </p>
        )}

        {confirmAction && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm sensitive action"
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border-2 border-gold bg-card p-6 shadow-lg">
              <h2 className="text-lg font-bold text-ink">
                {confirmAction.type === "RESET_PIN"
                  ? `Confirm PIN Reset for ${confirmAction.displayName}`
                  : "Confirm Schedule Deletion"}
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                {confirmAction.type === "RESET_PIN"
                  ? `Resetting PIN for "${confirmAction.displayName}" will immediately sign them out of all active devices.`
                  : `Delete schedule "${confirmAction.label}"?`}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[44px] rounded-xl border border-wood bg-warm px-4 text-sm font-bold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    if (confirmAction.type === "RESET_PIN") {
                      void executeResetPin(confirmAction.userId, confirmAction.displayName);
                    } else {
                      void executeDeleteSchedule(confirmAction.scheduleId);
                    }
                  }}
                  className="min-h-[44px] rounded-xl bg-coral px-4 text-sm font-bold text-white"
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Youth</p>
            <p className="tabular-nums text-xl font-bold">{telemetry.activeYouthCount}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Today Check-ins</p>
            <p className="tabular-nums text-xl font-bold">{telemetry.todayCheckins}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Approved Qs</p>
            <p className="tabular-nums text-xl font-bold">{telemetry.approvedQuestionsCount}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Pending Qs</p>
            <p className="tabular-nums text-xl font-bold">{pendingQuestions.length}</p>
          </div>
          <div className="rounded-2xl border border-wood bg-card p-3">
            <p className="text-sm text-ink-muted">Island Wellbeing</p>
            <p className="tabular-nums text-xl font-bold">{telemetry.islandWellbeingScore}/100</p>
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">1. Sanctuary Window & Worship Lock Controls</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Current override: <span className="font-bold text-ink">{overrideMode}</span>. Players see the change immediately.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink-muted">
              <span>Override expiry:</span>
              <select
                aria-label="Override duration"
                value={overrideExpiresMin}
                onChange={(e) => setOverrideExpiresMin(e.target.value)}
                className="min-h-[44px] rounded-xl border border-wood bg-parchment px-3 text-sm text-ink"
              >
                <option value="">Manual (Until Reset)</option>
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
                <option value="120">120 minutes</option>
              </select>
            </label>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              disabled={busyAction !== null}
              aria-pressed={overrideMode === "FORCE_WORSHIP_LOCK"}
              onClick={() => void applyOverride("FORCE_WORSHIP_LOCK")}
              className="min-h-[48px] rounded-xl bg-amber border-2 border-gold px-4 py-2 text-sm font-bold text-ink disabled:opacity-60"
            >
              1-Tap WORSHIP_LOCK
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              aria-pressed={overrideMode === "FORCE_OPEN"}
              onClick={() => void applyOverride("FORCE_OPEN")}
              className="min-h-[48px] rounded-xl bg-emerald px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              Force SANCTUARY_OPEN
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              aria-pressed={overrideMode === "FORCE_AT_HOME"}
              onClick={() => void applyOverride("FORCE_AT_HOME")}
              className="min-h-[48px] rounded-xl border border-wood bg-warm px-4 py-2 text-sm font-bold text-ink disabled:opacity-60"
            >
              Force AT_HOME
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              aria-pressed={overrideMode === "AUTO"}
              onClick={() => void applyOverride("AUTO")}
              className="min-h-[48px] rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              Reset to AUTO
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-wood bg-card p-5">
          <h2 className="text-lg font-bold">2. Sunday Raid & Projector Launcher</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-ink-muted">
              <span>Boss:</span>
              <select
                aria-label="Raid Boss"
                value={raidBossId}
                onChange={(e) => setRaidBossId(e.target.value as BossId)}
                className="min-h-[48px] rounded-xl border border-wood bg-parchment px-3 text-sm font-semibold text-ink"
              >
                {bossesCatalog.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name.th} / {b.name.en}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleLaunchRaid(raidBossId)}
              className="min-h-[48px] rounded-xl bg-coral px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
            >
              Launch Sunday Live Raid
            </button>
            {launchedRaid && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gold bg-amber/30 px-4 py-2 text-sm font-semibold">
                <span className="font-tabular">Room: {launchedRaid.roomCode}</span>
                <Link
                  href={`/projector/${launchedRaid.id}?token=${encodeURIComponent(launchedRaid.projectorToken)}`}
                  target="_blank"
                  rel="noopener noreferrer"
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
              disabled={cards.length === 0}
              onClick={() => window.print()}
              className="min-h-[48px] rounded-xl border border-ink bg-warm px-4 py-2 text-sm font-bold text-ink disabled:opacity-50"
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
              disabled={busyAction !== null}
              className="min-h-[48px] rounded-xl bg-emerald px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              Add Elder & Card
            </button>
          </form>

          {latestMagicLink && (
            <div className="mt-3 rounded-xl border border-sky/40 bg-sky/10 px-3.5 py-2.5 text-sm">
              <p className="break-all font-semibold text-sky">
                One-time Elder Magic Link: {latestMagicLink}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (fullMagicLink && navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(fullMagicLink).then(() => {
                        setCopiedLink(true);
                      }).catch(() => {});
                    }
                  }}
                  className="min-h-[44px] rounded-lg border border-sky bg-card px-3 text-xs font-bold text-sky"
                >
                  {copiedLink ? "Copied Full URL!" : "Copy Full Magic Link"}
                </button>
                <span className="text-xs font-medium text-ink-muted">
                  Shown once — share privately with the Elder (90-day token).
                </span>
              </div>
            </div>
          )}

          {cards.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {cards.map((c) => (
                <li
                  key={c.elderId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warm/60 px-3 py-2"
                >
                  <span>
                    <span className="font-bold">{c.displayName}</span> · Code:{" "}
                    <span className="font-tabular font-bold">{c.backupCode}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleManageElder(c.elderId, "ROTATE_LINK")}
                      className="min-h-[44px] rounded-lg border border-sky bg-card px-2.5 text-xs font-bold text-sky"
                    >
                      Rotate Link
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleManageElder(c.elderId, "DEACTIVATE")}
                      className="min-h-[44px] rounded-lg border border-coral/50 bg-card px-2.5 text-xs font-bold text-coral"
                    >
                      Deactivate
                    </button>
                  </div>
                </li>
              ))}
            </ul>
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
                disabled={busyAction !== null}
                className="min-h-[48px] rounded-xl bg-emerald px-4 py-2 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2"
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
                    disabled={busyAction !== null}
                    onClick={() =>
                      setConfirmAction({
                        type: "DELETE_SCHEDULE",
                        scheduleId: s.id,
                        label: `${weekdayLabel(s.dayOfWeek)} ${s.startTime}-${s.endTime}`,
                      })
                    }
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
            {youthList.length === 0 && (
              <p className="mt-2 text-sm text-ink-muted">No youth have joined yet.</p>
            )}
            <ul className="mt-2 flex max-h-56 flex-col gap-1.5 overflow-y-auto text-sm">
              {youthList.map((y) => {
                const isSwordCarrier = Boolean(
                  y.swordCarrierUntil && new Date(y.swordCarrierUntil).getTime() > nowMs,
                );
                return (
                  <li key={y.id} className="flex items-center justify-between gap-2 rounded-xl bg-warm/60 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">{y.displayName}</span>
                      {isSwordCarrier && (
                        <span className="rounded-lg border border-gold bg-amber px-2 py-0.5 text-xs font-bold text-ink">
                          Sword Carrier
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleVerifyBible(y.id)}
                      className="min-h-[44px] shrink-0 rounded-lg bg-emerald px-3 py-1 text-sm font-bold text-white disabled:opacity-60"
                    >
                      Verify Paper Bible (7d)
                    </button>
                  </li>
                );
              })}
            </ul>
            {youthList.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!resetTargetId || !/^\d{6}$/.test(newPin)) return;
                const name = youthList.find((y) => y.id === resetTargetId)?.displayName ?? "Youth";
                setConfirmAction({
                  type: "RESET_PIN",
                  userId: resetTargetId,
                  displayName: name,
                });
              }}
              className="mt-3 flex flex-wrap items-end gap-2"
            >
              <label className={`${LABEL} min-w-[10rem] flex-1`}>
                Youth
              <select
                value={resetTargetId}
                onChange={(e) => setResetTargetId(e.target.value)}
                className={FIELD}
              >
                {youthList.map((y) => (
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
                disabled={busyAction !== null}
                className="min-h-[48px] rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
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
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {pendingQuestions.map((q) => (
                <li key={q.id} className="flex flex-col gap-2 rounded-xl bg-warm/60 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink">
                      {q.promptTh} ({q.bookId} {q.chapter}:{q.verseStart})
                    </p>
                    {q.promptEn && q.promptEn !== q.promptTh && (
                      <p className="text-xs text-ink-muted">{q.promptEn}</p>
                    )}
                    {q.optionsI18n && q.optionsI18n.length > 0 && (
                      <p className="mt-1 text-xs text-ink-muted">
                        Options:{" "}
                        {q.optionsI18n
                          .map((opt, idx) => `${idx === q.correctIndex ? "[✓] " : ""}${opt.th}`)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleReviewQuestion(q.id, "APPROVED")}
                      className="min-h-[44px] rounded-lg bg-emerald px-3 py-1 font-bold text-white disabled:opacity-60"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleReviewQuestion(q.id, "REJECTED")}
                      className="min-h-[44px] rounded-lg border border-coral bg-card px-3 py-1 font-bold text-coral disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => void handleImportQuestions(e)} className="mt-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-1.5 font-semibold text-ink-muted">
                <span>Format:</span>
                <select
                  aria-label="Import format"
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as "json" | "csv")}
                  className="min-h-[44px] rounded-xl border border-wood bg-parchment px-2.5 text-sm text-ink"
                >
                  <option value="json">JSON</option>
                  <option value="csv">CSV</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <span>Upload CSV/JSON:</span>
                <input
                  type="file"
                  accept=".json,.csv,text/csv,application/json"
                  onChange={(e) => void handleImportFile(e)}
                  className="text-xs text-ink"
                />
              </label>
            </div>
            <textarea
              rows={4}
              placeholder={
                importMode === "csv"
                  ? "type,format,promptTh,promptEn,opt0Th,opt0En,opt1Th,opt1En,...,correctIndex,bookId,chapter,verseStart"
                  : '{"questions":[...]} (full verseText forbidden)'
              }
              value={importPayload}
              onChange={(e) => setImportPayload(e.target.value)}
              aria-label="Question import JSON"
              className="w-full rounded-xl border border-wood bg-parchment p-2.5 font-mono text-sm"
            />
            <button
              type="submit"
              disabled={busyAction !== null}
              className="min-h-[48px] self-start rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              Import {importMode.toUpperCase()} Questions (PENDING)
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
              <p className="text-xs font-semibold">
                Week {card.weekKey}
              </p>
              <p className="font-tabular text-sm font-bold tracking-wider">
                Code: {card.backupCode}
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
