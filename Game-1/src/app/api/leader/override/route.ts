import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { setChurchOverride } from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const OverrideSchema = z.object({
  overrideMode: z.enum([
    "AUTO",
    "FORCE_OPEN",
    "FORCE_WORSHIP_LOCK",
    "FORCE_AT_HOME",
  ]),
  expiresInMinutes: z.number().int().min(1).max(720).optional(),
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

  const parsed = OverrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid override payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await setChurchOverride(
    auth.user.churchId,
    parsed.data.overrideMode,
    parsed.data.expiresInMinutes,
  );
  if (!result) {
    return NextResponse.json({ error: "Church not found" }, { status: 404 });
  }

  return NextResponse.json(result, { status: 200 });
}
