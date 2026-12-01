import { NextResponse } from "next/server";
import { assertCsrf } from "@/server/auth/csrf";
import { LocalizedTextSchema } from "@/content/schemas";
import { updateElderNoteByToken } from "@/server/services/elder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_REFERRER_HEADERS = {
  "Referrer-Policy": "no-referrer",
} as const;

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) {
    csrfErr.headers.set("Referrer-Policy", "no-referrer");
    return csrfErr;
  }

  const { token } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_REFERRER_HEADERS },
    );
  }

  const parsed = LocalizedTextSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid bilingual encouragement note", issues: parsed.error.issues },
      { status: 400, headers: NO_REFERRER_HEADERS },
    );
  }

  const updated = await updateElderNoteByToken(token, parsed.data);
  if (!updated) {
    return NextResponse.json(
      { error: "Elder link not found or expired", code: "ELDER_TOKEN_INVALID" },
      { status: 404, headers: NO_REFERRER_HEADERS },
    );
  }

  return NextResponse.json(updated, {
    status: 200,
    headers: NO_REFERRER_HEADERS,
  });
}
