import { NextResponse } from "next/server";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { awakenUserCard } from "@/server/services/cipher";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const result = await awakenUserCard(auth.user.id, id);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(
    {
      cardId: result.cardId,
      isAwakened: result.isAwakened,
      nextAwakeningShards: result.nextAwakeningShards,
    },
    { status: 200 },
  );
}
