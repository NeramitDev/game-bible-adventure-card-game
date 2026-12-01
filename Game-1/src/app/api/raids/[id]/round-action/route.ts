import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { submitRaidRoundAction } from "@/server/services/raid";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

const RoundActionSchema = z.object({
  choiceIndex: z.number().int().min(0).max(3).nullable(),
  cardDamage: z.number().int().min(0).max(30).optional().default(0),
  teamHeal: z.number().int().min(0).max(20).optional().default(0),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid raid id" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = RoundActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid raid round action", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await submitRaidRoundAction(id, auth.user, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}
