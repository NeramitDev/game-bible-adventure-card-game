import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import {
  hasForbiddenGpsQueryParams,
  performSanctuaryCheckin,
} from "@/server/services/sanctuary";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CheckinSchema = z
  .object({
    pin: z.string().regex(/^\d{6}$/),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
  })
  .refine(
    (v) => (v.lat === undefined) === (v.lng === undefined),
    { message: "Both lat and lng must be provided together" },
  );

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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid check-in payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const parsed = CheckinSchema.safeParse(body);
  if (!parsed.success) {
    // Strictly omit Zod issues/input values so raw GPS coordinates can never leak
    return NextResponse.json(
      { error: "Invalid check-in payload", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const arrivalCoords =
    parsed.data.lat !== undefined && parsed.data.lng !== undefined
      ? { lat: parsed.data.lat, lng: parsed.data.lng }
      : null;

  const result = await performSanctuaryCheckin(auth.user, {
    pin: parsed.data.pin,
    arrivalCoords,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 201 });
}
