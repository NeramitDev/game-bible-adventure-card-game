import { bangkokDateTimeToUtc, getBangkokParts } from "@/domain/shared/time";
import type {
  LocalizedText,
  OverrideMode,
  SanctuaryScheduleRule,
  SanctuaryWindowEvaluation,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

const OVERRIDE_STATUS_MAP: Record<
  Exclude<OverrideMode, "AUTO">,
  SanctuaryWindowStatus
> = {
  FORCE_OPEN: "SANCTUARY_OPEN",
  FORCE_WORSHIP_LOCK: "WORSHIP_LOCK",
  FORCE_AT_HOME: "AT_HOME",
};

const OVERRIDE_LABELS: Record<Exclude<OverrideMode, "AUTO">, LocalizedText> = {
  FORCE_OPEN: {
    th: "เปิดช่วงพิเศษโดยพี่เลี้ยง",
    en: "Opened by Leader Override",
  },
  FORCE_WORSHIP_LOCK: {
    th: "ช่วงโฟกัสนมัสการ (ล็อกโดยพี่เลี้ยง)",
    en: "Worship Focus (Leader Lock)",
  },
  FORCE_AT_HOME: {
    th: "โหมดเล่นที่บ้าน (โดยพี่เลี้ยง)",
    en: "At-Home Mode (Leader Override)",
  },
};

function findNextOpenAtUtc(
  nowUtc: Date,
  schedules: readonly SanctuaryScheduleRule[]
): Date | null {
  const enabledOpens = schedules.filter(
    (s) => s.isEnabled && s.windowMode === "SANCTUARY_OPEN"
  );
  if (enabledOpens.length === 0) return null;

  const baseParts = getBangkokParts(nowUtc);
  let earliest: Date | null = null;

  for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
    const probeDate = new Date(
      Date.UTC(baseParts.year, baseParts.month - 1, baseParts.day + dayOffset)
    );
    const probeDow = probeDate.getUTCDay();
    const y = probeDate.getUTCFullYear();
    const m = probeDate.getUTCMonth() + 1;
    const d = probeDate.getUTCDate();

    for (const rule of enabledOpens) {
      if (rule.dayOfWeek !== probeDow) continue;
      const candidate = bangkokDateTimeToUtc(y, m, d, rule.startTime);
      if (candidate.getTime() > nowUtc.getTime()) {
        if (earliest === null || candidate.getTime() < earliest.getTime()) {
          earliest = candidate;
        }
      }
    }
  }

  return earliest;
}

/**
 * Server-authoritative 3-state Sanctuary Window evaluator (Asia/Bangkok):
 * Non-expired Override > Recurring Schedule (WORSHIP_LOCK beats SANCTUARY_OPEN) > AT_HOME.
 */
export function evaluateSanctuaryWindow(input: {
  nowUtc: Date;
  overrideMode: OverrideMode;
  overrideExpiresAt: Date | null;
  schedules: readonly SanctuaryScheduleRule[];
}): SanctuaryWindowEvaluation {
  const { nowUtc, overrideMode, overrideExpiresAt, schedules } = input;
  const nextOpenAtUtc = findNextOpenAtUtc(nowUtc, schedules);

  const overrideActive =
    overrideMode !== "AUTO" &&
    (overrideExpiresAt === null || nowUtc.getTime() < overrideExpiresAt.getTime());

  if (overrideActive) {
    return {
      status: OVERRIDE_STATUS_MAP[overrideMode],
      activeLabel: OVERRIDE_LABELS[overrideMode],
      nextOpenAtUtc,
    };
  }

  const nowParts = getBangkokParts(nowUtc);
  const matching = schedules.filter(
    (rule) =>
      rule.isEnabled &&
      rule.dayOfWeek === nowParts.dayOfWeek &&
      rule.startTime <= nowParts.hhmm &&
      nowParts.hhmm < rule.endTime
  );

  const worshipMatch = matching.find((r) => r.windowMode === "WORSHIP_LOCK");
  if (worshipMatch) {
    return {
      status: "WORSHIP_LOCK",
      activeLabel: worshipMatch.labelI18n,
      nextOpenAtUtc,
    };
  }

  const openMatch = matching.find((r) => r.windowMode === "SANCTUARY_OPEN");
  if (openMatch) {
    return {
      status: "SANCTUARY_OPEN",
      activeLabel: openMatch.labelI18n,
      nextOpenAtUtc,
    };
  }

  return {
    status: "AT_HOME",
    activeLabel: null,
    nextOpenAtUtc,
  };
}
