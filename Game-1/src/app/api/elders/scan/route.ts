import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { scanElderBlessing } from "@/server/services/elder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ScanElderSchema = z
  .object({
    elderId: z.string().uuid(),
    weeklyToken: z.string().min(1).max(128).optional(),
    backupCode: z.string().min(4).max(8).optional(),
  })
  .refine((v) => Boolean(v.weeklyToken ?? v.backupCode), {
    message: "weeklyToken or backupCode is required",
  });

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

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
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 201 });
}
