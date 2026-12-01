import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { submitBattleAction } from "@/server/services/battle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

const CardIdSchema = z.enum([
  "david",
  "esther",
  "daniel",
  "peter",
  "paul",
  "nehemiah",
  "moses",
  "ruth",
  "joshua",
  "hannah",
  "elijah",
  "mary",
]);

const ActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PLAY_CARD"),
    cardId: CardIdSchema,
  }),
  z.object({
    type: z.literal("USE_HERO_POWER"),
    targetInstanceId: z.string().min(1).max(64).optional(),
  }),
  z.object({
    type: z.literal("TRIGGER_TRANSFORM"),
  }),
  z.object({
    type: z.literal("READY_PHASE"),
  }),
]);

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
    return NextResponse.json({ error: "Invalid battle match id" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid battle action payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await submitBattleAction(id, auth.user, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}
