import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { GET as islandGet } from "@/app/api/island/route";
import { POST as islandPlacePost } from "@/app/api/island/place/route";
import { GET as islandEventsGet } from "@/app/api/island/events/route";
import {
  GET as sanctuaryStatusGet,
  POST as sanctuaryStatusPost,
} from "@/app/api/sanctuary/status/route";
import { POST as sanctuaryCheckinPost } from "@/app/api/sanctuary/checkin/route";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { resetAllIpLockouts } from "@/server/auth/pin";
import { generateRotatingPin } from "@/domain/sanctuary/presence";

const TEST_INVITE = "TESTISL26";
const QR_SECRET = "test-island-qr-secret-32bytes-len";

function makeReq(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  cookie?: string,
  signal?: AbortSignal,
): Request {
  const h = new Headers({
    host: "localhost:3000",
    origin: "http://localhost:3000",
  });
  if (cookie) {
    h.set("cookie", cookie);
  }
  if (body !== undefined) {
    h.set("content-type", "application/json");
  }
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });
}

function extractCookie(res: Response): string {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith("ba_session="));
  if (!raw) throw new Error("Missing ba_session cookie");
  return raw.split(";")[0] ?? "";
}

async function joinYouth(displayName: string) {
  const res = await joinPost(
    makeReq("/api/auth/join", "POST", {
      inviteCode: TEST_INVITE,
      displayName,
      ageGroup: "UNDER_20",
      parentalConsentAccepted: true,
      pin: "123456",
      preferredLocale: "th",
    }),
  );
  if (res.status !== 201) {
    throw new Error(`Join failed for ${displayName}: ${res.status}`);
  }
  const body = (await res.json()) as { user: { id: string } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

describe("Community Backend: Transactional Island (FOR UPDATE) & Sanctuary Presence", () => {
  let churchId = "";
  let p1Cookie = "";
  let p1Id = "";
  let p2Cookie = "";

  beforeEach(async () => {
    resetAllIpLockouts();
    getBroadcaster().clearAll();

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, TEST_INVITE));
    const [church] = await db
      .insert(schema.churches)
      .values({
        name: "Test Island Sanctuary",
        inviteCode: TEST_INVITE,
        latApprox: 13.7563,
        lngApprox: 100.5018,
        geofenceRadiusM: 200,
        qrSecret: QR_SECRET,
        timezone: "Asia/Bangkok",
      })
      .returning();
    if (!church) throw new Error("Failed to insert test church");
    churchId = church.id;

    const p1 = await joinYouth("IslandP1");
    const p2 = await joinYouth("IslandP2");
    p1Cookie = p1.cookie;
    p1Id = p1.userId;
    p2Cookie = p2.cookie;
  });

  it("serializes concurrent hex placements with FOR UPDATE, yields 1 merge + meadow recycling + Unity Halo, and enforces weekly cap", async () => {
    const [res1, res2] = await Promise.all([
      islandPlacePost(
        makeReq(
          "/api/island/place",
          "POST",
          { q: 1, r: 0, tileType: "prayer_tent" },
          p1Cookie,
        ),
      ),
      islandPlacePost(
        makeReq(
          "/api/island/place",
          "POST",
          { q: 1, r: -1, tileType: "worship_camp" },
          p2Cookie,
        ),
      ),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const body1 = (await res1.json()) as {
      placement: { mergedLandmark: string | null; unityHaloGranted: boolean };
    };
    const body2 = (await res2.json()) as {
      placement: { mergedLandmark: string | null; unityHaloGranted: boolean };
    };

    const mergeResults = [body1.placement, body2.placement].filter(
      (p) => p.mergedLandmark !== null,
    );
    expect(mergeResults).toHaveLength(1);
    expect(mergeResults[0]?.mergedLandmark).toBe("upper_room");
    expect(mergeResults[0]?.unityHaloGranted).toBe(true);

    // Consumed neighbor hex reverted to open meadow -> only 1 tile remains in DB
    const [islandRow] = await db
      .select()
      .from(schema.islands)
      .where(eq(schema.islands.churchId, churchId));
    expect(islandRow?.wellbeingScore).toBe(15);
    expect(islandRow?.xp).toBe(50);

    const dbTiles = await db
      .select()
      .from(schema.islandTiles)
      .where(eq(schema.islandTiles.islandId, islandRow!.id));
    expect(dbTiles).toHaveLength(1);
    expect(dbTiles[0]?.mergedInto).toBe("upper_room");
    expect(dbTiles[0]?.isUnityHalo).toBe(true);

    const placedTelemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.churchId, churchId),
          eq(schema.telemetryEvents.eventName, "island_tile_placed"),
        ),
      );
    expect(placedTelemetry).toHaveLength(2);

    const mergeTelemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.churchId, churchId),
          eq(schema.telemetryEvents.eventName, "island_merge_triggered"),
        ),
      );
    expect(mergeTelemetry).toHaveLength(1);

    // Racing two players on the exact same empty hex -> [200, 409]
    const [same1, same2] = await Promise.all([
      islandPlacePost(
        makeReq(
          "/api/island/place",
          "POST",
          { q: 2, r: 0, tileType: "word_scroll" },
          p1Cookie,
        ),
      ),
      islandPlacePost(
        makeReq(
          "/api/island/place",
          "POST",
          { q: 2, r: 0, tileType: "garden_plot" },
          p2Cookie,
        ),
      ),
    ]);
    expect([same1.status, same2.status].sort((a, b) => a - b)).toEqual([200, 409]);

    // P1 places up to weekly cap (2 total) even if one was consumed earlier, then 3rd fails (409)
    const p1SnapshotRes = await islandGet(
      makeReq("/api/island", "GET", undefined, p1Cookie),
    );
    const p1Snap = (await p1SnapshotRes.json()) as {
      userWeeklyPlacementsRemaining: number;
    };
    if (p1Snap.userWeeklyPlacementsRemaining > 0) {
      const fillRes = await islandPlacePost(
        makeReq(
          "/api/island/place",
          "POST",
          { q: -2, r: 0, tileType: "water_dam" },
          p1Cookie,
        ),
      );
      expect(fillRes.status).toBe(200);
    }

    const overCapRes = await islandPlacePost(
      makeReq(
        "/api/island/place",
        "POST",
        { q: -3, r: 0, tileType: "garden_plot" },
        p1Cookie,
      ),
    );
    expect(overCapRes.status).toBe(409);
  });

  it("blocks island placement during WORSHIP_LOCK (423) and streams Island SSE updates cleanly", async () => {
    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_WORSHIP_LOCK", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const lockedPlace = await islandPlacePost(
      makeReq(
        "/api/island/place",
        "POST",
        { q: 1, r: 0, tileType: "prayer_tent" },
        p1Cookie,
      ),
    );
    expect(lockedPlace.status).toBe(423);

    await db
      .update(schema.churches)
      .set({ overrideMode: "AUTO", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const ac = new AbortController();
    const sseRes = await islandEventsGet(
      makeReq("/api/island/events", "GET", undefined, p1Cookie, ac.signal),
    );
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(sseRes.headers.get("cache-control")).toBe("no-cache, no-transform");

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    const first = await reader.read();
    let streamText = decoder.decode(first.value);
    expect(streamText).toContain("event: snapshot");

    await islandPlacePost(
      makeReq(
        "/api/island/place",
        "POST",
        { q: 1, r: 0, tileType: "prayer_tent" },
        p1Cookie,
      ),
    );

    const second = await reader.read();
    streamText += decoder.decode(second.value);
    expect(streamText).toContain("event: island_update");

    ac.abort();
    await new Promise((r) => setTimeout(r, 20));
    expect(getBroadcaster().listenerCount(`island:${churchId}`)).toBe(0);
  });

  it("rejects query-string GPS and logs/echoes ZERO raw-body or GPS coords on /api/sanctuary/* errors", async () => {
    const queryGet = await sanctuaryStatusGet(
      makeReq(
        "/api/sanctuary/status?lat=13.7563&lng=100.5018",
        "GET",
        undefined,
        p1Cookie,
      ),
    );
    expect(queryGet.status).toBe(400);

    const queryPost = await sanctuaryStatusPost(
      makeReq(
        "/api/sanctuary/status?lat=13.7563",
        "POST",
        { lat: 13.7563, lng: 100.5018 },
        p1Cookie,
      ),
    );
    expect(queryPost.status).toBe(400);

    const nearRes = await sanctuaryStatusPost(
      makeReq(
        "/api/sanctuary/status",
        "POST",
        { lat: 13.7563, lng: 100.5018 },
        p1Cookie,
      ),
    );
    expect(nearRes.status).toBe(200);
    const nearBody = (await nearRes.json()) as { nearSanctuary: boolean };
    expect(nearBody.nearSanctuary).toBe(true);

    const farRes = await sanctuaryStatusPost(
      makeReq(
        "/api/sanctuary/status",
        "POST",
        { lat: 14.0, lng: 101.0 },
        p1Cookie,
      ),
    );
    expect(farRes.status).toBe(200);
    const farBody = (await farRes.json()) as { nearSanctuary: boolean };
    expect(farBody.nearSanctuary).toBe(false);

    // Zero raw-body/Zod GPS leak on validation errors
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const probeStatusRes = await sanctuaryStatusPost(
        makeReq(
          "/api/sanctuary/status",
          "POST",
          { lat: 999.12345, lng: "gps-leak-probe" },
          p1Cookie,
        ),
      );
      expect(probeStatusRes.status).toBe(400);
      const statusText = await probeStatusRes.text();
      expect(statusText).not.toContain("999.12345");
      expect(statusText).not.toContain("gps-leak-probe");

      const probeCheckinRes = await sanctuaryCheckinPost(
        makeReq(
          "/api/sanctuary/checkin",
          "POST",
          { pin: "123456", lat: 999.12345, lng: "gps-leak-probe" },
          p1Cookie,
        ),
      );
      expect(probeCheckinRes.status).toBe(400);
      const checkinText = await probeCheckinRes.text();
      expect(checkinText).not.toContain("999.12345");
      expect(checkinText).not.toContain("gps-leak-probe");

      const allLogs = [
        ...logSpy.mock.calls,
        ...warnSpy.mock.calls,
        ...errSpy.mock.calls,
      ]
        .flat()
        .map((v) => String(v))
        .join(" ");
      expect(allLogs).not.toContain("999.12345");
      expect(allLogs).not.toContain("gps-leak-probe");
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }
  });

  it("enforces rotating QR/PIN verification, window status (409 AT_HOME / 423 WORSHIP_LOCK), daily check-in uniqueness, and zero-GPS telemetry", async () => {
    const validPin = generateRotatingPin(QR_SECRET, new Date());

    // AT_HOME blocks check-in (409)
    const atHomeRes = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: validPin }, p1Cookie),
    );
    expect(atHomeRes.status).toBe(409);

    // WORSHIP_LOCK blocks check-in (423)
    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_WORSHIP_LOCK", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const lockRes = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: validPin }, p1Cookie),
    );
    expect(lockRes.status).toBe(423);

    // Open sanctuary for check-in
    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_OPEN", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const badPinRes = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: "000000" }, p1Cookie),
    );
    expect(badPinRes.status).toBe(401);

    const checkinWithGps = await sanctuaryCheckinPost(
      makeReq(
        "/api/sanctuary/checkin",
        "POST",
        { pin: validPin, lat: 13.7563, lng: 100.5018 },
        p1Cookie,
      ),
    );
    expect(checkinWithGps.status).toBe(201);
    const bodyGps = (await checkinWithGps.json()) as {
      checkin: { method: string };
    };
    expect(bodyGps.checkin.method).toBe("QR_WITH_GPS");

    // Duplicate same-day check-in rejected (409)
    const dupCheckin = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: validPin }, p1Cookie),
    );
    expect(dupCheckin.status).toBe(409);

    // P2 checks in with rotating PIN only (no GPS)
    const checkinPinOnly = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: validPin }, p2Cookie),
    );
    expect(checkinPinOnly.status).toBe(201);
    const bodyPinOnly = (await checkinPinOnly.json()) as {
      checkin: { method: string };
    };
    expect(bodyPinOnly.checkin.method).toBe("QR_PIN");

    const telemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.userId, p1Id),
          eq(schema.telemetryEvents.eventName, "sanctuary_checkin_completed"),
        ),
      );
    expect(telemetry).toHaveLength(1);
    expect(telemetry[0]?.propsJson).not.toHaveProperty("lat");
    expect(telemetry[0]?.propsJson).not.toHaveProperty("lng");
    expect(telemetry[0]?.propsJson).toMatchObject({ method: "QR_WITH_GPS" });
  });
});
