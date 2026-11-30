import { BALANCE } from "@/content/balance";
import { dayKeyBkk, diffCalendarDays } from "@/domain/shared/time";
import type {
  LampOilResolution,
  LampOilState,
  SpendOilMode,
  SpendOilResult,
} from "@/domain/shared/types";

/**
 * Evaluates daily 00:00 Asia/Bangkok Lamp Oil reset (non-stackable cap = 3)
 * and Grace Welcome-Back without punishing missed days.
 */
export function resolveDailyLampOil(
  state: LampOilState,
  nowUtc: Date
): LampOilResolution {
  const todayBkk = dayKeyBkk(nowUtc);
  const needsReset = state.lastOilResetDate !== todayBkk;
  const lampOil = needsReset
    ? BALANCE.MAX_LAMP_OIL
    : Math.max(0, Math.min(BALANCE.MAX_LAMP_OIL, state.lampOil));

  const daysAway = diffCalendarDays(state.lastActiveDate, todayBkk);
  const graceReturnDaysAway =
    daysAway >= BALANCE.GRACE_RETURN_MIN_DAYS ? daysAway : null;

  return {
    lampOil,
    resetDateBkk: todayBkk,
    activeDateBkk: todayBkk,
    graceReturnDaysAway,
    isSabbathRest: lampOil === 0,
  };
}

/**
 * Deducts 1 Lamp Oil for paid daily modes; Friendly Sparring & Sunday Raid cost 0.
 */
export function spendLampOil(
  currentOil: number,
  mode: SpendOilMode
): SpendOilResult {
  if (mode === "SPARRING" || mode === "RAID") {
    return {
      ok: true,
      nextOil: currentOil,
      sabbathTriggered: false,
    };
  }

  if (currentOil <= 0) {
    return {
      ok: false,
      nextOil: 0,
      sabbathTriggered: true,
    };
  }

  const nextOil = currentOil - 1;
  return {
    ok: true,
    nextOil,
    sabbathTriggered: nextOil === 0,
  };
}

/**
 * Refunds 1 Lamp Oil (clamped to MAX_LAMP_OIL) if a paid match is abandoned
 * due to WORSHIP_LOCK; 0-cost modes yield no refund.
 */
export function refundLampOil(currentOil: number, mode: SpendOilMode): number {
  if (mode === "SPARRING" || mode === "RAID") {
    return Math.max(0, Math.min(BALANCE.MAX_LAMP_OIL, currentOil));
  }
  return Math.max(0, Math.min(BALANCE.MAX_LAMP_OIL, currentOil + 1));
}
