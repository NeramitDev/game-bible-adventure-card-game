import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { UserRole } from "@/domain/shared/types";

export const SESSION_COOKIE_NAME = "ba_session";
const PROD_SESSION_COOKIE_NAME = "__Host-ba_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export function getSessionCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? PROD_SESSION_COOKIE_NAME
    : SESSION_COOKIE_NAME;
}

export interface SessionPayload {
  userId: string;
  churchId: string;
  role: UserRole;
  sessionVersion: number;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET;
  const minLength = process.env.NODE_ENV === "production" ? 32 : 16;
  if (configured && configured.length >= minLength) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production (min 32 chars).");
  }
  return "dev-only-insecure-session-secret-change-me-32b";
}

function signHmac(bodyB64: string): string {
  return createHmac("sha256", getSessionSecret()).update(bodyB64).digest("base64url");
}

export function signSessionToken(
  input: Omit<SessionPayload, "exp">,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): string {
  const payload: SessionPayload = {
    ...input,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signHmac(bodyB64);
  return `${bodyB64}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx >= token.length - 1) {
    return null;
  }
  const bodyB64 = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = signHmac(bodyB64);

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(bodyB64, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.churchId !== "string" ||
      (parsed.role !== "YOUTH" && parsed.role !== "LEADER") ||
      typeof parsed.sessionVersion !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export async function readSessionCookieFromNextCookies(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(getSessionCookieName())?.value ?? null;
  } catch {
    return null;
  }
}

export async function readSessionCookieFromRequest(req: Request): Promise<string | null> {
  const cookieName = getSessionCookieName();
  const rawCookieHeader = req.headers.get("cookie");
  if (rawCookieHeader) {
    const pairs = rawCookieHeader.split(";");
    for (const pair of pairs) {
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      if (name === cookieName) {
        const value = pair.slice(eqIdx + 1).trim();
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }
    }
  }
  return readSessionCookieFromNextCookies();
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set({
    name: getSessionCookieName(),
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: getSessionCookieName(),
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
