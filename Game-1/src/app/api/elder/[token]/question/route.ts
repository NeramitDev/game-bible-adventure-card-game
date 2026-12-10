import { NextResponse } from "next/server";
import { assertCsrf } from "@/server/auth/csrf";
import {
  checkScopedRateLimit,
  extractClientIp,
  recordScopedFailure,
} from "@/server/auth/pin";
import { submitElderQuestionByToken } from "@/server/services/elder";
import { hashTokenSha256 } from "@/server/services/raid";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_REFERRER_HEADERS = {
  "Referrer-Policy": "no-referrer",
} as const;
const ELDER_SUBMIT_WINDOW_MS = 15 * 60_000;

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) {
    csrfErr.headers.set("Referrer-Policy", "no-referrer");
    return csrfErr;
  }

  const { token } = await context.params;
  const tokenHash = hashTokenSha256(token);
  const clientIp = extractClientIp(req);
  const nowMs = Date.now();
  const tokenRate = checkScopedRateLimit("elder_submit_tok", tokenHash, nowMs, ELDER_SUBMIT_WINDOW_MS);
  const ipRate = checkScopedRateLimit("elder_submit_ip", clientIp, nowMs, ELDER_SUBMIT_WINDOW_MS);
  if (tokenRate.limited || ipRate.limited) {
    const retryAfterSec = Math.max(
      tokenRate.limited ? tokenRate.retryAfterSec : 0,
      ipRate.limited ? ipRate.retryAfterSec : 0,
    );
    return NextResponse.json(
      { error: "Too many submissions", code: "ELDER_RATE_LIMITED", retryAfterSec },
      { status: 429, headers: { ...NO_REFERRER_HEADERS, "Retry-After": String(retryAfterSec) } },
    );
  }
  recordScopedFailure(
    "elder_submit_tok",
    tokenHash,
    { maxAttempts: 20, windowMs: ELDER_SUBMIT_WINDOW_MS, lockoutMs: ELDER_SUBMIT_WINDOW_MS },
    nowMs,
  );
  recordScopedFailure(
    "elder_submit_ip",
    clientIp,
    { maxAttempts: 30, windowMs: ELDER_SUBMIT_WINDOW_MS, lockoutMs: ELDER_SUBMIT_WINDOW_MS },
    nowMs,
  );
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_REFERRER_HEADERS },
    );
  }

  const result = await submitElderQuestionByToken(token, body);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_REFERRER_HEADERS },
    );
  }

  return NextResponse.json(
    { question: result.question },
    { status: 201, headers: NO_REFERRER_HEADERS },
  );
}
