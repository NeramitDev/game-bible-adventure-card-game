import { describe, expect, it } from "vitest";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";
import {
  refundLampOil,
  resolveDailyLampOil,
  spendLampOil,
} from "@/domain/economy/lamp-oil";
import { evaluateSanctuaryWindow } from "@/domain/sanctuary/scheduler";
import {
  generateElderBackupCode,
  generateElderWeeklyToken,
  generateRotatingPin,
  haversineMeters,
  isWithinGeofence,
  verifyElderWeeklyToken,
  verifyRotatingPin,
} from "@/domain/sanctuary/presence";
import type { SanctuaryScheduleRule } from "@/domain/shared/types";

const SAMPLE_SCHEDULES: SanctuaryScheduleRule[] = [
  {
    id: "sun-pre",
    dayOfWeek: 0,
    startTime: "08:30",
    endTime: "09:45",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "ก่อนนมัสการ", en: "Pre-Service" },
    isEnabled: true,
  },
  {
    id: "sun-worship",
    dayOfWeek: 0,
    startTime: "09:45",
    endTime: "11:30",
    windowMode: "WORSHIP_LOCK",
    labelI18n: { th: "นมัสการ", en: "Worship" },
    isEnabled: true,
  },
  {
    id: "sun-overlap-open",
    dayOfWeek: 0,
    startTime: "10:00",
    endTime: "11:00",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "เปิดซ้อน", en: "Overlapping Open" },
    isEnabled: true,
  },
  {
    id: "sat-disabled",
    dayOfWeek: 6,
    startTime: "13:00",
    endTime: "17:00",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "ปิดใช้งาน", en: "Disabled Slot" },
    isEnabled: false,
  },
];

