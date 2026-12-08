import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { resetAllIpLockouts } from "@/server/auth/pin";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import {
  resetRaidRuntimeForTests,
  resolveRaidRound,
} from "@/server/services/raid";
import { bootstrapLeader } from "../../scripts/bootstrap-leader";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as battlesPost } from "@/app/api/battles/route";
import { POST as battleAnswerPost } from "@/app/api/battles/[id]/answer/route";
import { POST as sanctuaryCheckinPost } from "@/app/api/sanctuary/checkin/route";
import { POST as eldersScanPost } from "@/app/api/elders/scan/route";
import { POST as raidsPost } from "@/app/api/raids/route";
import { POST as raidJoinPost } from "@/app/api/raids/[id]/join/route";
import { POST as raidRoundActionPost } from "@/app/api/raids/[id]/round-action/route";
import { POST as leaderPrintCardsPost } from "@/app/api/leader/elders/print-cards/route";
import { generateRotatingPin } from "@/domain/sanctuary/presence";

const TEST_INVITE = "P0SEC26";
const QR_SECRET = "p0-sec-qr-secret-32bytes-minimum!";

function makeReq(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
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

function extractCookie(res: Response): string {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith("ba_session="));
  if (!raw) throw new Error("Missing ba_session cookie");
  return raw.split(";")[0] ?? "";
}

