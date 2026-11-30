import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as resetPinPost } from "@/app/api/auth/reset-pin/route";
import { GET as meGet, POST as mePost } from "@/app/api/me/route";
import { PATCH as preferencesPatch } from "@/app/api/me/preferences/route";
import { GET as packGet } from "@/app/api/content/bible-pack/[versionCode]/route";
import { bootstrapLeader } from "../../scripts/bootstrap-leader";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { createSseResponse, SSE_HEARTBEAT_MS } from "@/server/realtime/sse";
import { emitTelemetry } from "@/server/services/telemetry";
import { resetAllIpLockouts } from "@/server/auth/pin";

const TEST_INVITE = "TESTAUTH26";

function makeJsonReq(
  path: string,
  method: "POST" | "PATCH" | "GET",
  body?: unknown,
  headers?: Record<string, string>,
): Request {
  const h = new Headers({
    host: "localhost:3000",
    origin: "http://localhost:3000",
    ...headers,
  });
  if (body !== undefined) {
    h.set("content-type", "application/json");
  }
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSessionCookie(res: Response): string {
  const setCookies = res.headers.getSetCookie();
  const match = setCookies.find((c) => c.startsWith("ba_session="));
  if (!match) {
    throw new Error("Expected ba_session Set-Cookie header");
  }
  return match.split(";")[0] ?? "";
}

describe("Server Foundation: Auth/PDPA, Bootstrap, SSE & Pack API", () => {
  let churchId = "";

  beforeEach(async () => {
    resetAllIpLockouts();
    getBroadcaster().clearAll();

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, TEST_INVITE));
    const [inserted] = await db
      .insert(schema.churches)
      .values({
        name: "Test Auth Sanctuary",
        inviteCode: TEST_INVITE,
        qrSecret: "test-qr-secret-32bytes-minimum-len",
        timezone: "Asia/Bangkok",
      })
      .returning();

    if (!inserted) {
      throw new Error("Failed to insert isolated test church");
    }
    churchId = inserted.id;
  });

  it("enforces PDPA consent for UNDER_20, sets HttpOnly/SameSite=Lax cookie, seeds 8 starter cards, and rejects duplicate displayName (409)", async () => {
    const blockedRes = await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "NongBeam",
        ageGroup: "UNDER_20",
        parentalConsentAccepted: false,
        pin: "123456",
        preferredLocale: "th",
      }),
    );
    expect(blockedRes.status).toBe(400);

    const joinRes = await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "NongBeam",
        ageGroup: "UNDER_20",
        parentalConsentAccepted: true,
        pin: "123456",
        preferredLocale: "th",
      }),
    );
    expect(joinRes.status).toBe(201);

    const setCookies = joinRes.headers.getSetCookie();
    const rawCookie = setCookies.find((c) => c.startsWith("ba_session=")) ?? "";
    expect(rawCookie.toLowerCase()).toContain("httponly");
    expect(rawCookie.toLowerCase()).toContain("samesite=lax");

    const joinBody = (await joinRes.json()) as {
      user: Record<string, unknown>;
    };
    expect(joinBody.user.displayName).toBe("NongBeam");
    expect(joinBody.user.pinHash).toBeUndefined();

    const [dbUser] = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.churchId, churchId), eq(schema.users.displayName, "NongBeam")));
    expect(dbUser).toBeDefined();
    expect(dbUser?.parentalConsentAcceptedAt).not.toBeNull();

    const cards = await db
      .select()
      .from(schema.userCards)
      .where(eq(schema.userCards.userId, dbUser!.id));
    expect(cards).toHaveLength(8);
    expect(cards.every((c) => c.deckSlot !== null)).toBe(true);

    const telemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(and(eq(schema.telemetryEvents.userId, dbUser!.id), eq(schema.telemetryEvents.eventName, "session_start")));
    expect(telemetry.length).toBeGreaterThanOrEqual(1);

    const dupRes = await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "NongBeam",
        ageGroup: "UNDER_20",
        parentalConsentAccepted: true,
        pin: "654321",
        preferredLocale: "th",
      }),
    );
    expect(dupRes.status).toBe(409);

    const adultRes = await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "PeeTon",
        ageGroup: "ADULT",
        parentalConsentAccepted: false,
        pin: "123456",
        preferredLocale: "en",
      }),
    );
    expect(adultRes.status).toBe(201);
    const adultBody = (await adultRes.json()) as { user: { preferredBibleVersion: string } };
    expect(adultBody.user.preferredBibleVersion).toBe("ESV");
  });

  it("blocks cross-origin or missing-origin mutations via CSRF check (403)", async () => {
    const evilOriginRes = await loginPost(
      makeJsonReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "Anybody", secret: "123456" },
        { origin: "https://evil.example", host: "localhost:3000" },
      ),
    );
    expect(evilOriginRes.status).toBe(403);

    const missingOriginReq = new Request("http://localhost:3000/api/me/preferences", {
      method: "PATCH",
      headers: {
        host: "localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({ preferredLocale: "en" }),
    });
    const missingOriginRes = await preferencesPatch(missingOriginReq);
    expect(missingOriginRes.status).toBe(403);
  });

  it("bootstraps Leader requiring >= 12-char passphrase and allows Leader login", async () => {
    await expect(
      bootstrapLeader({
        inviteCode: TEST_INVITE,
        displayName: "LeaderGrace",
        passphrase: "short123456",
      }),
    ).rejects.toThrow();

    const created = await bootstrapLeader({
      inviteCode: TEST_INVITE,
      displayName: "LeaderGrace",
      passphrase: "SanctuaryLeader#2026",
      preferredLocale: "th",
    });
    expect(created.role).toBe("LEADER");

    const loginRes = await loginPost(
      makeJsonReq("/api/auth/login", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "LeaderGrace",
        secret: "SanctuaryLeader#2026",
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as { user: { role: string } };
    expect(loginBody.user.role).toBe("LEADER");
  });

  it("enforces 5-attempt account lockout and 10-attempt IP lockout (429 for 15m)", async () => {
    await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "LockTarget",
        ageGroup: "UNDER_20",
        parentalConsentAccepted: true,
        pin: "112233",
        preferredLocale: "th",
      }),
    );

    for (let i = 1; i <= 4; i++) {
      const failRes = await loginPost(
        makeJsonReq(
          "/api/auth/login",
          "POST",
          { inviteCode: TEST_INVITE, displayName: "LockTarget", secret: "000000" },
          { "x-forwarded-for": "10.0.0.1" },
        ),
      );
      expect(failRes.status).toBe(401);
    }

    const fifthRes = await loginPost(
      makeJsonReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "LockTarget", secret: "000000" },
        { "x-forwarded-for": "10.0.0.1" },
      ),
    );
    expect(fifthRes.status).toBe(429);
    expect(fifthRes.headers.get("retry-after")).toBeTruthy();

    // Even the correct PIN from a different IP stays locked for 15m
    const lockedCorrectRes = await loginPost(
      makeJsonReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "LockTarget", secret: "112233" },
        { "x-forwarded-for": "10.0.0.99" },
      ),
    );
    expect(lockedCorrectRes.status).toBe(429);

    // IP lockout after 10 failures on a separate IP
    for (let i = 1; i <= 9; i++) {
      const res = await loginPost(
        makeJsonReq(
          "/api/auth/login",
          "POST",
          { inviteCode: TEST_INVITE, displayName: `MissingUser${i}`, secret: "000000" },
          { "x-forwarded-for": "10.0.0.2" },
        ),
      );
      expect(res.status).toBe(401);
    }

    const tenthIpRes = await loginPost(
      makeJsonReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "MissingUser10", secret: "000000" },
        { "x-forwarded-for": "10.0.0.2" },
      ),
    );
    expect(tenthIpRes.status).toBe(429);
  });

  it("revokes active sessions via sessionVersion on Leader PIN reset, updates preferences, and records telemetry", async () => {
    await bootstrapLeader({
      inviteCode: TEST_INVITE,
      displayName: "LeaderAdmin",
      passphrase: "LeaderStrongPass#2026",
    });

    const youthJoin = await joinPost(
      makeJsonReq("/api/auth/join", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "YouthOne",
        ageGroup: "UNDER_20",
        parentalConsentAccepted: true,
        pin: "123456",
        preferredLocale: "th",
      }),
    );
    const youthOldCookie = extractSessionCookie(youthJoin);
    const youthJoinedData = (await youthJoin.json()) as { user: { id: string } };

    const meBefore = await meGet(
      makeJsonReq("/api/me", "GET", undefined, { cookie: youthOldCookie }),
    );
    expect(meBefore.status).toBe(200);

    // Youth cannot call reset-pin
    const youthForbidden = await resetPinPost(
      makeJsonReq(
        "/api/auth/reset-pin",
        "POST",
        { targetUserId: youthJoinedData.user.id, newPin: "654321" },
        { cookie: youthOldCookie },
      ),
    );
    expect(youthForbidden.status).toBe(403);

    const leaderLogin = await loginPost(
      makeJsonReq("/api/auth/login", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "LeaderAdmin",
        secret: "LeaderStrongPass#2026",
      }),
    );
    const leaderCookie = extractSessionCookie(leaderLogin);

    const resetRes = await resetPinPost(
      makeJsonReq(
        "/api/auth/reset-pin",
        "POST",
        { targetUserId: youthJoinedData.user.id, newPin: "654321" },
        { cookie: leaderCookie },
      ),
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { sessionVersion: number };
    expect(resetBody.sessionVersion).toBe(2);

    // Old session token is invalidated immediately
    const meRevoked = await meGet(
      makeJsonReq("/api/me", "GET", undefined, { cookie: youthOldCookie }),
    );
    expect(meRevoked.status).toBe(401);

    const youthReLogin = await loginPost(
      makeJsonReq("/api/auth/login", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "YouthOne",
        secret: "654321",
      }),
    );
    expect(youthReLogin.status).toBe(200);
    const youthNewCookie = extractSessionCookie(youthReLogin);

    const prefRes = await preferencesPatch(
      makeJsonReq(
        "/api/me/preferences",
        "PATCH",
        { preferredLocale: "en", preferredBibleVersion: "ESV" },
        { cookie: youthNewCookie },
      ),
    );
    expect(prefRes.status).toBe(200);

    const hbRes = await mePost(
      makeJsonReq("/api/me", "POST", {}, { cookie: youthNewCookie }),
    );
    expect(hbRes.status).toBe(200);

    const logoutRes = await logoutPost(
      makeJsonReq("/api/auth/logout", "POST", {}, { cookie: youthNewCookie }),
    );
    expect(logoutRes.status).toBe(200);
    const clearedHeader = logoutRes.headers.getSetCookie().join(";");
    expect(clearedHeader.toLowerCase()).toContain("max-age=0");

    const userEvents = await db
      .select()
      .from(schema.telemetryEvents)
      .where(eq(schema.telemetryEvents.userId, youthJoinedData.user.id));
    const names = new Set(userEvents.map((e) => e.eventName));
    expect(names.has("session_start")).toBe(true);
    expect(names.has("bible_version_changed")).toBe(true);
    expect(names.has("session_heartbeat")).toBe(true);
    expect(names.has("session_end")).toBe(true);
  });

  it("serves static-map Bible Packs with ETag/304 and returns 400 on invalid codes", async () => {
    let thEtag = "";
    for (const code of ["TH1971", "THSV11", "ESV", "NIV"]) {
      const res = await packGet(
        new Request(`http://localhost:3000/api/content/bible-pack/${code}`),
        { params: Promise.resolve({ versionCode: code }) },
      );
      expect(res.status).toBe(200);
      const etag = res.headers.get("etag");
      expect(etag).toBeTruthy();
      const body = (await res.json()) as { versionCode: string; books: Record<string, unknown> };
      expect(body.versionCode).toBe(code);
      expect(Object.keys(body.books).length).toBeGreaterThanOrEqual(66);
      if (code === "TH1971") {
        thEtag = etag ?? "";
      }
    }

    const notModified = await packGet(
      new Request("http://localhost:3000/api/content/bible-pack/TH1971", {
        headers: { "if-none-match": thEtag },
      }),
      { params: Promise.resolve({ versionCode: "TH1971" }) },
    );
    expect(notModified.status).toBe(304);

    for (const badCode of ["KJV", "../package.json", "__proto__"]) {
      const badRes = await packGet(
        new Request(`http://localhost:3000/api/content/bible-pack/${encodeURIComponent(badCode)}`),
        { params: Promise.resolve({ versionCode: badCode }) },
      );
      expect(badRes.status).toBe(400);
    }
  });

  it("streams initial snapshot, live broadcasts, keepalive heartbeat, abort unsubscribe, and telemetry sanitization", async () => {
    const b1 = getBroadcaster();
    const b2 = getBroadcaster();
    expect(b1).toBe(b2);
    expect(SSE_HEARTBEAT_MS).toBe(20_000);

    const ac = new AbortController();
    const req = new Request("http://localhost:3000/api/sse-test", {
      signal: ac.signal,
    });

    const sseRes = await createSseResponse({
      request: req,
      channel: "test:channel",
      heartbeatMs: 40,
      getSnapshot: async () => ({ hello: "sanctuary" }),
    });

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(sseRes.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(b1.listenerCount("test:channel")).toBe(1);

    const reader = sseRes.body?.getReader();
    expect(reader).toBeDefined();
    const decoder = new TextDecoder();

    let collected = "";
    const firstChunk = await reader!.read();
    collected += decoder.decode(firstChunk.value);
    expect(collected).toContain("event: snapshot");
    expect(collected).toContain('"hello":"sanctuary"');

    b1.publish("test:channel", { event: "tile_placed", data: { q: 1, r: 0 } });

    const deadline = Date.now() + 500;
    while (
      (!collected.includes("event: tile_placed") || !collected.includes(": keepalive")) &&
      Date.now() < deadline
    ) {
      const next = await reader!.read();
      if (next.done) break;
      collected += decoder.decode(next.value);
    }

    expect(collected).toContain("event: tile_placed");
    expect(collected).toContain(": keepalive");

    ac.abort();
    await new Promise((r) => setTimeout(r, 20));
    expect(b1.listenerCount("test:channel")).toBe(0);

    await emitTelemetry({
      churchId,
      userId: null,
      eventName: "sanctuary_checkin_completed",
      props: {
        method: "QR_PIN",
        lat: 13.7563,
        lng: 100.5018,
        pin: "123456",
        verseText: "In the beginning...",
        nested: { latitude: 1.23, safeField: "ok" },
      },
    });

    const [savedTelemetry] = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.churchId, churchId),
          eq(schema.telemetryEvents.eventName, "sanctuary_checkin_completed"),
        ),
      );
    expect(savedTelemetry?.propsJson).toEqual({
      method: "QR_PIN",
      nested: { safeField: "ok" },
    });
  });
});
