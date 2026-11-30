import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { hashSecret, isValidYouthPin } from "@/server/auth/pin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ResetPinSchema = z.object({
  targetUserId: z.string().uuid(),
  newPin: z.string(),
});

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ResetPinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reset payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (!isValidYouthPin(parsed.data.newPin)) {
    return NextResponse.json(
      { error: "New PIN must be exactly 6 digits", code: "INVALID_PIN_FORMAT" },
      { status: 400 },
    );
  }

  const [targetUser] = await db
    .select()
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, parsed.data.targetUserId),
        eq(schema.users.churchId, auth.user.churchId),
      ),
    );

  if (!targetUser) {
    return NextResponse.json(
      { error: "Target user not found in church", code: "USER_NOT_FOUND" },
      { status: 404 },
    );
  }

  if (targetUser.role !== "YOUTH") {
    return NextResponse.json(
      { error: "PIN reset is restricted to YOUTH accounts", code: "INVALID_TARGET_ROLE" },
      { status: 400 },
    );
  }

  const nextHash = await hashSecret(parsed.data.newPin);
  const [updated] = await db
    .update(schema.users)
    .set({
      pinHash: nextHash,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
      sessionVersion: sql`${schema.users.sessionVersion} + 1`,
    })
    .where(eq(schema.users.id, targetUser.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Failed to reset PIN" }, { status: 500 });
  }

  return NextResponse.json(
    {
      ok: true,
      userId: updated.id,
      sessionVersion: updated.sessionVersion,
    },
    { status: 200 },
  );
}
