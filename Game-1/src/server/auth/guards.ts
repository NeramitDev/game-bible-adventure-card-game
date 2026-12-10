import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/server/db";
import type { UserRole } from "@/domain/shared/types";
import {
  readSessionCookieFromNextCookies,
  readSessionCookieFromRequest,
  verifySessionToken,
} from "./session";

export type DbUserRecord = typeof schema.users.$inferSelect;

export interface SanitizedUserProfile {
  id: string;
  churchId: string;
  role: UserRole;
  displayName: string;
  ageGroup: DbUserRecord["ageGroup"];
  parentalConsentAcceptedAt: Date | null;
  sessionVersion: number;
  preferredLocale: DbUserRecord["preferredLocale"];
  preferredBibleVersion: DbUserRecord["preferredBibleVersion"];
  avatarJson: DbUserRecord["avatarJson"];
  activeHeroId: DbUserRecord["activeHeroId"];
  lampOil: number;
  lastOilResetDate: string;
  lastActiveDate: string;
  awakeningShards: number;
  swordCarrierUntil: Date | null;
  createdAt: Date;
}

export function sanitizeUserProfile(user: DbUserRecord): SanitizedUserProfile {
  return {
    id: user.id,
    churchId: user.churchId,
    role: user.role,
    displayName: user.displayName,
    ageGroup: user.ageGroup,
    parentalConsentAcceptedAt: user.parentalConsentAcceptedAt,
    sessionVersion: user.sessionVersion,
    preferredLocale: user.preferredLocale,
    preferredBibleVersion: user.preferredBibleVersion,
    avatarJson: user.avatarJson,
    activeHeroId: user.activeHeroId,
    lampOil: user.lampOil,
    lastOilResetDate: user.lastOilResetDate,
    lastActiveDate: user.lastActiveDate,
    awakeningShards: user.awakeningShards,
    swordCarrierUntil: user.swordCarrierUntil,
    createdAt: user.createdAt,
  };
}

export async function getAuthenticatedUser(req?: Request): Promise<DbUserRecord | null> {
  const token = req
    ? await readSessionCookieFromRequest(req)
    : await readSessionCookieFromNextCookies();

  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, payload.userId));

  if (!user) return null;
  if (user.sessionVersion !== payload.sessionVersion) return null;
  if (user.churchId !== payload.churchId) return null;
  if (user.role !== payload.role) return null;

  return user;
}

export async function requireAuth(
  req: Request,
  options?: { role?: UserRole },
): Promise<
  | { ok: true; user: DbUserRecord }
  | { ok: false; response: NextResponse }
> {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 },
      ),
    };
  }

  if (options?.role && user.role !== options.role) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden", code: "FORBIDDEN" },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user };
}
