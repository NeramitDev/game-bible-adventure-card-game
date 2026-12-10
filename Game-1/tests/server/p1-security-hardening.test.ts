import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { resetAllIpLockouts } from "@/server/auth/pin";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { resetRaidRuntimeForTests } from "@/server/services/raid";
import { setChurchOverride } from "@/server/services/leader";
import { bootstrapLeader } from "../../scripts/bootstrap-leader";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet, POST as mePost } from "@/app/api/me/route";
import { signSessionToken } from "@/server/auth/session";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import { POST as battlesPost } from "@/app/api/battles/route";
import { POST as battleAbandonPost } from "@/app/api/battles/[id]/abandon/route";
import { POST as raidsPost } from "@/app/api/raids/route";
import { GET as raidEventsGet } from "@/app/api/raids/[id]/events/route";
import { POST as islandPlacePost } from "@/app/api/island/place/route";
import { POST as sanctuaryCheckinPost } from "@/app/api/sanctuary/checkin/route";
import { POST as eldersScanPost } from "@/app/api/elders/scan/route";
import { POST as elderNotePost } from "@/app/api/elder/[token]/note/route";
import { POST as leaderOverridePost } from "@/app/api/leader/override/route";
import { DELETE as leaderSchedDelete, POST as leaderSchedPost } from "@/app/api/leader/schedules/route";
import { PATCH as leaderQPatch, POST as leaderQImportPost } from "@/app/api/leader/questions/import/route";
import { POST as leaderResetPinPost } from "@/app/api/leader/reset-pin/route";
import { POST as leaderBibleVerifyPost } from "@/app/api/leader/bible-verify/[userId]/route";
import { PATCH as leaderEldersPatch, POST as leaderEldersPost } from "@/app/api/leader/elders/print-cards/route";
import { generateRotatingPin } from "@/domain/sanctuary/presence";

const INVITE_A = "P1CHURCHA";
const INVITE_B = "P1CHURCHB";
const QR_A = "p1-church-a-qr-secret-32bytes-min!";
const QR_B = "p1-church-b-qr-secret-32bytes-min!";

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

