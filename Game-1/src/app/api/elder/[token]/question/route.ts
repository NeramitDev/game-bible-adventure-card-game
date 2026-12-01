import { NextResponse } from "next/server";
import { assertCsrf } from "@/server/auth/csrf";
import { submitElderQuestionByToken } from "@/server/services/elder";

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

  const result = await submitElderQuestionByToken(token, body);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_REFERRER_HEADERS },
    );
  }

  return NextResponse.json(
    { question: result.question },
    { status: 201, headers: NO_REFERRER_HEADERS },
  );
}
