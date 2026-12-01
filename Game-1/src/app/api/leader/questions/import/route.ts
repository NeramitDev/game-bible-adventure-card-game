import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  importQuestionsPayload,
  updateQuestionsApprovalStatus,
} from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ApproveSchema = z.object({
  questionIds: z.array(z.string().uuid()).min(1).max(200),
  approvalStatus: z.enum(["PENDING", "APPROVED"]).optional().default("APPROVED"),
});

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  const isCsv = contentType.includes("text/csv") || contentType.includes("text/plain");

  let rawPayload: unknown;
  if (isCsv) {
    rawPayload = await req.text();
  } else {
    try {
      rawPayload = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON import body" }, { status: 400 });
    }
  }

  const result = await importQuestionsPayload(auth.user.churchId, rawPayload, isCsv);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(
    {
      importedCount: result.importedCount,
      questionIds: result.questionIds,
    },
    { status: 201 },
  );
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

  const parsed = ApproveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid approval update payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const updated = await updateQuestionsApprovalStatus(
    auth.user.churchId,
    parsed.data.questionIds,
    parsed.data.approvalStatus,
  );

  return NextResponse.json({ updated }, { status: 200 });
}
