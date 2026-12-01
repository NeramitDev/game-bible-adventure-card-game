import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth/guards";
import { getChurchIslandSnapshot } from "@/server/services/island";
import type { BasicTileType } from "@/domain/shared/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_BASIC_TILES = new Set<string>([
  "prayer_tent",
  "worship_camp",
  "word_scroll",
  "fellowship_fire",
  "water_dam",
  "garden_plot",
]);

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const rawTile = url.searchParams.get("tileInHand");
  const tileInHand =
    rawTile && VALID_BASIC_TILES.has(rawTile)
      ? (rawTile as BasicTileType)
      : null;

  const snapshot = await getChurchIslandSnapshot(auth.user, tileInHand);
  return NextResponse.json(snapshot, { status: 200 });
}
