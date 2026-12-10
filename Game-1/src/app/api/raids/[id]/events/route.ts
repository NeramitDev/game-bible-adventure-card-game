import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { db, schema } from "@/server/db";
import { createSseResponse } from "@/server/realtime/sse";
import {
  getRaidSnapshot,
  verifyRaidProjectorToken,
} from "@/server/services/raid";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid raid id" }, { status: 400 });
  }

  const url = new URL(req.url);
  const projectorToken = url.searchParams.get("projectorToken");

  let locale: "th" | "en" = "th";
  let bibleVersion: "TH1971" | "THSV11" | "ESV" | "NIV" = "TH1971";
  let subscriberKey = `projector:${id}`;

  if (projectorToken !== null) {
    const verified = await verifyRaidProjectorToken(id, projectorToken);
    if (!verified.ok) {
      return NextResponse.json(
        { error: "Invalid projectorToken", code: "INVALID_PROJECTOR_TOKEN" },
        { status: 403 },
      );
    }
  } else {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json(
        { error: "Authentication or valid projectorToken required", code: "UNAUTHORIZED" },
        { status: 401 },
      );
    }
    const [raidRow] = await db
      .select({
        id: schema.raids.id,
        churchId: schema.raids.churchId,
      })
      .from(schema.raids)
      .where(eq(schema.raids.id, id));
    if (!raidRow || raidRow.churchId !== user.churchId) {
      return NextResponse.json({ error: "Raid not found" }, { status: 404 });
    }
    locale = user.preferredLocale;
    bibleVersion = user.preferredBibleVersion;
    subscriberKey = `user:${user.id}`;
  }

  const initial = await getRaidSnapshot(id, locale, bibleVersion);
  if (!initial) {
    return NextResponse.json({ error: "Raid not found" }, { status: 404 });
  }

  return createSseResponse({
    request: req,
    channel: `raid:${id}`,
    subscriberKey,
    extraHeaders: { "Referrer-Policy": "no-referrer" },
    getSnapshot: async () => (await getRaidSnapshot(id, locale, bibleVersion)) ?? initial,
  });
}
