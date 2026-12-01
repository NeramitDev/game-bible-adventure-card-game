import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { register as registerInstrumentation } from "@/instrumentation";
import {
  getRaidRuntimeCount,
  resetRaidRuntimeForTests,
} from "@/server/services/raid";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { resetAllIpLockouts } from "@/server/auth/pin";
import { bootstrapLeader } from "../../scripts/bootstrap-leader";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/me/route";
import { POST as sanctuaryCheckinPost } from "@/app/api/sanctuary/checkin/route";
import { GET as raidsGet, POST as raidsPost } from "@/app/api/raids/route";
import { POST as raidJoinPost } from "@/app/api/raids/[id]/join/route";
import { POST as raidRoundActionPost } from "@/app/api/raids/[id]/round-action/route";
import { GET as raidEventsGet } from "@/app/api/raids/[id]/events/route";
import { GET as elderTokenGet } from "@/app/api/elder/[token]/route";
import { POST as elderTokenNotePost } from "@/app/api/elder/[token]/note/route";
import { POST as elderTokenQuestionPost } from "@/app/api/elder/[token]/question/route";
import { POST as eldersScanPost } from "@/app/api/elders/scan/route";
import {
  DELETE as leaderSchedulesDelete,
  GET as leaderSchedulesGet,
  POST as leaderSchedulesPost,
} from "@/app/api/leader/schedules/route";
import { POST as leaderOverridePost } from "@/app/api/leader/override/route";
import {
  PATCH as leaderQuestionsApprovePatch,
  POST as leaderQuestionsImportPost,
} from "@/app/api/leader/questions/import/route";
import { POST as leaderBibleVerifyPost } from "@/app/api/leader/bible-verify/[userId]/route";
import {
  GET as leaderPrintCardsGet,
  POST as leaderPrintCardsPost,
} from "@/app/api/leader/elders/print-cards/route";
import { POST as leaderResetPinPost } from "@/app/api/leader/reset-pin/route";
import { GET as leaderTelemetryGet } from "@/app/api/leader/telemetry/route";
import { generateRotatingPin } from "@/domain/sanctuary/presence";

const TEST_INVITE = "TEST9B26";
const QR_SECRET = "test-9b-qr-secret-32bytes-minimum";

function makeReq(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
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
    h.set("content-type", typeof body === "string" ? "text/csv" : "application/json");
  }
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: h,
    body:
      body !== undefined
        ? typeof body === "string"
          ? body
          : JSON.stringify(body)
        : undefined,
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

