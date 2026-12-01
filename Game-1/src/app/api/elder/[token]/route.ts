import { NextResponse } from "next/server";
import { getElderPortalByToken } from "@/server/services/elder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_REFERRER_HEADERS = {
  "Referrer-Policy": "no-referrer",
} as const;

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json(
      { error: "Invalid elder token" },
      { status: 400, headers: NO_REFERRER_HEADERS },
    );
  }

  const portal = await getElderPortalByToken(token);
  if (!portal) {
    return NextResponse.json(
      { error: "Elder link not found or expired", code: "ELDER_TOKEN_INVALID" },
      { status: 404, headers: NO_REFERRER_HEADERS },
    );
  }

  return NextResponse.json(portal, {
    status: 200,
    headers: NO_REFERRER_HEADERS,
  });
}
