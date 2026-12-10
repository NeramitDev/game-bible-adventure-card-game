import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { assertCsrf } from "@/server/auth/csrf";
import {
  checkScopedRateLimit,
  extractClientIp,
  hashSecret,
  isValidYouthPin,
  recordScopedFailure,
} from "@/server/auth/pin";
import { attachSessionCookie, signSessionToken } from "@/server/auth/session";
import { sanitizeUserProfile } from "@/server/auth/guards";
import { emitTelemetry } from "@/server/services/telemetry";
import { BALANCE } from "@/content/balance";
import cardsCatalog from "@/content/cards.json";
import { DEFAULT_BIBLE_VERSION } from "@/domain/shared/types";
import { dayKeyBkk } from "@/domain/shared/time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JoinSchema = z.object({
  inviteCode: z.string().trim().min(2).max(24),
  displayName: z.string().trim().min(1).max(48),
  ageGroup: z.enum(["UNDER_20", "ADULT"]),
  parentalConsentAccepted: z.boolean().optional().default(false),
  pin: z.string(),
  preferredLocale: z.enum(["th", "en"]).optional().default("th"),
});

const JOIN_RATE_WINDOW_MS = 15 * 60_000;
const JOIN_RATE_MAX_ATTEMPTS = 20;

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const clientIp = extractClientIp(req);
  const nowMs = Date.now();
  const ipRate = checkScopedRateLimit("auth_join_ip", clientIp, nowMs, JOIN_RATE_WINDOW_MS);
  if (ipRate.limited) {
    return NextResponse.json(
      {
        error: "Too many registration attempts. Please try again later.",
        code: "JOIN_RATE_LIMITED",
        retryAfterSec: ipRate.retryAfterSec,
      },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSec) } },
    );
  }
  recordScopedFailure(
    "auth_join_ip",
    clientIp,
    {
      maxAttempts: JOIN_RATE_MAX_ATTEMPTS,
      windowMs: JOIN_RATE_WINDOW_MS,
      lockoutMs: JOIN_RATE_WINDOW_MS,
    },
    nowMs,
  );

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid join input", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (!isValidYouthPin(data.pin)) {
    return NextResponse.json(
      { error: "Youth PIN must be exactly 6 digits", code: "INVALID_PIN_FORMAT" },
      { status: 400 },
    );
  }

  if (data.ageGroup === "UNDER_20" && !data.parentalConsentAccepted) {
    return NextResponse.json(
      {
        error: "Parental/guardian PDPA consent is required for users under 20",
        code: "PDPA_CONSENT_REQUIRED",
      },
      { status: 400 },
    );
  }

  const inviteCode = data.inviteCode.toUpperCase();
  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.inviteCode, inviteCode));

  if (!church) {
    return NextResponse.json(
      { error: "Church invite code not found", code: "CHURCH_NOT_FOUND" },
      { status: 404 },
    );
  }

  const [duplicate] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.churchId, church.id),
        eq(schema.users.displayName, data.displayName),
      ),
    );

  if (duplicate) {
    return NextResponse.json(
      { error: "Display name already taken in this church", code: "DISPLAY_NAME_TAKEN" },
      { status: 409 },
    );
  }

  const pinHash = await hashSecret(data.pin);
  const now = new Date();
  const todayBkk = dayKeyBkk(now);

  try {
    const createdUser = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(schema.users)
        .values({
          churchId: church.id,
          role: "YOUTH",
          displayName: data.displayName,
          ageGroup: data.ageGroup,
          parentalConsentAcceptedAt: data.parentalConsentAccepted ? now : null,
          pinHash,
          preferredLocale: data.preferredLocale,
          preferredBibleVersion: DEFAULT_BIBLE_VERSION[data.preferredLocale],
          lampOil: BALANCE.MAX_LAMP_OIL,
          lastOilResetDate: todayBkk,
          lastActiveDate: todayBkk,
        })
        .returning();

      if (!user) {
        throw new Error("Failed to create user");
      }

      const starterCards = cardsCatalog
        .filter((card) => card.isStarter)
        .slice(0, BALANCE.DECK_SIZE);

      if (starterCards.length > 0) {
        await tx.insert(schema.userCards).values(
          starterCards.map((card, index) => ({
            userId: user.id,
            cardId: card.id,
            isAwakened: false,
            deckSlot: index,
          })),
        );
      }

      return user;
    });

    await emitTelemetry({
      churchId: church.id,
      userId: createdUser.id,
      eventName: "session_start",
      props: { flow: "join", ageGroup: createdUser.ageGroup },
    });

    const token = signSessionToken({
      userId: createdUser.id,
      churchId: createdUser.churchId,
      role: createdUser.role,
      sessionVersion: createdUser.sessionVersion,
    });

    const res = NextResponse.json(
      { user: sanitizeUserProfile(createdUser) },
      { status: 201 },
    );
    attachSessionCookie(res, token);
    return res;
  } catch (err: unknown) {
    const pgCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (pgCode === "23505") {
      return NextResponse.json(
        { error: "Display name already taken in this church", code: "DISPLAY_NAME_TAKEN" },
        { status: 409 },
      );
    }
    throw err;
  }
}
