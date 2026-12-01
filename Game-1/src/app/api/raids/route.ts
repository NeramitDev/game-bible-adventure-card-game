import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { BossIdSchema } from "@/content/schemas";
import { createRaid, listChurchRaids } from "@/server/services/raid";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateRaidSchema = z.object({
  bossId: BossIdSchema.optional().default("goliath_of_doubt"),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const raids = await listChurchRaids(auth.user.churchId);
  return NextResponse.json({ raids }, { status: 200 });
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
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

  const parsed = CreateRaidSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid raid creation payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await createRaid(auth.user, parsed.data.bossId);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 201 });
}
