import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { resetYouthPinAsLeader } from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ResetPinSchema = z.object({
  targetUserId: z.string().uuid(),
  newPin: z.string(),
});

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ResetPinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reset PIN payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await resetYouthPinAsLeader(
    auth.user,
    parsed.data.targetUserId,
    parsed.data.newPin,
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}
