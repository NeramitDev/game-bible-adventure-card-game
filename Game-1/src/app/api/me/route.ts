import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/server/db";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth, sanitizeUserProfile } from "@/server/auth/guards";
import {
  checkScopedRateLimit,
  extractClientIp,
  recordScopedFailure,
} from "@/server/auth/pin";
import { emitTelemetry } from "@/server/services/telemetry";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEARTBEAT_WINDOW_MS = 60_000;

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const user = auth.user;
  const resolution = resolveDailyLampOil(
    {
      lampOil: user.lampOil,
      lastOilResetDate: user.lastOilResetDate,
      lastActiveDate: user.lastActiveDate,
    },
    new Date(),
  );

  let currentUser = user;
  if (
    resolution.lampOil !== user.lampOil ||
    resolution.resetDateBkk !== user.lastOilResetDate ||
    resolution.activeDateBkk !== user.lastActiveDate
  ) {
    const resetDateCond =
      user.lastOilResetDate === null
        ? isNull(schema.users.lastOilResetDate)
        : eq(schema.users.lastOilResetDate, user.lastOilResetDate);
    const activeDateCond =
      user.lastActiveDate === null
        ? isNull(schema.users.lastActiveDate)
        : eq(schema.users.lastActiveDate, user.lastActiveDate);

    const [updated] = await db
      .update(schema.users)
      .set({
        lampOil: resolution.lampOil,
        lastOilResetDate: resolution.resetDateBkk,
        lastActiveDate: resolution.activeDateBkk,
      })
      .where(and(eq(schema.users.id, user.id), resetDateCond, activeDateCond))
      .returning();
    if (updated) {
      currentUser = updated;
    } else {
      const [fresh] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, user.id));
      if (fresh) {
        currentUser = fresh;
      }
    }
  }

  return NextResponse.json(
    {
      user: sanitizeUserProfile(currentUser),
      graceReturnDaysAway: resolution.graceReturnDaysAway,
      isSabbathRest: resolution.isSabbathRest,
    },
    { status: 200 },
  );
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const nowMs = Date.now();
  const clientIp = extractClientIp(req);
  const userRate = checkScopedRateLimit("me_heartbeat", auth.user.id, nowMs, HEARTBEAT_WINDOW_MS);
  const ipRate = checkScopedRateLimit("me_heartbeat_ip", clientIp, nowMs, HEARTBEAT_WINDOW_MS);
  if (userRate.limited || ipRate.limited) {
    const retryAfterSec = Math.max(
      userRate.limited ? userRate.retryAfterSec : 0,
      ipRate.limited ? ipRate.retryAfterSec : 0,
    );
    return NextResponse.json(
      {
        error: "Heartbeat rate limit exceeded",
        code: "HEARTBEAT_RATE_LIMITED",
        retryAfterSec,
      },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
    );
  }

  recordScopedFailure(
    "me_heartbeat",
    auth.user.id,
    { maxAttempts: 1, windowMs: HEARTBEAT_WINDOW_MS, lockoutMs: HEARTBEAT_WINDOW_MS },
    nowMs,
  );
  recordScopedFailure(
    "me_heartbeat_ip",
    clientIp,
    { maxAttempts: 15, windowMs: HEARTBEAT_WINDOW_MS, lockoutMs: HEARTBEAT_WINDOW_MS },
    nowMs,
  );

  await emitTelemetry({
    churchId: auth.user.churchId,
    userId: auth.user.id,
    eventName: "session_heartbeat",
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}
