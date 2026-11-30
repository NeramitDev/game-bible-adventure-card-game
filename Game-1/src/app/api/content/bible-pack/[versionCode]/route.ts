import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import TH1971 from "@/content/bible-packs/TH1971.json";
import THSV11 from "@/content/bible-packs/THSV11.json";
import ESV from "@/content/bible-packs/ESV.json";
import NIV from "@/content/bible-packs/NIV.json";
import type { BiblePack, BibleVersionCode } from "@/domain/shared/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BIBLE_PACK_MAP: Record<BibleVersionCode, BiblePack> = {
  TH1971: TH1971 as BiblePack,
  THSV11: THSV11 as BiblePack,
  ESV: ESV as BiblePack,
  NIV: NIV as BiblePack,
};

function computeEtag(pack: BiblePack): string {
  const hash = createHash("sha256")
    .update(JSON.stringify(pack))
    .digest("hex")
    .slice(0, 16);
  return `"${pack.versionCode}-${hash}"`;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ versionCode: string }> },
) {
  const { versionCode } = await context.params;
  if (!Object.prototype.hasOwnProperty.call(BIBLE_PACK_MAP, versionCode)) {
    return NextResponse.json(
      { error: "Unsupported Bible pack version code", code: "INVALID_BIBLE_PACK" },
      { status: 400 },
    );
  }

  const pack = BIBLE_PACK_MAP[versionCode as BibleVersionCode];
  const etag = computeEtag(pack);
  const ifNoneMatch = req.headers.get("if-none-match");

  if (ifNoneMatch && ifNoneMatch.split(",").map((s) => s.trim()).includes(etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  }

  return NextResponse.json(pack, {
    status: 200,
    headers: {
      ETag: etag,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
