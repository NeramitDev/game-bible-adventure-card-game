import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth, sanitizeUserProfile } from "@/server/auth/guards";
import { emitTelemetry } from "@/server/services/telemetry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PreferencesSchema = z.object({
  preferredLocale: z.enum(["th", "en"]).optional(),
  preferredBibleVersion: z.enum(["TH1971", "THSV11", "ESV", "NIV"]).optional(),
  activeHeroId: z
    .enum(["worshipper", "intercessor", "messenger", "servant_builder"])
    .optional(),
  avatarJson: z
    .object({
      color: z.string().trim().min(1).max(24),
      hair: z.string().trim().min(1).max(24),
      badge: z.string().trim().min(1).max(24),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = PreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid preferences payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const patch: Partial<typeof schema.users.$inferInsert> = {};
  if (parsed.data.preferredLocale !== undefined) {
    patch.preferredLocale = parsed.data.preferredLocale;
  }
  if (parsed.data.preferredBibleVersion !== undefined) {
    patch.preferredBibleVersion = parsed.data.preferredBibleVersion;
  }
  if (parsed.data.activeHeroId !== undefined) {
    patch.activeHeroId = parsed.data.activeHeroId;
  }
  if (parsed.data.avatarJson !== undefined) {
    patch.avatarJson = parsed.data.avatarJson;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { user: sanitizeUserProfile(auth.user) },
      { status: 200 },
    );
  }

  const [updated] = await db
    .update(schema.users)
    .set(patch)
    .where(eq(schema.users.id, auth.user.id))
    .returning();

  const finalUser = updated ?? auth.user;

  if (
    parsed.data.preferredBibleVersion !== undefined &&
    parsed.data.preferredBibleVersion !== auth.user.preferredBibleVersion
  ) {
    await emitTelemetry({
      churchId: finalUser.churchId,
      userId: finalUser.id,
      eventName: "bible_version_changed",
      props: {
        from: auth.user.preferredBibleVersion,
        to: finalUser.preferredBibleVersion,
      },
    });
  }

  return NextResponse.json(
    { user: sanitizeUserProfile(finalUser) },
    { status: 200 },
  );
}
