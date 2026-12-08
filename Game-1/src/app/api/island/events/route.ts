import { requireAuth } from "@/server/auth/guards";
import { createSseResponse } from "@/server/realtime/sse";
import { getChurchIslandSnapshot } from "@/server/services/island";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  return createSseResponse({
    request: req,
    channel: `island:${auth.user.churchId}`,
    subscriberKey: `user:${auth.user.id}`,
    getSnapshot: () => getChurchIslandSnapshot(auth.user, null),
  });
}
