import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { placeIslandTile } from "@/server/services/island";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PlaceTileSchema = z.object({
  q: z.number().int().min(-3).max(3),
  r: z.number().int().min(-3).max(3),
  tileType: z.enum([
    "prayer_tent",
    "worship_camp",
    "word_scroll",
    "fellowship_fire",
    "water_dam",
    "garden_plot",
  ]),
});

export async function POST(req: Request) {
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

  const parsed = PlaceTileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tile placement payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await placeIslandTile(auth.user, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}
