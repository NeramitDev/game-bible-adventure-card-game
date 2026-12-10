import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  createElderWithMagicLink,
  deactivateElder,
  getPrintableElderCards,
  rotateElderMagicLink,
} from "@/server/services/elder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateElderSchema = z.object({
  displayName: z.string().trim().min(1).max(64),
});

const ManageElderSchema = z.object({
  elderId: z.string().uuid(),
  action: z.enum(["ROTATE_LINK", "DEACTIVATE"]),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  const data = await getPrintableElderCards(auth.user.churchId);
  return NextResponse.json(data, { status: 200 });
}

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

  const parsed = CreateElderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid elder payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const created = await createElderWithMagicLink(
    auth.user.churchId,
    parsed.data.displayName,
  );
  return NextResponse.json(created, { status: 201 });
}

export async function PATCH(req: Request) {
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

  const parsed = ManageElderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid elder management payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (parsed.data.action === "ROTATE_LINK") {
    const rotated = await rotateElderMagicLink(auth.user.churchId, parsed.data.elderId);
    if (!rotated) {
      return NextResponse.json({ error: "Elder not found" }, { status: 404 });
    }
    return NextResponse.json(rotated, { status: 200 });
  }

  const deactivated = await deactivateElder(auth.user.churchId, parsed.data.elderId);
  if (!deactivated) {
    return NextResponse.json({ error: "Elder not found" }, { status: 404 });
  }
  return NextResponse.json(deactivated, { status: 200 });
}
