import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  getSanctuaryStatus,
  hasForbiddenGpsQueryParams,
} from "@/server/services/sanctuary";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ArrivalStatusSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
  })
  .refine(
    (v) => (v.lat === undefined) === (v.lng === undefined),
    { message: "Both lat and lng must be provided together" },
  );

export async function GET(req: Request) {
  if (hasForbiddenGpsQueryParams(req)) {
    return NextResponse.json(
      {
        error: "Location fields are forbidden in query parameters",
        code: "GPS_QUERY_FORBIDDEN",
      },
      { status: 400 },
    );
  }

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const status = await getSanctuaryStatus(auth.user, null);
  return NextResponse.json(status, { status: 200 });
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  if (hasForbiddenGpsQueryParams(req)) {
    return NextResponse.json(
      {
        error: "Location fields are forbidden in query parameters",
        code: "GPS_QUERY_FORBIDDEN",
      },
      { status: 400 },
    );
  }

  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown = {};
  try {
    const rawText = await req.text();
    if (rawText.trim()) {
      body = JSON.parse(rawText);
    }
  } catch {
    // Strictly never echo or log raw request bodies
    return NextResponse.json(
      { error: "Invalid sanctuary status payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const parsed = ArrivalStatusSchema.safeParse(body);
  if (!parsed.success) {
    // Strictly omit Zod issues/input values so raw GPS coordinates can never leak
    return NextResponse.json(
      { error: "Invalid sanctuary status payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const arrivalCoords =
    parsed.data.lat !== undefined && parsed.data.lng !== undefined
      ? { lat: parsed.data.lat, lng: parsed.data.lng }
      : null;

  const status = await getSanctuaryStatus(auth.user, arrivalCoords);
  return NextResponse.json(status, { status: 200 });
}
