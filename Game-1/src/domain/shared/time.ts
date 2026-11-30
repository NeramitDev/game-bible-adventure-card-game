const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface BangkokDateParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  hour: number;
  minute: number;
  hhmm: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Extracts wall-clock date/time parts in Asia/Bangkok (fixed UTC+7).
 */
export function getBangkokParts(nowUtc: Date): BangkokDateParts {
  const shifted = new Date(nowUtc.getTime() + BKK_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    hhmm: `${pad2(hour)}:${pad2(minute)}`,
  };
}

/**
 * Returns canonical Bangkok calendar day string (YYYY-MM-DD).
 */
export function dayKeyBkk(nowUtc: Date): string {
  const p = getBangkokParts(nowUtc);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/**
 * Canonical Monday-start ISO week key (YYYY-Www) evaluated in Asia/Bangkok.
 */
export function weekKeyBkk(nowUtc: Date): string {
  const p = getBangkokParts(nowUtc);
  // Create a UTC midnight Date representing the Bangkok local date
  const date = new Date(Date.UTC(p.year, p.month - 1, p.day));
  // ISO day of week: 1 (Mon) .. 7 (Sun)
  const isoDay = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
  // Move to Thursday of the current ISO week to determine the ISO year
  date.setUTCDate(date.getUTCDate() + (4 - isoDay));
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${isoYear}-W${pad2(weekNo)}`;
}

/**
 * Returns whole calendar days elapsed from earlierDayKey (YYYY-MM-DD) to laterDayKey.
 */
export function diffCalendarDays(earlierDayKey: string, laterDayKey: string): number {
  const [y1 = 1970, m1 = 1, d1 = 1] = earlierDayKey.split("-").map(Number);
  const [y2 = 1970, m2 = 1, d2 = 1] = laterDayKey.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / DAY_MS);
}

/**
 * Converts a Bangkok calendar date + HH:MM back into an exact UTC Date.
 */
export function bangkokDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hhmm: string
): Date {
  const [hour = 0, minute = 0] = hhmm.split(":").map(Number);
  const bkkAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  return new Date(bkkAsUtcMs - BKK_OFFSET_MS);
}
