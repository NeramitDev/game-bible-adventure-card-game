import { NextResponse } from "next/server";
import { assertCsrf } from "@/server/auth/csrf";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { clearSessionCookie } from "@/server/auth/session";
import { emitTelemetry } from "@/server/services/telemetry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const user = await getAuthenticatedUser(req);
  if (user) {
    await emitTelemetry({
      churchId: user.churchId,
      userId: user.id,
      eventName: "session_end",
      props: { role: user.role },
    });
  }

  const res = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(res);
  return res;
}
