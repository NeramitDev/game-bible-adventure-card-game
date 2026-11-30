import { BALANCE } from "@/content/balance";
import type { LatLng } from "@/domain/shared/types";

const EARTH_RADIUS_M = 6_371_000;
const READABLE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters between two coordinates.
 */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isWithinGeofence(
  userPos: LatLng,
  churchPos: LatLng,
  radiusM: number = BALANCE.GEOFENCE_DEFAULT_RADIUS_M
): boolean {
  return haversineMeters(userPos, churchPos) <= radiusM;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x1_0000_0000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15] ?? 0;
      const w2 = w[i - 2] ?? 0;
      const w16 = w[i - 16] ?? 0;
      const w7 = w[i - 7] ?? 0;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[i] = (w16 + s0 + w7 + s1) >>> 0;
    }

    let a = hash[0] ?? 0;
    let b = hash[1] ?? 0;
    let c = hash[2] ?? 0;
    let d = hash[3] ?? 0;
    let e = hash[4] ?? 0;
    let f = hash[5] ?? 0;
    let g = hash[6] ?? 0;
    let h = hash[7] ?? 0;

    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + (SHA256_K[i] ?? 0) + (w[i] ?? 0)) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = ((hash[0] ?? 0) + a) >>> 0;
    hash[1] = ((hash[1] ?? 0) + b) >>> 0;
    hash[2] = ((hash[2] ?? 0) + c) >>> 0;
    hash[3] = ((hash[3] ?? 0) + d) >>> 0;
    hash[4] = ((hash[4] ?? 0) + e) >>> 0;
    hash[5] = ((hash[5] ?? 0) + f) >>> 0;
    hash[6] = ((hash[6] ?? 0) + g) >>> 0;
    hash[7] = ((hash[7] ?? 0) + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, hash[i] ?? 0, false);
  }
  return out;
}

function hmacSha256Bytes(secret: string, message: string): Uint8Array {
  const encoder = new TextEncoder();
  const encodedKey = encoder.encode(secret);
  const keyBytes = encodedKey.length > 64 ? sha256Bytes(encodedKey) : encodedKey;
  const keyBlock = new Uint8Array(64);
  keyBlock.set(keyBytes);

  const iPad = new Uint8Array(64);
  const oPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const kb = keyBlock[i] ?? 0;
    iPad[i] = kb ^ 0x36;
    oPad[i] = kb ^ 0x5c;
  }

  const msgBytes = encoder.encode(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(iPad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oPad);
  outer.set(innerHash, 64);
  return sha256Bytes(outer);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function pinForBucket(secret: string, bucket: number): string {
  const digest = hmacSha256Bytes(secret, `church-pin:${bucket}`);
  const b0 = digest[0] ?? 0;
  const b1 = digest[1] ?? 0;
  const b2 = digest[2] ?? 0;
  const b3 = digest[3] ?? 0;
  const num = (((b0 & 0x7f) << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
  return String(num % 1_000_000).padStart(6, "0");
}

/**
 * Generates a 6-digit rotating Church Check-in PIN (default 5-minute window).
 */
export function generateRotatingPin(
  secret: string,
  nowUtc: Date,
  windowMinutes: number = BALANCE.PIN_ROTATION_MINUTES
): string {
  const bucket = Math.floor(nowUtc.getTime() / (windowMinutes * 60_000));
  return pinForBucket(secret, bucket);
}

/**
 * Verifies a 6-digit Church Check-in PIN against the current and previous 5-min bucket.
 */
export function verifyRotatingPin(
  secret: string,
  pin: string,
  nowUtc: Date,
  windowMinutes: number = BALANCE.PIN_ROTATION_MINUTES
): boolean {
  if (!/^\d{6}$/.test(pin)) return false;
  const bucket = Math.floor(nowUtc.getTime() / (windowMinutes * 60_000));
  return (
    timingSafeEqualStr(pin, pinForBucket(secret, bucket)) ||
    timingSafeEqualStr(pin, pinForBucket(secret, bucket - 1))
  );
}

/**
 * Generates a read-only HMAC-signed weekly token for Printed Elder QR Cards.
 */
export function generateElderWeeklyToken(
  secret: string,
  elderId: string,
  weekKey: string
): string {
  const hex = bytesToHex(hmacSha256Bytes(secret, `elder-qr:${elderId}:${weekKey}`));
  return hex.slice(0, 32);
}

export function verifyElderWeeklyToken(
  secret: string,
  token: string,
  elderId: string,
  weekKey: string
): boolean {
  const expected = generateElderWeeklyToken(secret, elderId, weekKey);
  return timingSafeEqualStr(token, expected);
}

/**
 * Generates a 4-character readable weekly backup code printed beneath the Elder QR.
 */
export function generateElderBackupCode(
  secret: string,
  elderId: string,
  weekKey: string
): string {
  const digest = hmacSha256Bytes(secret, `elder-code:${elderId}:${weekKey}`);
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = (digest[i] ?? 0) % READABLE_ALPHABET.length;
    code += READABLE_ALPHABET[idx] ?? "A";
  }
  return code;
}
