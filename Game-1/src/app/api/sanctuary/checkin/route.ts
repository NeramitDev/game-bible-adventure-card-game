import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  checkScopedRateLimit,
  extractClientIp,
  recordScopedFailure,
} from "@/server/auth/pin";
import {
  hasForbiddenGpsQueryParams,
  performSanctuaryCheckin,
} from "@/server/services/sanctuary";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CHECKIN_RATE_WINDOW_MS = 5 * 60_000;
const CHECKIN_USER_MAX_FAILS = 5;
const CHECKIN_IP_MAX_FAILS = 15;

const CheckinSchema = z
  .object({
    pin: z.string().regex(/^\d{6}$/),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
  })
  .refine(
    (v) => (v.lat === undefined) === (v.lng === undefined),
    { message: "Both lat and lng must be provided together" },
  );

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  if (hasForbiddenGpsQueryParams(req)) {
    return NextResponse.json(
      {
        error: "Location fields are forbidden in query parameters",
        code: "GPS_QUERY_FORBIDDEN",
      },
      { status: 400 },
    );
  }

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const clientIp = extractClientIp(req);
  const userRate = checkScopedRateLimit(
    "checkin_user",
    auth.user.id,
    Date.now(),
    CHECKIN_RATE_WINDOW_MS,
  );
  const ipRate = checkScopedRateLimit(
    "checkin_ip",
    clientIp,
    Date.now(),
    CHECKIN_RATE_WINDOW_MS,
  );
  if (userRate.limited || ipRate.limited) {
    const retryAfterSec = Math.max(
      userRate.limited ? userRate.retryAfterSec : 0,
      ipRate.limited ? ipRate.retryAfterSec : 0,
    );
    return NextResponse.json(
      {
        error: "Too many failed check-in attempts. Try again later.",
        code: "CHECKIN_RATE_LIMITED",
        retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid check-in payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const parsed = CheckinSchema.safeParse(body);
  if (!parsed.success) {
    // Strictly omit Zod issues/input values so raw GPS coordinates can never leak
    return NextResponse.json(
      { error: "Invalid check-in payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const arrivalCoords =
    parsed.data.lat !== undefined && parsed.data.lng !== undefined
      ? { lat: parsed.data.lat, lng: parsed.data.lng }
      : null;

  const result = await performSanctuaryCheckin(auth.user, {
    pin: parsed.data.pin,
    arrivalCoords,
  });

  if (!result.ok) {
    if (result.code === "INVALID_CHECKIN_PIN") {
      const nowMs = Date.now();
      const userRec = recordScopedFailure(
        "checkin_user",
        auth.user.id,
        {
          maxAttempts: CHECKIN_USER_MAX_FAILS,
          windowMs: CHECKIN_RATE_WINDOW_MS,
          lockoutMs: CHECKIN_RATE_WINDOW_MS,
        },
        nowMs,
      );
      const ipRec = recordScopedFailure(
        "checkin_ip",
        clientIp,
        {
          maxAttempts: CHECKIN_IP_MAX_FAILS,
          windowMs: CHECKIN_RATE_WINDOW_MS,
          lockoutMs: CHECKIN_RATE_WINDOW_MS,
        },
        nowMs,
      );
      if (userRec.limited || ipRec.limited) {
        const retryAfterSec = Math.max(userRec.retryAfterSec, ipRec.retryAfterSec);
        return NextResponse.json(
          {
            error: "Too many failed check-in attempts. Try again later.",
            code: "CHECKIN_RATE_LIMITED",
            retryAfterSec,
          },
          {
            status: 429,
            headers: { "Retry-After": String(retryAfterSec) },
          },
        );
      }
    }
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 201 });
}
