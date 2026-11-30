import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/server/db";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth, sanitizeUserProfile } from "@/server/auth/guards";
import { emitTelemetry } from "@/server/services/telemetry";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const user = auth.user;
  const resolution = resolveDailyLampOil(
    {
      lampOil: user.lampOil,
      lastOilResetDate: user.lastOilResetDate,
      lastActiveDate: user.lastActiveDate,
    },
    new Date(),
  );

  let currentUser = user;
  if (
    resolution.lampOil !== user.lampOil ||
    resolution.resetDateBkk !== user.lastOilResetDate ||
    resolution.activeDateBkk !== user.lastActiveDate
  ) {
    const [updated] = await db
      .update(schema.users)
      .set({
        lampOil: resolution.lampOil,
        lastOilResetDate: resolution.resetDateBkk,
        lastActiveDate: resolution.activeDateBkk,
      })
      .where(eq(schema.users.id, user.id))
      .returning();
    if (updated) {
      currentUser = updated;
    }
  }

  return NextResponse.json(
    {
      user: sanitizeUserProfile(currentUser),
      graceReturnDaysAway: resolution.graceReturnDaysAway,
      isSabbathRest: resolution.isSabbathRest,
    },
    { status: 200 },
  );
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  await emitTelemetry({
    churchId: auth.user.churchId,
    userId: auth.user.id,
    eventName: "session_heartbeat",
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}
