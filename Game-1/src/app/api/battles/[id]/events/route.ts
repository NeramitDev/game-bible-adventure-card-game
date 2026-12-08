import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/server/auth/guards";
import { createSseResponse } from "@/server/realtime/sse";
import { getBattleSnapshotForUser } from "@/server/services/battle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid battle match id" }, { status: 400 });
  }

  const initial = await getBattleSnapshotForUser(id, auth.user);
  if (!initial.ok) {
    return NextResponse.json(
      { error: initial.error, code: initial.code },
      { status: initial.status },
    );
  }

  return createSseResponse({
    request: req,
    channel: `battle:${id}`,
    subscriberKey: `user:${auth.user.id}`,
    getSnapshot: async () => {
      const latest = await getBattleSnapshotForUser(id, auth.user);
      return latest.ok ? latest.data : initial.data;
    },
  });
}
