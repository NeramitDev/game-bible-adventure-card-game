import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { verifyPhysicalBibleForUser } from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function POST(
  req: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  const { userId } = await context.params;
  if (!UuidSchema.safeParse(userId).success) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  const result = await verifyPhysicalBibleForUser(auth.user.churchId, userId);
  if (!result) {
    return NextResponse.json(
      { error: "User not found in church", code: "USER_NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(result, { status: 200 });
}