async function joinYouth(displayName: string, pin = "123456") {
  const res = await joinPost(
    makeReq("/api/auth/join", "POST", {
      inviteCode: TEST_INVITE,
      displayName,
      ageGroup: "UNDER_20",
      parentalConsentAccepted: true,
      pin,
      preferredLocale: "th",
    }),
  );
  if (res.status !== 201) {
    throw new Error(`Join failed for ${displayName}: ${res.status}`);
  }
  const body = (await res.json()) as { user: { id: string } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

describe("P0 Security Integration Tests", () => {
  let churchId = "";
  let leaderCookie = "";

  beforeEach(async () => {
    resetRaidRuntimeForTests();
    resetAllIpLockouts();
    getBroadcaster().clearAll();

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, TEST_INVITE));
    const [church] = await db
      .insert(schema.churches)
      .values({
        name: "P0 Test Sanctuary",
        inviteCode: TEST_INVITE,
        qrSecret: QR_SECRET,
        timezone: "Asia/Bangkok",
        overrideMode: "FORCE_OPEN",
      })
      .returning();
    if (!church) throw new Error("Failed to insert test church");
    churchId = church.id;

    await db.insert(schema.questions).values(
      Array.from({ length: 8 }, (_, idx) => ({
        churchId,
        type: "QUIZ_CLASH" as const,
        format: "MCQ_4" as const,
        promptI18n: { th: `คำถาม ${idx + 1}`, en: `Question ${idx + 1}` },
        optionsI18n: [
          { th: "ก", en: "A" },
          { th: "ข", en: "B" },
          { th: "ค", en: "C" },
          { th: "ง", en: "D" },
        ],
        correctIndex: 0,
        bookId: "PSA",
        chapter: 23,
        verseStart: 1,
        weekNumber: 1,
        approvalStatus: "APPROVED" as const,
      })),
    );

    await bootstrapLeader({
      inviteCode: TEST_INVITE,
      displayName: "P0Leader",
      passphrase: "P0LeaderStrongPass#2026",
    });
    const loginRes = await loginPost(
      makeReq("/api/auth/login", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "P0Leader",
        secret: "P0LeaderStrongPass#2026",
      }),
    );
    leaderCookie = extractCookie(loginRes);
  });

  it("does not reset IP failure count on valid login and enforces atomic account lockout under concurrency", async () => {
    await joinYouth("Throwaway", "654321");
    const victim = await joinYouth("VictimYouth", "112233");

    const attackerIp = { "x-forwarded-for": "203.0.113.50" };
    // 5 failed guesses on missing users, interleaved with a valid Throwaway login
    for (let i = 0; i < 5; i++) {
      const fail = await loginPost(
        makeReq(
          "/api/auth/login",
          "POST",
          { inviteCode: TEST_INVITE, displayName: `Ghost${i}`, secret: "000000" },
          attackerIp,
        ),
      );
      expect(fail.status).toBe(401);
    }

    const okLogin = await loginPost(
      makeReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "Throwaway", secret: "654321" },
        attackerIp,
      ),
    );
    expect(okLogin.status).toBe(200);

    // Next 5 failures (reaching 10 total) MUST still trigger 429 IP lockout
    for (let i = 5; i < 9; i++) {
      const fail = await loginPost(
        makeReq(
          "/api/auth/login",
          "POST",
          { inviteCode: TEST_INVITE, displayName: `Ghost${i}`, secret: "000000" },
          attackerIp,
        ),
      );
      expect(fail.status).toBe(401);
    }
    const tenth = await loginPost(
      makeReq(
        "/api/auth/login",
        "POST",
        { inviteCode: TEST_INVITE, displayName: "Ghost9", secret: "000000" },
        attackerIp,
      ),
    );
    expect(tenth.status).toBe(429);

    // Concurrent wrong guesses on VictimYouth from separate IPs atomically accumulate to >= 5
    const concurrentFails = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        loginPost(
          makeReq(
            "/api/auth/login",
            "POST",
            { inviteCode: TEST_INVITE, displayName: "VictimYouth", secret: "999999" },
            { "x-forwarded-for": `203.0.113.${60 + i}` },
          ),
        ),
      ),
    );
    expect(concurrentFails.some((r) => r.status === 429)).toBe(true);
    const [victimRow] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, victim.userId));
    expect(victimRow?.pinFailedAttempts).toBeGreaterThanOrEqual(5);
    expect(victimRow?.pinLockedUntil).not.toBeNull();
  });

  it("rate limits /api/sanctuary/checkin and /api/elders/scan against brute force (429)", async () => {
    const youth = await joinYouth("RateYouth", "123456");

    for (let i = 0; i < 4; i++) {
      const res = await sanctuaryCheckinPost(
        makeReq("/api/sanctuary/checkin", "POST", { pin: "000000" }, { cookie: youth.cookie }),
      );
      expect(res.status).toBe(401);
    }
    const fifthCheckin = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: "000000" }, { cookie: youth.cookie }),
    );
    expect(fifthCheckin.status).toBe(429);

    // Check in cleanly using a second youth + valid rotating PIN, then test /api/elders/scan rate limit
    const youth2 = await joinYouth("ElderScanYouth", "123456");
    const validPin = generateRotatingPin(QR_SECRET, new Date());
    const validCheckin = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin: validPin }, { cookie: youth2.cookie }),
    );
    expect(validCheckin.status).toBe(201);

    const cardRes = await leaderPrintCardsPost(
      makeReq(
        "/api/leader/elders/print-cards",
        "POST",
        { displayName: "Elder Somchai" },
        { cookie: leaderCookie },
      ),
    );
    const cardBody = (await cardRes.json()) as { elder: { id: string } };

    for (let i = 0; i < 4; i++) {
      const scanRes = await eldersScanPost(
        makeReq(
          "/api/elders/scan",
          "POST",
          { elderId: cardBody.elder.id, backupCode: "ZZZZ" },
          { cookie: youth2.cookie },
        ),
      );
      expect(scanRes.status).toBe(401);
    }
    const fifthScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: cardBody.elder.id, backupCode: "ZZZZ" },
        { cookie: youth2.cookie },
      ),
    );
    expect(fifthScan.status).toBe(429);
  });

  it("ignores client-forged raid cardDamage/teamHeal, blocks duplicate round submissions, and prevents concurrent round cascade collapse", async () => {
    const p1 = await joinYouth("RaidP1");
    const p2 = await joinYouth("RaidP2");

    const createRaid = await raidsPost(
      makeReq("/api/raids", "POST", { bossId: "goliath_of_doubt" }, { cookie: leaderCookie }),
    );
    const created = (await createRaid.json()) as { raid: { id: string } };

    await raidJoinPost(
      makeReq(`/api/raids/${created.raid.id}/join`, "POST", {}, { cookie: p1.cookie }),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    await raidJoinPost(
      makeReq(`/api/raids/${created.raid.id}/join`, "POST", {}, { cookie: p2.cookie }),
      { params: Promise.resolve({ id: created.raid.id }) },
    );

    // P1 submits forged cardDamage: 30, teamHeal: 20 -> ignored; duplicate submission -> 409
    const sub1 = await raidRoundActionPost(
      makeReq(
        `/api/raids/${created.raid.id}/round-action`,
        "POST",
        { choiceIndex: 0, cardDamage: 30, teamHeal: 20 },
        { cookie: p1.cookie },
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(sub1.status).toBe(200);

    const dupSub1 = await raidRoundActionPost(
      makeReq(
        `/api/raids/${created.raid.id}/round-action`,
        "POST",
        { choiceIndex: 0 },
        { cookie: p1.cookie },
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(dupSub1.status).toBe(409);

    // Concurrent resolveRaidRound for Round 1 -> advances to Round 2 exactly once (never Round 3)
    const [resA, resB] = await Promise.all([
      resolveRaidRound(created.raid.id, 1),
      resolveRaidRound(created.raid.id, 1),
    ]);
    const resolvedCount = [resA, resB].filter(Boolean).length;
    expect(resolvedCount).toBe(1);

    const [raidAfter] = await db
      .select()
      .from(schema.raids)
      .where(eq(schema.raids.id, created.raid.id));
    expect(raidAfter?.currentRound).toBe(2);
    // Server baseline (not forged 30): P1=12+8=20 * 1.0 = 20 (since 1/2 = 50% < 70% Unity Miracle)
    expect(raidAfter?.currentHp).toBe(300 - 20);
  });

  it("blocks actions on unjoined SPARRING rooms with 409 WAITING_FOR_OPPONENT", async () => {
    const p1 = await joinYouth("SparHost");
    const createRes = await battlesPost(
      makeReq(
        "/api/battles",
        "POST",
        { mode: "SPARRING", bossId: "storm_of_anxiety" },
        { cookie: p1.cookie },
      ),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { matchId: string };

    const ansRes = await battleAnswerPost(
      makeReq(`/api/battles/${created.matchId}/answer`, "POST", { choiceIndex: 0 }, { cookie: p1.cookie }),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(ansRes.status).toBe(409);
    const ansBody = (await ansRes.json()) as { code?: string };
    expect(ansBody.code).toBe("WAITING_FOR_OPPONENT");
  });
});