describe("Task 3: Economy, Canonical weekKeyBkk(), Scheduler & Presence", () => {
  it("computes Bangkok calendar dayKeyBkk and Monday-start ISO weekKeyBkk across boundaries", () => {
    // Sun 2026-11-29 23:59:59 ICT == 2026-11-29T16:59:59Z
    const sunEndBkk = new Date("2026-11-29T16:59:59.000Z");
    // Mon 2026-11-30 00:00:00 ICT == 2026-11-29T17:00:00Z
    const monStartBkk = new Date("2026-11-29T17:00:00.000Z");

    expect(dayKeyBkk(sunEndBkk)).toBe("2026-11-29");
    expect(dayKeyBkk(monStartBkk)).toBe("2026-11-30");
    expect(weekKeyBkk(sunEndBkk)).toBe("2026-W48");
    expect(weekKeyBkk(monStartBkk)).toBe("2026-W49");

    // Cross-year ISO week: Mon 2025-12-29 ICT -> 2026-W01
    expect(weekKeyBkk(new Date("2025-12-29T05:00:00.000Z"))).toBe("2026-W01");
  });

  it("resets Lamp Oil at 00:00 Asia/Bangkok non-stackably and detects Grace Return >= 3 days", () => {
    const beforeMidnight = new Date("2026-11-29T16:59:59.000Z");
    const sameDay = resolveDailyLampOil(
      { lampOil: 1, lastOilResetDate: "2026-11-29", lastActiveDate: "2026-11-29" },
      beforeMidnight
    );
    expect(sameDay.lampOil).toBe(1);
    expect(sameDay.graceReturnDaysAway).toBeNull();

    const afterMidnight = new Date("2026-11-29T17:00:00.000Z"); // 2026-11-30 ICT
    const resetDay = resolveDailyLampOil(
      { lampOil: 2, lastOilResetDate: "2026-11-25", lastActiveDate: "2026-11-25" },
      afterMidnight
    );
    expect(resetDay.lampOil).toBe(3); // non-stackable
    expect(resetDay.resetDateBkk).toBe("2026-11-30");
    expect(resetDay.graceReturnDaysAway).toBe(5);
    expect(resetDay.isSabbathRest).toBe(false);
  });

  it("enforces Lamp Oil spend and clamped refund rules by mode", () => {
    expect(spendLampOil(1, "PVE")).toEqual({
      ok: true,
      nextOil: 0,
      sabbathTriggered: true,
    });
    expect(spendLampOil(0, "PVP_SHARED_BOSS")).toEqual({
      ok: false,
      nextOil: 0,
      sabbathTriggered: true,
    });
    expect(spendLampOil(0, "SPARRING")).toEqual({
      ok: true,
      nextOil: 0,
      sabbathTriggered: false,
    });
    expect(spendLampOil(0, "RAID")).toEqual({
      ok: true,
      nextOil: 0,
      sabbathTriggered: false,
    });

    expect(refundLampOil(3, "PVE")).toBe(3);
    expect(refundLampOil(1, "PVP_SHARED_BOSS")).toBe(2);
    expect(refundLampOil(1, "SPARRING")).toBe(1);
  });

  it("evaluates 3-state Sanctuary Window precedence (override > WORSHIP_LOCK > SANCTUARY_OPEN > AT_HOME)", () => {
    // Sunday 10:15 ICT (03:15Z): overlaps SANCTUARY_OPEN + WORSHIP_LOCK -> WORSHIP_LOCK wins
    const sunWorship = new Date("2026-11-29T03:15:00.000Z");
    const evalOverlap = evaluateSanctuaryWindow({
      nowUtc: sunWorship,
      overrideMode: "AUTO",
      overrideExpiresAt: null,
      schedules: SAMPLE_SCHEDULES,
    });
    expect(evalOverlap.status).toBe("WORSHIP_LOCK");

    // Active FORCE_OPEN overrides WORSHIP_LOCK
    const evalOverride = evaluateSanctuaryWindow({
      nowUtc: sunWorship,
      overrideMode: "FORCE_OPEN",
      overrideExpiresAt: new Date("2026-11-29T04:00:00.000Z"),
      schedules: SAMPLE_SCHEDULES,
    });
    expect(evalOverride.status).toBe("SANCTUARY_OPEN");

    // Expired FORCE_OPEN falls back to schedule (WORSHIP_LOCK)
    const evalExpired = evaluateSanctuaryWindow({
      nowUtc: sunWorship,
      overrideMode: "FORCE_OPEN",
      overrideExpiresAt: new Date("2026-11-29T03:00:00.000Z"),
      schedules: SAMPLE_SCHEDULES,
    });
    expect(evalExpired.status).toBe("WORSHIP_LOCK");

    // Disabled Saturday rule -> AT_HOME with nextOpenAtUtc pointing to Sunday 08:30 ICT
    const satAfternoon = new Date("2026-11-28T07:00:00.000Z"); // Sat 14:00 ICT
    const evalAtHome = evaluateSanctuaryWindow({
      nowUtc: satAfternoon,
      overrideMode: "AUTO",
      overrideExpiresAt: null,
      schedules: SAMPLE_SCHEDULES,
    });
    expect(evalAtHome.status).toBe("AT_HOME");
    expect(evalAtHome.nextOpenAtUtc?.toISOString()).toBe("2026-11-29T01:30:00.000Z");
  });

  it("verifies Haversine geofence, 5-min rotating PIN, and read-only Elder weekly QR tokens", () => {
    const church = { lat: 13.7563, lng: 100.5018 };
    const inside = { lat: 13.7571, lng: 100.5018 }; // ~89m north
    const outside = { lat: 13.7595, lng: 100.5018 }; // ~355m north

    expect(haversineMeters(church, inside)).toBeLessThan(120);
    expect(isWithinGeofence(inside, church, 200)).toBe(true);
    expect(isWithinGeofence(outside, church, 200)).toBe(false);

    const secret = "church-test-secret-32-chars-long";
    const t0 = new Date("2026-11-29T02:02:00.000Z");
    const tPrevGrace = new Date("2026-11-29T02:06:00.000Z"); // +4m (next bucket)
    const tExpired = new Date("2026-11-29T02:12:00.000Z"); // +10m (2 buckets later)

    const pin = generateRotatingPin(secret, t0, 5);
    expect(pin).toMatch(/^\d{6}$/);
    expect(verifyRotatingPin(secret, pin, t0, 5)).toBe(true);
    expect(verifyRotatingPin(secret, pin, tPrevGrace, 5)).toBe(true);
    expect(verifyRotatingPin(secret, pin, tExpired, 5)).toBe(false);
    expect(verifyRotatingPin(secret, "000000", t0, 5)).toBe(
      pin === "000000"
    );

    const elderId = "elder-somchai-01";
    const week = "2026-W49";
    const token = generateElderWeeklyToken(secret, elderId, week);
    expect(verifyElderWeeklyToken(secret, token, elderId, week)).toBe(true);
    expect(verifyElderWeeklyToken(secret, token, elderId, "2026-W50")).toBe(false);

    const backup = generateElderBackupCode(secret, elderId, week);
    expect(backup).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  });
});
