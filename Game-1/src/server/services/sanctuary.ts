import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getChurchSanctuaryWindow } from "@/server/services/cipher";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import {
  isWithinGeofence,
  verifyRotatingPin,
} from "@/domain/sanctuary/presence";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";
import type {
  LatLng,
  SanctuaryWindowEvaluation,
} from "@/domain/shared/types";

const FORBIDDEN_GPS_QUERY_KEYS = new Set([
  "lat",
  "lng",
  "latitude",
  "longitude",
]);

export function hasForbiddenGpsQueryParams(req: Request): boolean {
  try {
    const url = new URL(req.url);
    for (const key of url.searchParams.keys()) {
      if (FORBIDDEN_GPS_QUERY_KEYS.has(key.toLowerCase())) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export interface SanctuaryStatusView {
  sanctuaryWindow: SanctuaryWindowEvaluation;
  dayKey: string;
  weekKey: string;
  checkedInToday: boolean;
  physicalBibleVerifiedToday: boolean;
  nearSanctuary: boolean;
}

export async function getSanctuaryStatus(
  user: DbUserRecord,
  arrivalCoords?: LatLng | null,
  nowUtc: Date = new Date(),
): Promise<SanctuaryStatusView> {
  const dayKey = dayKeyBkk(nowUtc);
  const weekKey = weekKeyBkk(nowUtc);
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);

  const [church] = await db
    .select({
      latApprox: schema.churches.latApprox,
      lngApprox: schema.churches.lngApprox,
      geofenceRadiusM: schema.churches.geofenceRadiusM,
    })
    .from(schema.churches)
    .where(eq(schema.churches.id, user.churchId));

  const [todayCheckin] = await db
    .select({
      id: schema.sanctuaryCheckins.id,
      physicalBibleVerified: schema.sanctuaryCheckins.physicalBibleVerified,
    })
    .from(schema.sanctuaryCheckins)
    .where(
      and(
        eq(schema.sanctuaryCheckins.userId, user.id),
        eq(schema.sanctuaryCheckins.dayKey, dayKey),
      ),
    );

  // Computed strictly in memory and never persisted or logged
  const nearSanctuary = Boolean(
    arrivalCoords &&
      church &&
      church.latApprox !== null &&
      church.lngApprox !== null &&
      isWithinGeofence(
        arrivalCoords,
        { lat: church.latApprox, lng: church.lngApprox },
        church.geofenceRadiusM,
      ),
  );

  return {
    sanctuaryWindow,
    dayKey,
    weekKey,
    checkedInToday: Boolean(todayCheckin),
    physicalBibleVerifiedToday: Boolean(todayCheckin?.physicalBibleVerified),
    nearSanctuary,
  };
}

export async function performSanctuaryCheckin(
  user: DbUserRecord,
  input: { pin: string; arrivalCoords?: LatLng | null },
  nowUtc: Date = new Date(),
): Promise<
  | {
      ok: true;
      data: {
        checkin: {
          id: string;
          dayKey: string;
          weekKey: string;
          method: "QR_PIN" | "QR_WITH_GPS";
          checkedInAt: Date;
        };
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);
  if (sanctuaryWindow.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; check-in resumes after service.",
    };
  }
  if (sanctuaryWindow.status !== "SANCTUARY_OPEN") {
    return {
      ok: false,
      status: 409,
      code: "SANCTUARY_CLOSED",
      error: "Sanctuary check-in is only available during SANCTUARY_OPEN hours.",
    };
  }

  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, user.churchId));

  if (!church) {
    return {
      ok: false,
      status: 404,
      code: "CHURCH_NOT_FOUND",
      error: "Church not found",
    };
  }

  if (!verifyRotatingPin(church.qrSecret, input.pin, nowUtc)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_CHECKIN_PIN",
      error: "Invalid or expired church check-in PIN",
    };
  }

  const dayKey = dayKeyBkk(nowUtc);
  const weekKey = weekKeyBkk(nowUtc);

  const gpsVerifiedInMemory = Boolean(
    input.arrivalCoords &&
      church.latApprox !== null &&
      church.lngApprox !== null &&
      isWithinGeofence(
        input.arrivalCoords,
        { lat: church.latApprox, lng: church.lngApprox },
        church.geofenceRadiusM,
      ),
  );
  const method = gpsVerifiedInMemory ? "QR_WITH_GPS" : "QR_PIN";

  try {
    const created = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: schema.sanctuaryCheckins.id })
        .from(schema.sanctuaryCheckins)
        .where(
          and(
            eq(schema.sanctuaryCheckins.userId, user.id),
            eq(schema.sanctuaryCheckins.dayKey, dayKey),
          ),
        );

      if (existing) {
        return null;
      }

      const [inserted] = await tx
        .insert(schema.sanctuaryCheckins)
        .values({
          userId: user.id,
          churchId: user.churchId,
          dayKey,
          weekKey,
          method,
          physicalBibleVerified: false,
          checkedInAt: nowUtc,
        })
        .returning();

      if (!inserted) {
        throw new Error("Failed to insert sanctuary checkin");
      }

      // Strictly zero GPS coordinates in telemetry props
      await tx.insert(schema.telemetryEvents).values({
        churchId: user.churchId,
        userId: user.id,
        eventName: "sanctuary_checkin_completed",
        propsJson: sanitizeTelemetryProps({
          dayKey,
          weekKey,
          method,
        }),
      });

      return inserted;
    });

    if (!created) {
      return {
        ok: false,
        status: 409,
        code: "ALREADY_CHECKED_IN_TODAY",
        error: "Already checked in at church today",
      };
    }

    return {
      ok: true,
      data: {
        checkin: {
          id: created.id,
          dayKey: created.dayKey,
          weekKey: created.weekKey,
          method: created.method,
          checkedInAt: created.checkedInAt,
        },
      },
    };
  } catch (err: unknown) {
    const pgCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (pgCode === "23505") {
      return {
        ok: false,
        status: 409,
        code: "ALREADY_CHECKED_IN_TODAY",
        error: "Already checked in at church today",
      };
    }
    throw err;
  }
}
