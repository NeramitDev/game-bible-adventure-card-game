import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  checkScopedRateLimit,
  extractClientIp,
  recordScopedFailure,
} from "@/server/auth/pin";
import { scanElderBlessing } from "@/server/services/elder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ELDER_SCAN_WINDOW_MS = 15 * 60_000;
const ELDER_SCAN_USER_MAX_FAILS = 5;
const ELDER_SCAN_IP_MAX_FAILS = 15;

const ScanElderSchema = z
  .object({
    elderId: z.string().uuid().optional(),
    weeklyToken: z.string().min(1).max(128).optional(),
    backupCode: z.string().min(4).max(8).optional(),
  })
  .refine((v) => Boolean((v.elderId && v.weeklyToken) || v.backupCode), {
    message: "weeklyToken (with elderId) or backupCode is required",
  });

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const clientIp = extractClientIp(req);
  const userRate = checkScopedRateLimit(
    "elder_scan_user",
    auth.user.id,
    Date.now(),
    ELDER_SCAN_WINDOW_MS,
  );
  const ipRate = checkScopedRateLimit(
    "elder_scan_ip",
    clientIp,
    Date.now(),
    ELDER_SCAN_WINDOW_MS,
  );
  if (userRate.limited || ipRate.limited) {
    const retryAfterSec = Math.max(
      userRate.limited ? userRate.retryAfterSec : 0,
      ipRate.limited ? ipRate.retryAfterSec : 0,
    );
    return NextResponse.json(
      {
        error: "Too many invalid elder scan attempts. Try again later.",
        code: "ELDER_SCAN_RATE_LIMITED",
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
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ScanElderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid elder scan payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await scanElderBlessing(auth.user, parsed.data);
  if (!result.ok) {
    if (
      result.code === "INVALID_ELDER_TOKEN" ||
      result.code === "ELDER_NOT_FOUND"
    ) {
      const nowMs = Date.now();
      const userRec = recordScopedFailure(
        "elder_scan_user",
        auth.user.id,
        {
          maxAttempts: ELDER_SCAN_USER_MAX_FAILS,
          windowMs: ELDER_SCAN_WINDOW_MS,
          lockoutMs: ELDER_SCAN_WINDOW_MS,
        },
        nowMs,
      );
      const ipRec = recordScopedFailure(
        "elder_scan_ip",
        clientIp,
        {
          maxAttempts: ELDER_SCAN_IP_MAX_FAILS,
          windowMs: ELDER_SCAN_WINDOW_MS,
          lockoutMs: ELDER_SCAN_WINDOW_MS,
        },
        nowMs,
      );
      if (userRec.limited || ipRec.limited) {
        const retryAfterSec = Math.max(userRec.retryAfterSec, ipRec.retryAfterSec);
        return NextResponse.json(
          {
            error: "Too many invalid elder scan attempts. Try again later.",
            code: "ELDER_SCAN_RATE_LIMITED",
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
