import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { createOrJoinBattle, listUserBattles } from "@/server/services/battle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateOrJoinBattleSchema = z.object({
  mode: z.enum(["PVE", "PVP_SHARED_BOSS", "SPARRING"]).optional().default("PVE"),
  bossId: z
    .enum([
      "goliath_of_doubt",
      "walls_of_fear",
      "storm_of_anxiety",
      "wilderness_fatigue",
    ])
    .optional(),
  roomCode: z.string().trim().min(4).max(8).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const matches = await listUserBattles(auth.user);
  return NextResponse.json({ matches }, { status: 200 });
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown = {};
  try {
    const text = await req.text();
    if (text.trim()) {
      body = JSON.parse(text);
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateOrJoinBattleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid battle request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await createOrJoinBattle(auth.user, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: result.status });
}