async function seedChurchWithQuestions(inviteCode: string, name: string, qrSecret: string) {
  await db.delete(schema.churches).where(eq(schema.churches.inviteCode, inviteCode));
  const [church] = await db
    .insert(schema.churches)
    .values({
      name,
      inviteCode,
      qrSecret,
      timezone: "Asia/Bangkok",
      overrideMode: "FORCE_OPEN",
    })
    .returning();
  if (!church) throw new Error(`Failed to insert ${inviteCode}`);

  await db.insert(schema.questions).values(
    Array.from({ length: 4 }, (_, idx) => ({
      churchId: church.id,
      type: "QUIZ_CLASH" as const,
      format: "MCQ_4" as const,
      promptI18n: { th: `${inviteCode} Q${idx}`, en: `${inviteCode} Q${idx}` },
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
  return church;
}

async function joinAndLoginYouth(inviteCode: string, displayName: string) {
  const res = await joinPost(
    makeReq("/api/auth/join", "POST", {
      inviteCode,
      displayName,
      ageGroup: "UNDER_20",
      parentalConsentAccepted: true,
      pin: "123456",
      preferredLocale: "th",
    }),
  );
  if (res.status !== 201) throw new Error(`Join failed ${displayName}: ${res.status}`);
  const body = (await res.json()) as { user: { id: string } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

describe("P1 Security, Multi-Tenant IDOR, CSRF, Economy & Elder/Projector Hardening", () => {
  let churchAId = "";
  let churchBId = "";
  let leaderACookie = "";
  let leaderBCookie = "";

  beforeEach(async () => {
    resetRaidRuntimeForTests();
    resetAllIpLockouts();
    getBroadcaster().clearAll();

    const churchA = await seedChurchWithQuestions(INVITE_A, "Church A", QR_A);
    const churchB = await seedChurchWithQuestions(INVITE_B, "Church B", QR_B);
    churchAId = churchA.id;
    churchBId = churchB.id;

    await bootstrapLeader({
      inviteCode: INVITE_A,
      displayName: "LeaderA",
      passphrase: "LeaderAPassword#2026",
    });
    await bootstrapLeader({
      inviteCode: INVITE_B,
      displayName: "LeaderB",
      passphrase: "LeaderBPassword#2026",
    });

    const loginA = await loginPost(
      makeReq("/api/auth/login", "POST", {
        inviteCode: INVITE_A,
        displayName: "LeaderA",
        secret: "LeaderAPassword#2026",
      }),
    );
    leaderACookie = extractCookie(loginA);

    const loginB = await loginPost(
      makeReq("/api/auth/login", "POST", {
        inviteCode: INVITE_B,
        displayName: "LeaderB",
        secret: "LeaderBPassword#2026",
      }),
    );
    leaderBCookie = extractCookie(loginB);
  });

  it("enforces Leader RBAC (Youth=403) and strict 2-church multi-tenant IDOR isolation across all /api/leader/* routes", async () => {
    const youthA = await joinAndLoginYouth(INVITE_A, "YouthA");
    const youthB = await joinAndLoginYouth(INVITE_B, "YouthB");

    // YouthA cannot access any Leader mutation route (403)
    expect(
      (await leaderOverridePost(makeReq("/api/leader/override", "POST", { overrideMode: "FORCE_OPEN" }, { cookie: youthA.cookie }))).status,
    ).toBe(403);
    expect(
      (await leaderSchedPost(makeReq("/api/leader/schedules", "POST", { dayOfWeek: 0, startTime: "09:00", endTime: "10:00", windowMode: "SANCTUARY_OPEN", labelI18n: { th: "x", en: "x" } }, { cookie: youthA.cookie }))).status,
    ).toBe(403);
    expect(
      (await leaderQImportPost(makeReq("/api/leader/questions/import", "POST", { questions: [] }, { cookie: youthA.cookie }))).status,
    ).toBe(403);
    expect(
      (await leaderResetPinPost(makeReq("/api/leader/reset-pin", "POST", { targetUserId: youthA.userId, newPin: "654321" }, { cookie: youthA.cookie }))).status,
    ).toBe(403);
    expect(
      (await leaderBibleVerifyPost(makeReq(`/api/leader/bible-verify/${youthA.userId}`, "POST", {}, { cookie: youthA.cookie }), { params: Promise.resolve({ userId: youthA.userId }) })).status,
    ).toBe(403);
    expect(
      (await leaderEldersPost(makeReq("/api/leader/elders/print-cards", "POST", { displayName: "E" }, { cookie: youthA.cookie }))).status,
    ).toBe(403);

    // LeaderB creates schedule, elder, and pending question in Church B
    const schedBRes = await leaderSchedPost(
      makeReq(
        "/api/leader/schedules",
        "POST",
        {
          dayOfWeek: 0,
          startTime: "09:00",
          endTime: "10:00",
          windowMode: "WORSHIP_LOCK",
          labelI18n: { th: "นมัสการ", en: "Worship" },
        },
        { cookie: leaderBCookie },
      ),
    );
    const schedB = ((await schedBRes.json()) as { schedule: { id: string } }).schedule;

    const elderBRes = await leaderEldersPost(
      makeReq("/api/leader/elders/print-cards", "POST", { displayName: "ElderB" }, { cookie: leaderBCookie }),
    );
    const elderB = ((await elderBRes.json()) as { elder: { id: string } }).elder;

    const [qB] = await db
      .insert(schema.questions)
      .values({
        churchId: churchBId,
        type: "QUIZ_CLASH",
        format: "TRUE_FALSE",
        promptI18n: { th: "B", en: "B" },
        optionsI18n: [{ th: "จ", en: "T" }, { th: "ท", en: "F" }],
        correctIndex: 0,
        bookId: "PSA",
        chapter: 23,
        verseStart: 1,
        approvalStatus: "PENDING",
      })
      .returning();

    // LeaderA cannot mutate any Church B resource
    expect(
      (await leaderResetPinPost(makeReq("/api/leader/reset-pin", "POST", { targetUserId: youthB.userId, newPin: "654321" }, { cookie: leaderACookie }))).status,
    ).toBe(404);
    expect(
      (await leaderBibleVerifyPost(makeReq(`/api/leader/bible-verify/${youthB.userId}`, "POST", {}, { cookie: leaderACookie }), { params: Promise.resolve({ userId: youthB.userId }) })).status,
    ).toBe(404);
    expect(
      (await leaderSchedDelete(makeReq("/api/leader/schedules", "DELETE", { scheduleId: schedB.id }, { cookie: leaderACookie }))).status,
    ).toBe(404);
    expect(
      (await leaderEldersPatch(makeReq("/api/leader/elders/print-cards", "PATCH", { elderId: elderB.id, action: "DEACTIVATE" }, { cookie: leaderACookie }))).status,
    ).toBe(404);

    await leaderQPatch(
      makeReq(
        "/api/leader/questions/import",
        "PATCH",
        { questionIds: [qB!.id], approvalStatus: "APPROVED" },
        { cookie: leaderACookie },
      ),
    );
    const [qBAfter] = await db.select().from(schema.questions).where(eq(schema.questions.id, qB!.id));
    expect(qBAfter?.approvalStatus).toBe("PENDING");
  });

  it("enforces CSRF origin + scheme validation across gameplay, leader, elder, and check-in mutations", async () => {
    const evilHeaders = { origin: "https://evil.example", host: "localhost:3000" };
    const schemeMismatchHeaders = { origin: "https://localhost:3000", host: "localhost:3000" };

    expect((await leaderOverridePost(makeReq("/api/leader/override", "POST", { overrideMode: "AUTO" }, evilHeaders))).status).toBe(403);
    expect((await elderNotePost(makeReq("/api/elder/tok/note", "POST", { th: "a", en: "b" }, evilHeaders), { params: Promise.resolve({ token: "tok" }) })).status).toBe(403);
    expect((await battlesPost(makeReq("/api/battles", "POST", { mode: "PVE" }, evilHeaders))).status).toBe(403);
    expect((await raidsPost(makeReq("/api/raids", "POST", { bossId: "goliath_of_doubt" }, evilHeaders))).status).toBe(403);
    expect((await islandPlacePost(makeReq("/api/island/place", "POST", { q: 1, r: 0, tileType: "prayer_tent" }, evilHeaders))).status).toBe(403);
    expect((await sanctuaryCheckinPost(makeReq("/api/sanctuary/checkin", "POST", { pin: "123456" }, schemeMismatchHeaders))).status).toBe(403);
  });

  it("enforces 3/day Oil cap, blocks cross-day PAUSED_WORSHIP refund, redacts 1v1 secrets, proactively pauses battles on WORSHIP_LOCK, and throttles heartbeats", async () => {
    const p1 = await joinAndLoginYouth(INVITE_A, "EcoP1");
    const p2 = await joinAndLoginYouth(INVITE_A, "EcoP2");

    // Exhaust 3/3 Lamp Oil -> 4th PvE match rejected with 409 NO_LAMP_OIL
    for (let i = 0; i < 3; i++) {
      const m = await battlesPost(makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, { cookie: p1.cookie }));
      expect(m.status).toBe(201);
    }
    const fourth = await battlesPost(makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, { cookie: p1.cookie }));
    expect(fourth.status).toBe(409);
    expect(((await fourth.json()) as { code?: string }).code).toBe("NO_LAMP_OIL");

    // Cross-day PAUSED_WORSHIP abandon yields 0 refund on today's fresh Oil
    await db.update(schema.users).set({ lampOil: 2 }).where(eq(schema.users.id, p1.userId));
    const [oldPaused] = await db
      .insert(schema.battleMatches)
      .values({
        churchId: churchAId,
        mode: "PVE",
        status: "PAUSED_WORSHIP",
        turn: 1,
        version: 1,
        createdAt: new Date(Date.now() - 36 * 60 * 60 * 1000),
        stateJson: {
          mode: "PVE",
          bossId: "goliath_of_doubt",
          turn: 1,
          phase: "PAUSED_WORSHIP",
          pausedFromPhase: "QUIZ_CLASH",
          pausedRemainingMs: 10_000,
          phaseIssuedAtMs: 1_000,
          phaseDeadlineAtMs: null,
          rngState: 123,
          quizQuestions: [],
          currentQuizIndex: 0,
          currentRelic: "oil_lamp",
          relicAwardedTo: null,
          players: {
            P1: {
              userId: p1.userId,
              heroId: "worshipper",
              heroHp: 20,
              heroMaxHp: 20,
              heroArmor: 0,
              mana: 2,
              maxMana: 2,
              spiritGauge: 0,
              isTransformed: false,
              transformTurnsLeft: 0,
              combo: 0,
              hand: [],
              deck: [],
              board: [],
              bossHp: 30,
              bossMaxHp: 30,
              bossShield: 0,
              bossBarriers: [],
              totalBossDamageDealt: 0,
              hasSwordCarrier: false,
              activeQuizBuffs: [],
              pendingQuizBuffs: [],
              heldRelic: null,
              lastQuizResult: null,
              missedReferences: [],
              readyForCombat: false,
              usedHeroPowerThisTurn: false,
              quizFastThisTurn: false,
              nextAttackBonus: 0,
              nextCardCostDiscount: 0,
            },
            P2: null,
          },
          winnerSide: null,
        },
      })
      .returning();

    const abRes = await battleAbandonPost(
      makeReq(`/api/battles/${oldPaused!.id}/abandon`, "POST", {}, { cookie: p1.cookie }),
      { params: Promise.resolve({ id: oldPaused!.id }) },
    );
    expect(abRes.status).toBe(200);
    expect(((await abRes.json()) as { refundedOil: number }).refundedOil).toBe(0);

    // 1v1 snapshot redacts opponent hand/deck/rngState and proactive WORSHIP_LOCK pauses active match
    await db.update(schema.users).set({ lampOil: 3 }).where(eq(schema.users.id, p1.userId));
    const roomRes = await battlesPost(makeReq("/api/battles", "POST", { mode: "PVP_SHARED_BOSS", bossId: "goliath_of_doubt" }, { cookie: p1.cookie }));
    const room = (await roomRes.json()) as { matchId: string; roomCode: string };
    const joinRes = await battlesPost(makeReq("/api/battles", "POST", { mode: "PVP_SHARED_BOSS", roomCode: room.roomCode }, { cookie: p2.cookie }));
    const joined = (await joinRes.json()) as {
      state: { rngState: number; players: { P1: { hand: unknown[]; deck: unknown[] }; P2: { hand: unknown[] } } };
    };
    expect(joined.state.rngState).toBe(0);
    expect(joined.state.players.P1.hand).toEqual([]);
    expect(joined.state.players.P1.deck).toEqual([]);
    expect(joined.state.players.P2.hand.length).toBeGreaterThan(0);

    await setChurchOverride(churchAId, "FORCE_WORSHIP_LOCK");
    const [pausedRow] = await db.select().from(schema.battleMatches).where(eq(schema.battleMatches.id, room.matchId));
    expect(pausedRow?.status).toBe("PAUSED_WORSHIP");
    await setChurchOverride(churchAId, "AUTO");
    const [resumedRow] = await db.select().from(schema.battleMatches).where(eq(schema.battleMatches.id, room.matchId));
    expect(resumedRow?.status).toBe("ACTIVE");

    // GET /api/me atomic reset & POST /api/me heartbeat throttling (429)
    expect((await meGet(makeReq("/api/me", "GET", undefined, { cookie: p1.cookie }))).status).toBe(200);
    expect((await mePost(makeReq("/api/me", "POST", {}, { cookie: p1.cookie }))).status).toBe(200);
    expect((await mePost(makeReq("/api/me", "POST", {}, { cookie: p1.cookie }))).status).toBe(429);
  });

  it("supports backupCode scan without elderId, Elder link rotation/deactivation, and expires Projector token on raid completion", async () => {
    const youthA = await joinAndLoginYouth(INVITE_A, "ElderFlowYouth");
    const pin = generateRotatingPin(QR_A, new Date());
    expect(
      (await sanctuaryCheckinPost(makeReq("/api/sanctuary/checkin", "POST", { pin }, { cookie: youthA.cookie }))).status,
    ).toBe(201);

    const createElderRes = await leaderEldersPost(
      makeReq("/api/leader/elders/print-cards", "POST", { displayName: "Elder Chai" }, { cookie: leaderACookie }),
    );
    const createdElder = (await createElderRes.json()) as {
      elder: { id: string };
      magicToken: string;
      card: { backupCode: string };
    };

    // Scan using ONLY 4-char backupCode (no elderId)
    const scanRes = await eldersScanPost(
      makeReq("/api/elders/scan", "POST", { backupCode: createdElder.card.backupCode }, { cookie: youthA.cookie }),
    );
    expect(scanRes.status).toBe(201);

    // Rotate magic link -> old token stops working
    const rotateRes = await leaderEldersPatch(
      makeReq(
        "/api/leader/elders/print-cards",
        "PATCH",
        { elderId: createdElder.elder.id, action: "ROTATE_LINK" },
        { cookie: leaderACookie },
      ),
    );
    expect(rotateRes.status).toBe(200);
    const oldNoteRes = await elderNotePost(
      makeReq(`/api/elder/${createdElder.magicToken}/note`, "POST", { th: "สวัสดี", en: "Hi" }),
      { params: Promise.resolve({ token: createdElder.magicToken }) },
    );
    expect(oldNoteRes.status).toBe(404);

    // Deactivate elder -> cannot be scanned by another youth
    await leaderEldersPatch(
      makeReq(
        "/api/leader/elders/print-cards",
        "PATCH",
        { elderId: createdElder.elder.id, action: "DEACTIVATE" },
        { cookie: leaderACookie },
      ),
    );
    const youthA2 = await joinAndLoginYouth(INVITE_A, "ElderFlowYouth2");
    await sanctuaryCheckinPost(makeReq("/api/sanctuary/checkin", "POST", { pin }, { cookie: youthA2.cookie }));
    const scanDeactivated = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: createdElder.elder.id, backupCode: createdElder.card.backupCode },
        { cookie: youthA2.cookie },
      ),
    );
    expect(scanDeactivated.status).toBe(404);

    // Projector token rejected (403) once raid reaches ENDED/VICTORY
    const raidRes = await raidsPost(
      makeReq("/api/raids", "POST", { bossId: "goliath_of_doubt" }, { cookie: leaderACookie }),
    );
    const raidBody = (await raidRes.json()) as { raid: { id: string }; projectorToken: string };
    await db
      .update(schema.raids)
      .set({ status: "ENDED" })
      .where(and(eq(schema.raids.id, raidBody.raid.id), eq(schema.raids.churchId, churchAId)));

    const projEvents = await raidEventsGet(
      makeReq(`/api/raids/${raidBody.raid.id}/events?projectorToken=${encodeURIComponent(raidBody.projectorToken)}`, "GET"),
      { params: Promise.resolve({ id: raidBody.raid.id }) },
    );
    expect(projEvents.status).toBe(403);
  });

  it("revokes sessionVersion on logout, rejects role mismatch tokens, returns uniform 404 on cross-church raid SSE, and strips snake_case telemetry secrets", async () => {
    const youthA = await joinAndLoginYouth(INVITE_A, "P2SecYouth");

    // Forged role claim (user is YOUTH in DB, token says LEADER) -> 401
    const [dbYouth] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, youthA.userId));
    const mismatchedRoleToken = signSessionToken({
      userId: dbYouth!.id,
      churchId: dbYouth!.churchId,
      role: "LEADER",
      sessionVersion: dbYouth!.sessionVersion,
    });
    const roleMismatchRes = await meGet(
      makeReq("/api/me", "GET", undefined, { cookie: `ba_session=${mismatchedRoleToken}` }),
    );
    expect(roleMismatchRes.status).toBe(401);

    // Cross-church raid SSE returns uniform 404 (not 403)
    const raidRes = await raidsPost(
      makeReq("/api/raids", "POST", { bossId: "goliath_of_doubt" }, { cookie: leaderACookie }),
    );
    const raidBody = (await raidRes.json()) as { raid: { id: string } };
    const youthB = await joinAndLoginYouth(INVITE_B, "P2CrossChurchYouth");
    const crossSseRes = await raidEventsGet(
      makeReq(`/api/raids/${raidBody.raid.id}/events`, "GET", undefined, { cookie: youthB.cookie }),
      { params: Promise.resolve({ id: raidBody.raid.id }) },
    );
    expect(crossSseRes.status).toBe(404);

    // Logout bumps sessionVersion so prior session cookie is invalidated
    const outRes = await logoutPost(
      makeReq("/api/auth/logout", "POST", {}, { cookie: youthA.cookie }),
    );
    expect(outRes.status).toBe(200);
    const staleMeRes = await meGet(
      makeReq("/api/me", "GET", undefined, { cookie: youthA.cookie }),
    );
    expect(staleMeRes.status).toBe(401);

    // Telemetry sanitization strips snake_case / kebab-case secrets recursively
    const cleaned = sanitizeTelemetryProps({
      round: 2,
      projector_token: "secret-proj",
      "backup-code": "1234",
      nested: {
        weekly_token: "wk",
        coords: { lat: 13.7, lng: 100.5 },
        safeLabel: "ok",
      },
    });
    expect(cleaned).toEqual({
      round: 2,
      nested: {
        safeLabel: "ok",
      },
    });
  });
});
