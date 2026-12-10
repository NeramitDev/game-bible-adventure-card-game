import { db, schema } from "@/server/db";

export type TelemetryEventName =
  | "session_start"
  | "session_heartbeat"
  | "session_end"
  | "bible_version_changed"
  | "battle_started"
  | "battle_completed"
  | "battle_abandoned_worship_lock"
  | "quiz_answered"
  | "cipher_completed"
  | "island_tile_placed"
  | "island_merge_triggered"
  | "sanctuary_checkin_completed"
  | "raid_joined"
  | "raid_completed"
  | "elder_blessing_scanned";

const FORBIDDEN_PROP_KEYS = new Set([
  "lat",
  "lng",
  "latitude",
  "longitude",
  "coords",
  "coordinates",
  "pin",
  "password",
  "passphrase",
  "pinhash",
  "versetext",
  "secret",
  "token",
  "magictoken",
  "magictokenhash",
  "projectortoken",
  "projectortokenhash",
  "weeklytoken",
  "backupcode",
  "qrsecret",
]);

function normalizePropKey(key: string): string {
  return key.replace(/[_-]/g, "").toLowerCase();
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_PROP_KEYS.has(normalizePropKey(k))) {
        continue;
      }
      out[k] = sanitizeValue(v);
    }
    return out;
  }
  return value;
}

export function sanitizeTelemetryProps(
  props: Record<string, unknown> = {},
): Record<string, unknown> {
  return sanitizeValue(props) as Record<string, unknown>;
}

export async function emitTelemetry(input: {
  churchId: string;
  userId?: string | null;
  eventName: TelemetryEventName;
  props?: Record<string, unknown>;
}): Promise<void> {
  const sanitized = sanitizeTelemetryProps(input.props ?? {});
  await db.insert(schema.telemetryEvents).values({
    churchId: input.churchId,
    userId: input.userId ?? null,
    eventName: input.eventName,
    propsJson: sanitized,
  });
}