describe("Community Backend: Boot-Rehydrating Raid Ticker, Elder QR & Leader APIs", () => {
  let churchId = "";
  let leaderCookie = "";
  let p1Cookie = "";
  let p1Id = "";
  let p2Cookie = "";
  let p3Cookie = "";

  beforeEach(async () => {
    resetRaidRuntimeForTests();
    resetAllIpLockouts();
    getBroadcaster().clearAll();

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, TEST_INVITE));
    const [church] = await db
      .insert(schema.churches)
      .values({
        name: "Test 9B Sanctuary",
        inviteCode: TEST_INVITE,
        qrSecret: QR_SECRET,
        timezone: "Asia/Bangkok",
      })
      .returning();
    if (!church) throw new Error("Failed to insert test church");
    churchId = church.id;

    // Seed 8 APPROVED QUIZ_CLASH questions for 8-round Raid
    await db.insert(schema.questions).values(
      Array.from({ length: 8 }, (_, idx) => ({
        churchId,
        type: "QUIZ_CLASH" as const,
        format: "MCQ_4" as const,
        promptI18n: { th: `คำถามเรด ${idx + 1}`, en: `Raid Q${idx + 1}` },
        optionsI18n: [
          { th: "ถูก", en: "Correct" },
          { th: "ผิด 1", en: "Wrong 1" },
          { th: "ผิด 2", en: "Wrong 2" },
          { th: "ผิด 3", en: "Wrong 3" },
        ],
        correctIndex: 0,
        bookId: "PSA",
        chapter: 23,
        verseStart: idx + 1,
        weekNumber: 1,
        approvalStatus: "APPROVED" as const,
      })),
    );

    await bootstrapLeader({
      inviteCode: TEST_INVITE,
      displayName: "Leader9B",
      passphrase: "LeaderPass9B#2026",
    });
    const leaderLoginRes = await loginPost(
      makeReq("/api/auth/login", "POST", {
        inviteCode: TEST_INVITE,
        displayName: "Leader9B",
        secret: "LeaderPass9B#2026",
      }),
    );
    leaderCookie = extractCookie(leaderLoginRes);

    const p1 = await joinYouth("RaidP1");
    const p2 = await joinYouth("RaidP2");
    const p3 = await joinYouth("RaidP3");
    p1Cookie = p1.cookie;
    p1Id = p1.userId;
    p2Cookie = p2.cookie;
    p3Cookie = p3.cookie;
  });

  afterEach(() => {
    resetRaidRuntimeForTests();
  });

  it("guards instrumentation register() by NEXT_RUNTIME === 'nodejs' and rehydrates active raids idempotently via globalThis", async () => {
    const [activeRaid] = await db
      .insert(schema.raids)
      .values({
        churchId,
        bossId: "goliath_of_doubt",
        maxHp: 300,
        currentHp: 240,
        currentRound: 2,
        roundDeadlineAt: new Date(Date.now() + 60_000),
        status: "ACTIVE",
        roomCode: "BOOT99",
        projectorTokenHash: "deadbeef".repeat(8),
      })
      .returning();
    expect(activeRaid).toBeDefined();

    const prevRuntime = process.env.NEXT_RUNTIME;
    try {
      process.env.NEXT_RUNTIME = "edge";
      await registerInstrumentation();
      expect(getRaidRuntimeCount()).toBe(0);

      process.env.NEXT_RUNTIME = "nodejs";
      await registerInstrumentation();
      const countAfterFirst = getRaidRuntimeCount();
      expect(countAfterFirst).toBeGreaterThanOrEqual(1);

      // Idempotent guard on repeated register() call
      await registerInstrumentation();
      expect(getRaidRuntimeCount()).toBe(countAfterFirst);
    } finally {
      if (prevRuntime === undefined) {
        delete process.env.NEXT_RUNTIME;
      } else {
        process.env.NEXT_RUNTIME = prevRuntime;
      }
    }
  });

  it("handles Sunday Raid latecomer +150 HP scaling, Unity Miracle, projectorToken SSE gating, and WORSHIP_LOCK pause", async () => {
    const openRes = await leaderOverridePost(
      makeReq("/api/leader/override", "POST", { overrideMode: "FORCE_OPEN" }, leaderCookie),
    );
    expect(openRes.status).toBe(200);

    const createRaidRes = await raidsPost(
      makeReq("/api/raids", "POST", { bossId: "goliath_of_doubt" }, leaderCookie),
    );
    expect(createRaidRes.status).toBe(201);
    const created = (await createRaidRes.json()) as {
      raid: { id: string; roomCode: string; maxHp: number; currentHp: number };
      projectorToken: string;
    };
    expect(created.projectorToken).toBeTruthy();

    const [dbRaid] = await db
      .select()
      .from(schema.raids)
      .where(eq(schema.raids.id, created.raid.id));
    expect(dbRaid?.projectorTokenHash).not.toBe(created.projectorToken);
    expect(dbRaid?.projectorTokenHash).toHaveLength(64);

    // P1 & P2 join -> 300 Max / Current HP
    const join1 = await raidJoinPost(
      makeReq(`/api/raids/${created.raid.id}/join`, "POST", {}, p1Cookie),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(join1.status).toBe(200);

    const join2 = await raidJoinPost(
      makeReq(`/api/raids/${created.raid.id}/join`, "POST", {}, p2Cookie),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(join2.status).toBe(200);
    const join2Body = (await join2.json()) as {
      raid: { maxHp: number; currentHp: number; currentRound: number; status: string };
    };
    expect(join2Body.raid.maxHp).toBe(300);
    expect(join2Body.raid.currentHp).toBe(300);
    expect(join2Body.raid.status).toBe("ACTIVE");

    // P1 & P2 submit correct Round 1 answers -> Unity Miracle & advance to Round 2
    const act1 = await raidRoundActionPost(
      makeReq(
        `/api/raids/${created.raid.id}/round-action`,
        "POST",
        { choiceIndex: 0, cardDamage: 8, teamHeal: 2 },
        p1Cookie,
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(act1.status).toBe(200);

    const act2 = await raidRoundActionPost(
      makeReq(
        `/api/raids/${created.raid.id}/round-action`,
        "POST",
        { choiceIndex: 0, cardDamage: 8, teamHeal: 2 },
        p2Cookie,
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(act2.status).toBe(200);
    const act2Body = (await act2.json()) as {
      roundResolution: {
        unityMiracleTriggered: boolean;
        correctRatio: number;
        totalDamageDealt: number;
      } | null;
      raid: { currentRound: number; currentHp: number; maxHp: number };
    };
    expect(act2Body.roundResolution?.unityMiracleTriggered).toBe(true);
    expect(act2Body.roundResolution?.correctRatio).toBe(1);
    expect(act2Body.raid.currentRound).toBe(2);
    expect(act2Body.raid.currentHp).toBeLessThan(300);

    const hpBeforeLatecomer = act2Body.raid.currentHp;

    // Latecomer P3 joins on Round 2 -> +150 maxHp and +150 currentHp
    const join3 = await raidJoinPost(
      makeReq(`/api/raids/${created.raid.id}/join`, "POST", {}, p3Cookie),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(join3.status).toBe(200);
    const join3Body = (await join3.json()) as {
      raid: { maxHp: number; currentHp: number };
    };
    expect(join3Body.raid.maxHp).toBe(450);
    expect(join3Body.raid.currentHp).toBe(hpBeforeLatecomer + 150);

    // projectorToken SSE gating
    const unauthEvents = await raidEventsGet(
      makeReq(`/api/raids/${created.raid.id}/events`, "GET"),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(unauthEvents.status).toBe(401);

    const badTokenEvents = await raidEventsGet(
      makeReq(`/api/raids/${created.raid.id}/events?projectorToken=wrong`, "GET"),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(badTokenEvents.status).toBe(403);

    const ac = new AbortController();
    const validTokenEvents = await raidEventsGet(
      makeReq(
        `/api/raids/${created.raid.id}/events?projectorToken=${encodeURIComponent(created.projectorToken)}`,
        "GET",
        undefined,
        undefined,
        ac.signal,
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(validTokenEvents.status).toBe(200);
    expect(validTokenEvents.headers.get("content-type")).toContain("text/event-stream");
    expect(validTokenEvents.headers.get("cache-control")).toBe("no-cache, no-transform");

    const reader = validTokenEvents.body!.getReader();
    const first = await reader.read();
    const sseText = new TextDecoder().decode(first.value);
    expect(sseText).toContain("event: snapshot");
    expect(sseText).not.toContain("correctIndex");
    expect(sseText).not.toContain("projectorTokenHash");

    ac.abort();
    await new Promise((r) => setTimeout(r, 20));
    expect(getBroadcaster().listenerCount(`raid:${created.raid.id}`)).toBe(0);

    // WORSHIP_LOCK pauses active raid and blocks round actions (423)
    const lockRes = await leaderOverridePost(
      makeReq(
        "/api/leader/override",
        "POST",
        { overrideMode: "FORCE_WORSHIP_LOCK" },
        leaderCookie,
      ),
    );
    expect(lockRes.status).toBe(200);

    const [pausedRaid] = await db
      .select()
      .from(schema.raids)
      .where(eq(schema.raids.id, created.raid.id));
    expect(pausedRaid?.status).toBe("PAUSED_WORSHIP");
    expect(pausedRaid?.roundDeadlineAt).toBeNull();

    const blockedAction = await raidRoundActionPost(
      makeReq(
        `/api/raids/${created.raid.id}/round-action`,
        "POST",
        { choiceIndex: 0, cardDamage: 5, teamHeal: 0 },
        p1Cookie,
      ),
      { params: Promise.resolve({ id: created.raid.id }) },
    );
    expect(blockedAction.status).toBe(423);

    const listRaids = await raidsGet(makeReq("/api/raids", "GET", undefined, p1Cookie));
    expect(listRaids.status).toBe(200);
  });

  it("handles SHA-256 hashed /elder/[token] magic link (no-referrer) and signed Printed Elder QR with SANCTUARY_OPEN + check-in + 3/wk cap", async () => {
    const eldersCreated: Array<{
      id: string;
      magicToken: string;
      weeklyToken: string;
      backupCode: string;
    }> = [];

    for (let i = 1; i <= 4; i++) {
      const res = await leaderPrintCardsPost(
        makeReq(
          "/api/leader/elders/print-cards",
          "POST",
          { displayName: `Elder ${i}` },
          leaderCookie,
        ),
      );
      expect(res.status).toBe(201);
      const body = (await res.json()) as {
        elder: { id: string };
        magicToken: string;
        card: { weeklyToken: string; backupCode: string; qrDataUrl: string };
      };
      expect(body.card.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);
      eldersCreated.push({
        id: body.elder.id,
        magicToken: body.magicToken,
        weeklyToken: body.card.weeklyToken,
        backupCode: body.card.backupCode,
      });

      const [dbElder] = await db
        .select()
        .from(schema.elders)
        .where(eq(schema.elders.id, body.elder.id));
      expect(dbElder?.magicTokenHash).not.toBe(body.magicToken);
      expect(dbElder?.magicTokenHash).toHaveLength(64);
    }

    const printListRes = await leaderPrintCardsGet(
      makeReq("/api/leader/elders/print-cards", "GET", undefined, leaderCookie),
    );
    expect(printListRes.status).toBe(200);
    const printList = (await printListRes.json()) as { cards: unknown[] };
    expect(printList.cards).toHaveLength(4);

    // Elder magic link GET / note / question with Referrer-Policy: no-referrer
    const elder1 = eldersCreated[0]!;
    const magicGet = await elderTokenGet(
      makeReq(`/api/elder/${elder1.magicToken}`, "GET"),
      { params: Promise.resolve({ token: elder1.magicToken }) },
    );
    expect(magicGet.status).toBe(200);
    expect(magicGet.headers.get("referrer-policy")).toBe("no-referrer");

    const noteRes = await elderTokenNotePost(
      makeReq(`/api/elder/${elder1.magicToken}/note`, "POST", {
        th: "ขอพระเจ้าอวยพรลูกหลานทุกคน",
        en: "God bless every youth this week!",
      }),
      { params: Promise.resolve({ token: elder1.magicToken }) },
    );
    expect(noteRes.status).toBe(200);
    expect(noteRes.headers.get("referrer-policy")).toBe("no-referrer");

    const forbiddenQuestion = await elderTokenQuestionPost(
      makeReq(`/api/elder/${elder1.magicToken}/question`, "POST", {
        format: "TRUE_FALSE",
        promptI18n: { th: "Q", en: "Q" },
        optionsI18n: [
          { th: "จริง", en: "True" },
          { th: "เท็จ", en: "False" },
        ],
        correctIndex: 0,
        bookId: "PSA",
        chapter: 23,
        verseStart: 1,
        verseText: "The Lord is my shepherd",
      }),
      { params: Promise.resolve({ token: elder1.magicToken }) },
    );
    expect(forbiddenQuestion.status).toBe(400);

    const elderQuestion = await elderTokenQuestionPost(
      makeReq(`/api/elder/${elder1.magicToken}/question`, "POST", {
        format: "TRUE_FALSE",
        promptI18n: { th: "ผู้เขียนสดุดี 23 กล่าวถึงพระเจ้าเป็นผู้เลี้ยงแกะ", en: "Psalm 23 portrays God as our Shepherd" },
        optionsI18n: [
          { th: "จริง", en: "True" },
          { th: "เท็จ", en: "False" },
        ],
        correctIndex: 0,
        bookId: "PSA",
        chapter: 23,
        verseStart: 1,
      }),
      { params: Promise.resolve({ token: elder1.magicToken }) },
    );
    expect(elderQuestion.status).toBe(201);
    const elderQBody = (await elderQuestion.json()) as {
      question: { approvalStatus: string; submittedByElderId: string };
    };
    expect(elderQBody.question.approvalStatus).toBe("PENDING");
    expect(elderQBody.question.submittedByElderId).toBe(elder1.id);

    // Elder scan requires SANCTUARY_OPEN + daily check-in + 3/wk cap
    const atHomeScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder1.id, weeklyToken: elder1.weeklyToken },
        p1Cookie,
      ),
    );
    expect(atHomeScan.status).toBe(409);

    await leaderOverridePost(
      makeReq("/api/leader/override", "POST", { overrideMode: "FORCE_OPEN" }, leaderCookie),
    );

    const noCheckinScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder1.id, weeklyToken: elder1.weeklyToken },
        p1Cookie,
      ),
    );
    expect(noCheckinScan.status).toBe(403);

    const pin = generateRotatingPin(QR_SECRET, new Date());
    const checkinRes = await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin }, p1Cookie),
    );
    expect(checkinRes.status).toBe(201);

    const badTokenScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder1.id, weeklyToken: "invalid-token" },
        p1Cookie,
      ),
    );
    expect(badTokenScan.status).toBe(401);

    const scan1 = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder1.id, weeklyToken: elder1.weeklyToken },
        p1Cookie,
      ),
    );
    expect(scan1.status).toBe(201);
    const scan1Body = (await scan1.json()) as {
      blessing: { elderDisplayName: string; noteI18n: { en: string } | null };
      weeklyScansRemaining: number;
    };
    expect(scan1Body.blessing.elderDisplayName).toBe("Elder 1");
    expect(scan1Body.blessing.noteI18n?.en).toBe("God bless every youth this week!");
    expect(scan1Body.weeklyScansRemaining).toBe(2);

    const dupScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder1.id, weeklyToken: elder1.weeklyToken },
        p1Cookie,
      ),
    );
    expect(dupScan.status).toBe(409);

    const elder2 = eldersCreated[1]!;
    const elder3 = eldersCreated[2]!;
    const elder4 = eldersCreated[3]!;

    expect(
      (
        await eldersScanPost(
          makeReq(
            "/api/elders/scan",
            "POST",
            { elderId: elder2.id, backupCode: elder2.backupCode },
            p1Cookie,
          ),
        )
      ).status,
    ).toBe(201);

    expect(
      (
        await eldersScanPost(
          makeReq(
            "/api/elders/scan",
            "POST",
            { elderId: elder3.id, backupCode: elder3.backupCode },
            p1Cookie,
          ),
        )
      ).status,
    ).toBe(201);

    // 4th distinct elder in same week blocked by 3/wk cap (409)
    const fourthScan = await eldersScanPost(
      makeReq(
        "/api/elders/scan",
        "POST",
        { elderId: elder4.id, weeklyToken: elder4.weeklyToken },
        p1Cookie,
      ),
    );
    expect(fourthScan.status).toBe(409);
  });

  it("enforces Leader role, rejects verse-text CSV/JSON imports, approves PENDING->APPROVED, and manages schedules, Bible verify, PIN reset & telemetry", async () => {
    const youthDenied = await leaderTelemetryGet(
      makeReq("/api/leader/telemetry", "GET", undefined, p1Cookie),
    );
    expect(youthDenied.status).toBe(403);

    // Reject JSON containing verseText
    const badJsonImport = await leaderQuestionsImportPost(
      makeReq(
        "/api/leader/questions/import",
        "POST",
        {
          questions: [
            {
              type: "QUIZ_CLASH",
              format: "TRUE_FALSE",
              promptI18n: { th: "Q", en: "Q" },
              optionsI18n: [
                { th: "จริง", en: "True" },
                { th: "เท็จ", en: "False" },
              ],
              correctIndex: 0,
              bookId: "GEN",
              chapter: 1,
              verseStart: 1,
              verseText: "Copyrighted full verse",
            },
          ],
        },
        leaderCookie,
      ),
    );
    expect(badJsonImport.status).toBe(400);

    // Reject CSV containing forbidden verse_text column
    const badCsv = [
      "type,format,prompt_th,prompt_en,opt0_th,opt0_en,opt1_th,opt1_en,correctIndex,bookId,chapter,verseStart,verse_text",
      "QUIZ_CLASH,TRUE_FALSE,ถาม,Ask,จริง,True,เท็จ,False,0,GEN,1,1,Full verse forbidden",
    ].join("\n");
    const badCsvImport = await leaderQuestionsImportPost(
      makeReq("/api/leader/questions/import", "POST", badCsv, leaderCookie),
    );
    expect(badCsvImport.status).toBe(400);

    // Valid CSV import -> PENDING -> PATCH APPROVED
    const validCsv = [
      "type,format,prompt_th,prompt_en,opt0_th,opt0_en,opt1_th,opt1_en,correctIndex,bookId,chapter,verseStart",
      "QUIZ_CLASH,TRUE_FALSE,เปโตรเดินบนน้ำเมื่อมองที่พระเยซู,Peter walked on water while looking at Jesus,จริง,True,เท็จ,False,0,MAT,14,29",
    ].join("\n");
    const csvOk = await leaderQuestionsImportPost(
      makeReq("/api/leader/questions/import", "POST", validCsv, leaderCookie),
    );
    expect(csvOk.status).toBe(201);
    const csvBody = (await csvOk.json()) as {
      importedCount: number;
      questionIds: string[];
    };
    expect(csvBody.importedCount).toBe(1);
    const importedId = csvBody.questionIds[0]!;

    const [pendingRow] = await db
      .select()
      .from(schema.questions)
      .where(eq(schema.questions.id, importedId));
    expect(pendingRow?.approvalStatus).toBe("PENDING");

    const approveRes = await leaderQuestionsApprovePatch(
      makeReq(
        "/api/leader/questions/import",
        "PATCH",
        { questionIds: [importedId], approvalStatus: "APPROVED" },
        leaderCookie,
      ),
    );
    expect(approveRes.status).toBe(200);

    const [approvedRow] = await db
      .select()
      .from(schema.questions)
      .where(eq(schema.questions.id, importedId));
    expect(approvedRow?.approvalStatus).toBe("APPROVED");

    // Schedule CRUD
    const schedCreate = await leaderSchedulesPost(
      makeReq(
        "/api/leader/schedules",
        "POST",
        {
          dayOfWeek: 0,
          startTime: "08:30",
          endTime: "09:45",
          windowMode: "SANCTUARY_OPEN",
          labelI18n: { th: "ก่อนนมัสการ", en: "Pre-Service" },
        },
        leaderCookie,
      ),
    );
    expect(schedCreate.status).toBe(201);
    const schedCreated = (await schedCreate.json()) as { schedule: { id: string } };

    const schedList = await leaderSchedulesGet(
      makeReq("/api/leader/schedules", "GET", undefined, leaderCookie),
    );
    expect(schedList.status).toBe(200);

    const schedDel = await leaderSchedulesDelete(
      makeReq("/api/leader/schedules", "DELETE", { scheduleId: schedCreated.schedule.id }, leaderCookie),
    );
    expect(schedDel.status).toBe(200);

    // Physical Bible verify (sets 7-day swordCarrierUntil & checkin physicalBibleVerified)
    await leaderOverridePost(
      makeReq("/api/leader/override", "POST", { overrideMode: "FORCE_OPEN" }, leaderCookie),
    );
    const pin = generateRotatingPin(QR_SECRET, new Date());
    await sanctuaryCheckinPost(
      makeReq("/api/sanctuary/checkin", "POST", { pin }, p1Cookie),
    );

    const verifyBibleRes = await leaderBibleVerifyPost(
      makeReq(`/api/leader/bible-verify/${p1Id}`, "POST", {}, leaderCookie),
      { params: Promise.resolve({ userId: p1Id }) },
    );
    expect(verifyBibleRes.status).toBe(200);

    const [p1AfterBible] = await db.select().from(schema.users).where(eq(schema.users.id, p1Id));
    expect(p1AfterBible?.swordCarrierUntil).not.toBeNull();
    expect(p1AfterBible!.swordCarrierUntil!.getTime()).toBeGreaterThan(
      Date.now() + 6 * 24 * 60 * 60 * 1000,
    );

    // Leader PIN reset invalidates old cookie immediately
    const resetRes = await leaderResetPinPost(
      makeReq(
        "/api/leader/reset-pin",
        "POST",
        { targetUserId: p1Id, newPin: "654321" },
        leaderCookie,
      ),
    );
    expect(resetRes.status).toBe(200);

    const oldCookieMe = await meGet(makeReq("/api/me", "GET", undefined, p1Cookie));
    expect(oldCookieMe.status).toBe(401);

    // Telemetry summary
    const telemetryRes = await leaderTelemetryGet(
      makeReq("/api/leader/telemetry", "GET", undefined, leaderCookie),
    );
    expect(telemetryRes.status).toBe(200);
    const telemetryBody = (await telemetryRes.json()) as {
      activeYouthCount: number;
      todayCheckins: number;
      pendingQuestionsCount: number;
      approvedQuestionsCount: number;
    };
    expect(telemetryBody.activeYouthCount).toBeGreaterThanOrEqual(3);
    expect(telemetryBody.todayCheckins).toBeGreaterThanOrEqual(1);
    expect(telemetryBody.approvedQuestionsCount).toBeGreaterThanOrEqual(9);
  });
});
