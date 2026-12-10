import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { BALANCE } from "@/content/balance";
import { assertCsrf } from "@/server/auth/csrf";
import {
  extractClientIp,
  isAccountLocked,
  isIpLocked,
  recordIpFailure,
  verifySecret,
} from "@/server/auth/pin";
import { attachSessionCookie, signSessionToken } from "@/server/auth/session";
import { sanitizeUserProfile } from "@/server/auth/guards";
import { emitTelemetry } from "@/server/services/telemetry";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DUMMY_SCRYPT_HASH =
  "scrypt$16384$8$1$0123456789abcdef0123456789abcdef$" + "0".repeat(128);

const LoginSchema = z
  .object({
    inviteCode: z.string().trim().min(2).max(24),
    displayName: z.string().trim().min(1).max(48),
    secret: z.string().min(1).max(128).optional(),
    pin: z.string().min(1).max(128).optional(),
  })
  .refine((val) => Boolean(val.secret ?? val.pin), {
    message: "PIN or passphrase is required",
  });

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const clientIp = extractClientIp(req);
  const ipLock = isIpLocked(clientIp);
  if (ipLock.locked) {
    return NextResponse.json(
      {
        error: "Too many failed attempts from this IP. Try again later.",
        code: "IP_LOCKED",
        retryAfterSec: ipLock.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(ipLock.retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid login payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const secret = parsed.data.secret ?? parsed.data.pin ?? "";
  const inviteCode = parsed.data.inviteCode.toUpperCase();

  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.inviteCode, inviteCode));

  const [user] = church
    ? await db
        .select()
        .from(schema.users)
        .where(
          and(
            eq(schema.users.churchId, church.id),
            eq(schema.users.displayName, parsed.data.displayName),
          ),
        )
    : [];

  if (!church || !user) {
    await verifySecret(secret, DUMMY_SCRYPT_HASH);
    const nextIpLock = recordIpFailure(clientIp);
    if (nextIpLock.locked) {
      return NextResponse.json(
        {
          error: "Too many failed attempts from this IP. Try again later.",
          code: "IP_LOCKED",
          retryAfterSec: nextIpLock.retryAfterSec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(nextIpLock.retryAfterSec) },
        },
      );
    }
    return NextResponse.json(
      { error: "Invalid church code, display name, or PIN", code: "INVALID_CREDENTIALS" },
      { status: 401 },
    );
  }

  const now = new Date();
  const accountRetrySec = isAccountLocked(user.pinLockedUntil, now);
  if (accountRetrySec !== null) {
    return NextResponse.json(
      {
        error: "Account temporarily locked due to repeated failed PIN attempts.",
        code: "ACCOUNT_LOCKED",
        retryAfterSec: accountRetrySec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(accountRetrySec) },
      },
    );
  }

  const valid = await verifySecret(secret, user.pinHash);
  if (!valid) {
    const nextIpLock = recordIpFailure(clientIp, now.getTime());
    const lockoutMs = BALANCE.PIN_LOCKOUT_MINUTES * 60_000;
    const lockUntil = new Date(now.getTime() + lockoutMs);

    const nowIso = now.toISOString();
    const lockUntilIso = lockUntil.toISOString();

    const [updatedFail] = await db
      .update(schema.users)
      .set({
        pinFailedAttempts: sql`CASE WHEN ${schema.users.pinLockedUntil} IS NOT NULL AND ${schema.users.pinLockedUntil} <= ${nowIso}::timestamptz THEN 1 ELSE ${schema.users.pinFailedAttempts} + 1 END`,
        pinLockedUntil: sql`CASE WHEN (CASE WHEN ${schema.users.pinLockedUntil} IS NOT NULL AND ${schema.users.pinLockedUntil} <= ${nowIso}::timestamptz THEN 1 ELSE ${schema.users.pinFailedAttempts} + 1 END) >= ${BALANCE.PIN_LOCKOUT_ACCOUNT_ATTEMPTS} THEN ${lockUntilIso}::timestamptz ELSE NULL END`,
      })
      .where(eq(schema.users.id, user.id))
      .returning({
        pinFailedAttempts: schema.users.pinFailedAttempts,
        pinLockedUntil: schema.users.pinLockedUntil,
      });

    const acctLocked = Boolean(
      updatedFail?.pinLockedUntil && updatedFail.pinLockedUntil.getTime() > now.getTime(),
    );
    const acctRetryAfterSec = acctLocked
      ? Math.max(1, Math.ceil((updatedFail!.pinLockedUntil!.getTime() - now.getTime()) / 1000))
      : 0;

    if (nextIpLock.locked || acctLocked) {
      const retryAfterSec = Math.max(nextIpLock.retryAfterSec, acctRetryAfterSec);
      return NextResponse.json(
        {
          error: "Too many failed attempts. Locked for 15 minutes.",
          code: acctLocked ? "ACCOUNT_LOCKED" : "IP_LOCKED",
          retryAfterSec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        },
      );
    }

    return NextResponse.json(
      { error: "Invalid church code, display name, or PIN", code: "INVALID_CREDENTIALS" },
      { status: 401 },
    );
  }

  const dailyOil = resolveDailyLampOil(
    {
      lampOil: user.lampOil,
      lastOilResetDate: user.lastOilResetDate,
      lastActiveDate: user.lastActiveDate,
    },
    now,
  );

  const [updatedUser] = await db
    .update(schema.users)
    .set({
      pinFailedAttempts: 0,
      pinLockedUntil: null,
      lampOil: dailyOil.lampOil,
      lastOilResetDate: dailyOil.resetDateBkk,
      lastActiveDate: dailyOil.activeDateBkk,
    })
    .where(eq(schema.users.id, user.id))
    .returning();

  const finalUser = updatedUser ?? user;

  await emitTelemetry({
    churchId: finalUser.churchId,
    userId: finalUser.id,
    eventName: "session_start",
    props: { flow: "login", role: finalUser.role },
  });

  const token = signSessionToken({
    userId: finalUser.id,
    churchId: finalUser.churchId,
    role: finalUser.role,
    sessionVersion: finalUser.sessionVersion,
  });

  const res = NextResponse.json(
    {
      user: sanitizeUserProfile(finalUser),
      graceReturnDaysAway: dailyOil.graceReturnDaysAway,
      isSabbathRest: dailyOil.isSabbathRest,
    },
    { status: 200 },
  );
  attachSessionCookie(res, token);
  return res;
}
