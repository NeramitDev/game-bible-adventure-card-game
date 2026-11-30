import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { BALANCE } from "@/content/balance";

const YOUTH_PIN_REGEX = /^\d{6}$/;

interface IpAttemptState {
  count: number;
  lockedUntilMs: number | null;
}

const globalForRateLimit = globalThis as unknown as {
  __ipLoginAttempts?: Map<string, IpAttemptState>;
};

function getIpAttemptStore(): Map<string, IpAttemptState> {
  if (!globalForRateLimit.__ipLoginAttempts) {
    globalForRateLimit.__ipLoginAttempts = new Map<string, IpAttemptState>();
  }
  return globalForRateLimit.__ipLoginAttempts;
}

export function resetAllIpLockouts(): void {
  getIpAttemptStore().clear();
}

export function isValidYouthPin(pin: string): boolean {
  return YOUTH_PIN_REGEX.test(pin);
}

export function isValidLeaderPassphrase(passphrase: string): boolean {
  return passphrase.trim().length >= BALANCE.LEADER_PASSPHRASE_MIN_LENGTH;
}

function scryptAsync(secret: string, saltHex: string, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(secret, Buffer.from(saltHex, "hex"), 64, { N, r, p }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashSecret(secret: string): Promise<string> {
  const N = 16384;
  const r = 8;
  const p = 1;
  const saltHex = randomBytes(16).toString("hex");
  const derived = await scryptAsync(secret, saltHex, N, r, p);
  return `scrypt$${N}$${r}$${p}$${saltHex}$${derived.toString("hex")}`;
}

export async function verifySecret(secret: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const hashHex = parts[5];
  if (!saltHex || !hashHex || !Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }

  const expected = Buffer.from(hashHex, "hex");
  const derived = await scryptAsync(secret, saltHex, N, r, p);
  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function isIpLocked(
  ip: string,
  nowMs: number = Date.now(),
): { locked: false } | { locked: true; retryAfterSec: number } {
  const store = getIpAttemptStore();
  const entry = store.get(ip);
  if (!entry || entry.lockedUntilMs === null) {
    return { locked: false };
  }
  if (entry.lockedUntilMs <= nowMs) {
    store.delete(ip);
    return { locked: false };
  }
  return {
    locked: true,
    retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntilMs - nowMs) / 1000)),
  };
}

export function recordIpFailure(
  ip: string,
  nowMs: number = Date.now(),
): { locked: boolean; retryAfterSec: number; count: number } {
  const store = getIpAttemptStore();
  const existing = store.get(ip);
  if (existing && existing.lockedUntilMs !== null && existing.lockedUntilMs <= nowMs) {
    store.delete(ip);
  }
  const current = store.get(ip) ?? { count: 0, lockedUntilMs: null };
  const nextCount = current.count + 1;
  if (nextCount >= BALANCE.PIN_LOCKOUT_IP_ATTEMPTS) {
    const lockoutMs = BALANCE.PIN_LOCKOUT_MINUTES * 60_000;
    store.set(ip, { count: nextCount, lockedUntilMs: nowMs + lockoutMs });
    return {
      locked: true,
      retryAfterSec: BALANCE.PIN_LOCKOUT_MINUTES * 60,
      count: nextCount,
    };
  }
  store.set(ip, { count: nextCount, lockedUntilMs: null });
  return { locked: false, retryAfterSec: 0, count: nextCount };
}

export function clearIpFailures(ip: string): void {
  getIpAttemptStore().delete(ip);
}

export function isAccountLocked(
  pinLockedUntil: Date | null,
  now: Date = new Date(),
): number | null {
  if (!pinLockedUntil) return null;
  const remainingMs = pinLockedUntil.getTime() - now.getTime();
  if (remainingMs <= 0) return null;
  return Math.max(1, Math.ceil(remainingMs / 1000));
}

export function computeNextAccountLockout(
  currentFailures: number,
  now: Date = new Date(),
): {
  pinFailedAttempts: number;
  pinLockedUntil: Date | null;
  locked: boolean;
  retryAfterSec: number;
} {
  const nextFailures = currentFailures + 1;
  if (nextFailures >= BALANCE.PIN_LOCKOUT_ACCOUNT_ATTEMPTS) {
    const lockoutSec = BALANCE.PIN_LOCKOUT_MINUTES * 60;
    return {
      pinFailedAttempts: nextFailures,
      pinLockedUntil: new Date(now.getTime() + lockoutSec * 1000),
      locked: true,
      retryAfterSec: lockoutSec,
    };
  }
  return {
    pinFailedAttempts: nextFailures,
    pinLockedUntil: null,
    locked: false,
    retryAfterSec: 0,
  };
}
