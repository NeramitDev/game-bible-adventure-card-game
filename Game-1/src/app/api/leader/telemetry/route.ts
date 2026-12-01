import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth/guards";
import { getLeaderTelemetrySummary } from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  const summary = await getLeaderTelemetrySummary(auth.user.churchId);
  return NextResponse.json(summary, { status: 200 });
}
