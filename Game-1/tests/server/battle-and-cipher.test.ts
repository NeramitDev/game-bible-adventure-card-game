import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { POST as joinPost } from "@/app/api/auth/join/route";
import { GET as battlesGet, POST as battlesPost } from "@/app/api/battles/route";
import { GET as battleGet } from "@/app/api/battles/[id]/route";
import { POST as battleAnswerPost } from "@/app/api/battles/[id]/answer/route";
import { POST as battleActionPost } from "@/app/api/battles/[id]/action/route";
import { POST as battleAbandonPost } from "@/app/api/battles/[id]/abandon/route";
import { GET as battleEventsGet } from "@/app/api/battles/[id]/events/route";
import { GET as cipherGet, POST as cipherPost } from "@/app/api/cipher/today/route";
import { GET as deckGet, PUT as deckPut } from "@/app/api/me/deck/route";
import { POST as awakenPost } from "@/app/api/me/cards/[id]/awaken/route";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { resetAllIpLockouts } from "@/server/auth/pin";
import { AWAKEN_SHARD_COST } from "@/server/services/cipher";
import { dayKeyBkk, weekKeyBkk } from "@/domain/shared/time";

const TEST_INVITE = "TESTBTL26";

function makeReq(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH",
  body?: unknown,
  cookie?: string,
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
  });
}

function extractCookie(res: Response): string {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith("ba_session="));
  if (!raw) throw new Error("Missing ba_session cookie");
  return raw.split(";")[0] ?? "";
}

async function joinYouth(displayName: string, locale: "th" | "en" = "th") {
  const res = await joinPost(
    makeReq("/api/auth/join", "POST", {
      inviteCode: TEST_INVITE,
      displayName,
      ageGroup: "UNDER_20",
      parentalConsentAccepted: true,
      pin: "123456",
      preferredLocale: locale,
    }),
  );
  if (res.status !== 201) {
    throw new Error(`Join failed for ${displayName}: ${res.status}`);
  }
  const body = (await res.json()) as { user: { id: string; lampOil: number } };
  return { cookie: extractCookie(res), userId: body.user.id };
}

describe("Gameplay Backend: Optimistic Battle, Lazy Clock, WORSHIP_LOCK, Cipher & Deck", () => {
  let churchId = "";
  let p1Cookie = "";
  let p1Id = "";
  let p2Cookie = "";
  const pendingIds = new Set<string>();

  beforeEach(async () => {
    resetAllIpLockouts();
    getBroadcaster().clearAll();
    pendingIds.clear();

    await db.delete(schema.churches).where(eq(schema.churches.inviteCode, TEST_INVITE));
    const [church] = await db
      .insert(schema.churches)
      .values({
        name: "Test Battle Sanctuary",
        inviteCode: TEST_INVITE,
        qrSecret: "test-battle-qr-secret-32bytes-len",
        timezone: "Asia/Bangkok",
      })
      .returning();
    if (!church) throw new Error("Failed to create test church");
    churchId = church.id;

    const now = new Date();
    const [focus] = await db
      .insert(schema.weeklyFocus)
      .values({
        churchId,
        weekKey: weekKeyBkk(now),
        weekNumber: 1,
        titleI18n: { th: "สัปดาห์ทดสอบ", en: "Test Focus Week" },
        scriptureRef: { bookId: "PSA", chapter: 139, verseStart: 14 },
        isActive: true,
      })
      .returning();
    if (!focus) throw new Error("Failed to create weekly focus");

    const insertedQuestions = await db
      .insert(schema.questions)
      .values([
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "MCQ_4",
          promptI18n: { th: "Q1 Approved TH", en: "Q1 Approved EN" },
          optionsI18n: [
            { th: "A1", en: "A1" },
            { th: "B1", en: "B1" },
            { th: "C1", en: "C1" },
            { th: "D1", en: "D1" },
          ],
          correctIndex: 0,
          bookId: "PSA",
          chapter: 139,
          verseStart: 14,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "APPROVED",
        },
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "MCQ_4",
          promptI18n: { th: "Q2 Approved TH", en: "Q2 Approved EN" },
          optionsI18n: [
            { th: "A2", en: "A2" },
            { th: "B2", en: "B2" },
            { th: "C2", en: "C2" },
            { th: "D2", en: "D2" },
          ],
          correctIndex: 1,
          bookId: "1SA",
          chapter: 17,
          verseStart: 45,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "APPROVED",
        },
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "TRUE_FALSE",
          promptI18n: { th: "Q3 Approved TF TH", en: "Q3 Approved TF EN" },
          optionsI18n: [
            { th: "จริง", en: "True" },
            { th: "เท็จ", en: "False" },
          ],
          correctIndex: 0,
          bookId: "EPH",
          chapter: 2,
          verseStart: 10,
          weekNumber: 1,
          weeklyFocusId: null,
          approvalStatus: "APPROVED",
        },
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "MCQ_4",
          promptI18n: { th: "Q4 Approved Evergreen TH", en: "Q4 Approved Evergreen EN" },
          optionsI18n: [
            { th: "A4", en: "A4" },
            { th: "B4", en: "B4" },
            { th: "C4", en: "C4" },
            { th: "D4", en: "D4" },
          ],
          correctIndex: 2,
          bookId: "JHN",
          chapter: 3,
          verseStart: 16,
          weekNumber: null,
          weeklyFocusId: null,
          approvalStatus: "APPROVED",
        },
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "MCQ_4",
          promptI18n: { th: "PENDING DO NOT SERVE 1", en: "PENDING DO NOT SERVE 1" },
          optionsI18n: [
            { th: "X1", en: "X1" },
            { th: "X2", en: "X2" },
            { th: "X3", en: "X3" },
            { th: "X4", en: "X4" },
          ],
          correctIndex: 0,
          bookId: "GEN",
          chapter: 1,
          verseStart: 1,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "PENDING",
        },
        {
          churchId,
          type: "QUIZ_CLASH",
          format: "MCQ_4",
          promptI18n: { th: "PENDING DO NOT SERVE 2", en: "PENDING DO NOT SERVE 2" },
          optionsI18n: [
            { th: "Y1", en: "Y1" },
            { th: "Y2", en: "Y2" },
            { th: "Y3", en: "Y3" },
            { th: "Y4", en: "Y4" },
          ],
          correctIndex: 1,
          bookId: "EXO",
          chapter: 14,
          verseStart: 21,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "PENDING",
        },
        {
          churchId,
          type: "DAILY_CIPHER",
          format: "MCQ_4",
          promptI18n: { th: "Cipher Approved 1 TH", en: "Cipher Approved 1 EN" },
          optionsI18n: [
            { th: "ความจริง", en: "Truth" },
            { th: "ความกลัว", en: "Fear" },
            { th: "ความโกรธ", en: "Anger" },
            { th: "ความมืด", en: "Darkness" },
          ],
          correctIndex: 0,
          bookId: "1SA",
          chapter: 17,
          verseStart: 45,
          verseEnd: 47,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "APPROVED",
        },
        {
          churchId,
          type: "DAILY_CIPHER",
          format: "TRUE_FALSE",
          promptI18n: { th: "Cipher Pending DO NOT SERVE", en: "Cipher Pending DO NOT SERVE" },
          optionsI18n: [
            { th: "จริง", en: "True" },
            { th: "เท็จ", en: "False" },
          ],
          correctIndex: 0,
          bookId: "MAT",
          chapter: 1,
          verseStart: 1,
          weekNumber: 1,
          weeklyFocusId: focus.id,
          approvalStatus: "PENDING",
        },
      ])
      .returning();

    for (const q of insertedQuestions) {
      if (q.approvalStatus === "PENDING") {
        pendingIds.add(q.id);
      }
    }

    const p1 = await joinYouth("YouthP1", "th");
    const p2 = await joinYouth("YouthP2", "en");
    p1Cookie = p1.cookie;
    p1Id = p1.userId;
    p2Cookie = p2.cookie;
  });

  it("handles concurrent P1/P2 POSTs via battle_matches.version optimistic lock retries without losing updates", async () => {
    const createRes = await battlesPost(
      makeReq(
        "/api/battles",
        "POST",
        { mode: "PVP_SHARED_BOSS", bossId: "goliath_of_doubt" },
        p1Cookie,
      ),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      matchId: string;
      roomCode: string;
      version: number;
      actorSide: string;
      state: { phase: string };
    };
    expect(created.roomCode).toBeTruthy();
    expect(created.actorSide).toBe("P1");
    expect(created.state.phase).toBe("QUIZ_CLASH");

    const joinRes = await battlesPost(
      makeReq(
        "/api/battles",
        "POST",
        { mode: "PVP_SHARED_BOSS", roomCode: created.roomCode },
        p2Cookie,
      ),
    );
    expect(joinRes.status).toBe(200);
    const joined = (await joinRes.json()) as {
      matchId: string;
      actorSide: string;
      state: { players: { P2: unknown } };
    };
    expect(joined.matchId).toBe(created.matchId);
    expect(joined.actorSide).toBe("P2");
    expect(joined.state.players.P2).not.toBeNull();

    // Concurrent answer submissions from P1 and P2 on same match version
    const [ans1, ans2] = await Promise.all([
      battleAnswerPost(
        makeReq(`/api/battles/${created.matchId}/answer`, "POST", { choiceIndex: 0 }, p1Cookie),
        { params: Promise.resolve({ id: created.matchId }) },
      ),
      battleAnswerPost(
        makeReq(`/api/battles/${created.matchId}/answer`, "POST", { choiceIndex: 0 }, p2Cookie),
        { params: Promise.resolve({ id: created.matchId }) },
      ),
    ]);
    expect(ans1.status).toBe(200);
    expect(ans2.status).toBe(200);

    const [matchAfterQuiz] = await db
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, created.matchId));
    expect(matchAfterQuiz).toBeDefined();
    const stateAfterQuiz = matchAfterQuiz!.stateJson as {
      phase: string;
      relicAwardedTo: string | null;
      players: {
        P1: { lastQuizResult: unknown };
        P2: { lastQuizResult: unknown } | null;
      };
    };
    expect(stateAfterQuiz.players.P1.lastQuizResult).not.toBeNull();
    expect(stateAfterQuiz.players.P2?.lastQuizResult).not.toBeNull();
    expect(stateAfterQuiz.phase).toBe("CARD_PHASE");
    expect(stateAfterQuiz.relicAwardedTo).not.toBeNull();

    // Concurrent READY_PHASE from both players advances to Turn 2
    const [r1, r2] = await Promise.all([
      battleActionPost(
        makeReq(`/api/battles/${created.matchId}/action`, "POST", { type: "READY_PHASE" }, p1Cookie),
        { params: Promise.resolve({ id: created.matchId }) },
      ),
      battleActionPost(
        makeReq(`/api/battles/${created.matchId}/action`, "POST", { type: "READY_PHASE" }, p2Cookie),
        { params: Promise.resolve({ id: created.matchId }) },
      ),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const [matchAfterReady] = await db
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, created.matchId));
    expect(matchAfterReady?.turn).toBe(2);
    expect((matchAfterReady?.stateJson as { phase: string }).phase).toBe("CARD_PHASE");

    const listRes = await battlesGet(makeReq("/api/battles", "GET", undefined, p1Cookie));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { matches: Array<{ id: string }> };
    expect(listBody.matches.some((m) => m.id === created.matchId)).toBe(true);
  });

  it("evaluates lazy TICK on expired deadlines and strips correctIndex from client payloads", async () => {
    const createRes = await battlesPost(
      makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, p1Cookie),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      matchId: string;
      version: number;
      currentQuestion: Record<string, unknown> | null;
      state: Record<string, unknown>;
    };
    expect(created.currentQuestion).not.toBeNull();
    expect(created.currentQuestion?.correctIndex).toBeUndefined();
    expect(created.state.quizQuestions).toBeUndefined();

    // Backdate deadline in DB to simulate expired 15s quiz timer
    const [row] = await db
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, created.matchId));
    const backdated = {
      ...(row!.stateJson as Record<string, unknown>),
      phaseDeadlineAtMs: Date.now() - 2_000,
    };
    await db
      .update(schema.battleMatches)
      .set({ stateJson: backdated })
      .where(eq(schema.battleMatches.id, created.matchId));

    const getRes = await battleGet(
      makeReq(`/api/battles/${created.matchId}`, "GET", undefined, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(getRes.status).toBe(200);
    const afterTick = (await getRes.json()) as {
      version: number;
      state: { phase: string; players: { P1: { lastQuizResult: { isTimeout: boolean } } } };
    };
    expect(afterTick.state.phase).toBe("CARD_PHASE");
    expect(afterTick.state.players.P1.lastQuizResult.isTimeout).toBe(true);
    expect(afterTick.version).toBeGreaterThan(created.version);
  });

  it("hard-pauses active matches on WORSHIP_LOCK (423), freezes timer, resumes post-service, and clamps Oil refund on abandon (0 for Sparring)", async () => {
    const createRes = await battlesPost(
      makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, p1Cookie),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { matchId: string };

    const [uAfterStart] = await db.select().from(schema.users).where(eq(schema.users.id, p1Id));
    expect(uAfterStart?.lampOil).toBe(2);

    // Trigger WORSHIP_LOCK override
    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_WORSHIP_LOCK", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const lockedAns = await battleAnswerPost(
      makeReq(`/api/battles/${created.matchId}/answer`, "POST", { choiceIndex: 0 }, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(lockedAns.status).toBe(423);

    const pausedGet = await battleGet(
      makeReq(`/api/battles/${created.matchId}`, "GET", undefined, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(pausedGet.status).toBe(200);
    const pausedBody = (await pausedGet.json()) as {
      status: string;
      state: { phase: string; pausedRemainingMs: number | null; phaseDeadlineAtMs: number | null };
    };
    expect(pausedBody.status).toBe("PAUSED_WORSHIP");
    expect(pausedBody.state.phase).toBe("PAUSED_WORSHIP");
    expect(pausedBody.state.pausedRemainingMs).toBeGreaterThan(0);
    expect(pausedBody.state.phaseDeadlineAtMs).toBeNull();

    // Post-service: return overrideMode to AUTO and confirm match resumes
    await db
      .update(schema.churches)
      .set({ overrideMode: "AUTO", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const resumedGet = await battleGet(
      makeReq(`/api/battles/${created.matchId}`, "GET", undefined, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(resumedGet.status).toBe(200);
    const resumedBody = (await resumedGet.json()) as {
      status: string;
      state: { phase: string; phaseDeadlineAtMs: number | null };
    };
    expect(resumedBody.status).toBe("ACTIVE");
    expect(resumedBody.state.phase).toBe("QUIZ_CLASH");
    expect(resumedBody.state.phaseDeadlineAtMs).toBeGreaterThan(Date.now());

    // Lock again and abandon paid match -> refund 1 Oil (2 -> 3)
    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_WORSHIP_LOCK", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const abandonPaid = await battleAbandonPost(
      makeReq(`/api/battles/${created.matchId}/abandon`, "POST", {}, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(abandonPaid.status).toBe(200);
    const abandonPaidBody = (await abandonPaid.json()) as {
      status: string;
      refundedOil: number;
    };
    expect(abandonPaidBody.status).toBe("ABANDONED");
    expect(abandonPaidBody.refundedOil).toBe(1);

    const [uAfterRefund] = await db.select().from(schema.users).where(eq(schema.users.id, p1Id));
    expect(uAfterRefund?.lampOil).toBe(3);

    const abandonTelemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.userId, p1Id),
          eq(schema.telemetryEvents.eventName, "battle_abandoned_worship_lock"),
        ),
      );
    expect(abandonTelemetry.length).toBeGreaterThanOrEqual(1);

    // Friendly SPARRING at 0 Oil -> starts cleanly with 0 cost, abandoning on WORSHIP_LOCK yields 0 refund
    await db
      .update(schema.churches)
      .set({ overrideMode: "AUTO", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));
    await db.update(schema.users).set({ lampOil: 0 }).where(eq(schema.users.id, p1Id));

    const sparringRes = await battlesPost(
      makeReq("/api/battles", "POST", { mode: "SPARRING", bossId: "goliath_of_doubt" }, p1Cookie),
    );
    expect(sparringRes.status).toBe(201);
    const sparringBody = (await sparringRes.json()) as { matchId: string };

    await db
      .update(schema.churches)
      .set({ overrideMode: "FORCE_WORSHIP_LOCK", overrideExpiresAt: null })
      .where(eq(schema.churches.id, churchId));

    const abandonSpar = await battleAbandonPost(
      makeReq(`/api/battles/${sparringBody.matchId}/abandon`, "POST", {}, p1Cookie),
      { params: Promise.resolve({ id: sparringBody.matchId }) },
    );
    expect(abandonSpar.status).toBe(200);
    const abandonSparBody = (await abandonSpar.json()) as { refundedOil: number };
    expect(abandonSparBody.refundedOil).toBe(0);

    const [uAfterSpar] = await db.select().from(schema.users).where(eq(schema.users.id, p1Id));
    expect(uAfterSpar?.lampOil).toBe(0);
  });

  it("selects only APPROVED questions, logs user_seen_questions, and records battle/quiz telemetry", async () => {
    const createRes = await battlesPost(
      makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, p1Cookie),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { matchId: string };

    const [matchRow] = await db
      .select()
      .from(schema.battleMatches)
      .where(eq(schema.battleMatches.id, created.matchId));
    const selectedQs = (matchRow!.stateJson as { quizQuestions: Array<{ id: string; approvalStatus: string }> })
      .quizQuestions;

    expect(selectedQs).toHaveLength(3);
    for (const q of selectedQs) {
      expect(q.approvalStatus).toBe("APPROVED");
      expect(pendingIds.has(q.id)).toBe(false);
    }

    const seenRows = await db
      .select()
      .from(schema.userSeenQuestions)
      .where(eq(schema.userSeenQuestions.userId, p1Id));
    expect(seenRows).toHaveLength(3);

    await battleAnswerPost(
      makeReq(`/api/battles/${created.matchId}/answer`, "POST", { choiceIndex: 0 }, p1Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );

    const events = await db
      .select()
      .from(schema.telemetryEvents)
      .where(eq(schema.telemetryEvents.userId, p1Id));
    const eventNames = new Set(events.map((e) => e.eventName));
    expect(eventNames.has("battle_started")).toBe(true);
    expect(eventNames.has("quiz_answered")).toBe(true);
  });

  it("streams battle SSE snapshot for participants and rejects non-participants (403)", async () => {
    const createRes = await battlesPost(
      makeReq("/api/battles", "POST", { mode: "PVE", bossId: "goliath_of_doubt" }, p1Cookie),
    );
    const created = (await createRes.json()) as { matchId: string };

    const nonParticipantRes = await battleEventsGet(
      makeReq(`/api/battles/${created.matchId}/events`, "GET", undefined, p2Cookie),
      { params: Promise.resolve({ id: created.matchId }) },
    );
    expect(nonParticipantRes.status).toBe(403);

    const ac = new AbortController();
    const sseReq = new Request(`http://localhost:3000/api/battles/${created.matchId}/events`, {
      method: "GET",
      headers: { host: "localhost:3000", cookie: p1Cookie },
      signal: ac.signal,
    });
    const sseRes = await battleEventsGet(sseReq, {
      params: Promise.resolve({ id: created.matchId }),
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(sseRes.headers.get("cache-control")).toBe("no-cache, no-transform");

    const reader = sseRes.body!.getReader();
    const first = await reader.read();
    const text = new TextDecoder().decode(first.value);
    expect(text).toContain("event: snapshot");
    expect(text).not.toContain("correctIndex");

    ac.abort();
    await new Promise((r) => setTimeout(r, 20));
    expect(getBroadcaster().listenerCount(`battle:${created.matchId}`)).toBe(0);
  });

  it("serves Daily Paper Bible Cipher formatted in user Bible Pack, awards shards once/day, and enforces 409 repeat block", async () => {
    const getRes = await cipherGet(makeReq("/api/cipher/today", "GET", undefined, p1Cookie));
    expect(getRes.status).toBe(200);
    const cipherPayload = (await getRes.json()) as {
      alreadyCompleted: boolean;
      cipher: {
        id: string;
        scriptureRefFormatted: string;
        correctIndex?: number;
      };
    };
    expect(cipherPayload.alreadyCompleted).toBe(false);
    expect(cipherPayload.cipher.correctIndex).toBeUndefined();
    expect(pendingIds.has(cipherPayload.cipher.id)).toBe(false);
    expect(cipherPayload.cipher.scriptureRefFormatted).toBe("1 ซามูเอล 17:45-47");

    const submitRes = await cipherPost(
      makeReq("/api/cipher/today", "POST", { choiceIndex: 0 }, p1Cookie),
    );
    expect(submitRes.status).toBe(200);
    const submitBody = (await submitRes.json()) as {
      isCorrect: boolean;
      shardsAwarded: number;
      nextAwakeningShards: number;
    };
    expect(submitBody.isCorrect).toBe(true);
    expect(submitBody.shardsAwarded).toBeGreaterThan(0);
    expect(submitBody.nextAwakeningShards).toBe(submitBody.shardsAwarded);

    const dupRes = await cipherPost(
      makeReq("/api/cipher/today", "POST", { choiceIndex: 0 }, p1Cookie),
    );
    expect(dupRes.status).toBe(409);

    const seen = await db
      .select()
      .from(schema.userSeenQuestions)
      .where(
        and(
          eq(schema.userSeenQuestions.userId, p1Id),
          eq(schema.userSeenQuestions.questionId, cipherPayload.cipher.id),
        ),
      );
    expect(seen).toHaveLength(1);

    const telemetry = await db
      .select()
      .from(schema.telemetryEvents)
      .where(
        and(
          eq(schema.telemetryEvents.userId, p1Id),
          eq(schema.telemetryEvents.eventName, "cipher_completed"),
        ),
      );
    expect(telemetry).toHaveLength(1);
    expect(telemetry[0]?.propsJson).toMatchObject({ dayKey: dayKeyBkk(new Date()) });
  });

  it("validates 8-card deck edits and makes card awakening atomic under concurrent requests", async () => {
    const getDeckRes = await deckGet(makeReq("/api/me/deck", "GET", undefined, p1Cookie));
    expect(getDeckRes.status).toBe(200);
    const deckBody = (await getDeckRes.json()) as {
      deckCardIds: string[];
      ownedCards: Array<{ cardId: string; isAwakened: boolean }>;
    };
    expect(deckBody.deckCardIds).toHaveLength(8);

    const shortPut = await deckPut(
      makeReq("/api/me/deck", "PUT", { deckCardIds: ["david", "esther"] }, p1Cookie),
    );
    expect(shortPut.status).toBe(400);

    const dupPut = await deckPut(
      makeReq(
        "/api/me/deck",
        "PUT",
        { deckCardIds: ["david", ...deckBody.deckCardIds.slice(0, 7)] },
        p1Cookie,
      ),
    );
    expect(dupPut.status).toBe(400);

    const unownedPut = await deckPut(
      makeReq(
        "/api/me/deck",
        "PUT",
        { deckCardIds: ["paul", ...deckBody.deckCardIds.slice(0, 7)] },
        p1Cookie,
      ),
    );
    expect(unownedPut.status).toBe(400);

    const reversedDeck = [...deckBody.deckCardIds].reverse();
    const validPut = await deckPut(
      makeReq("/api/me/deck", "PUT", { deckCardIds: reversedDeck }, p1Cookie),
    );
    expect(validPut.status).toBe(200);
    const validPutBody = (await validPut.json()) as { deckCardIds: string[] };
    expect(validPutBody.deckCardIds).toEqual(reversedDeck);

    // Grant AWAKEN_SHARD_COST + 2 shards and fire two concurrent awaken requests for "david"
    const initialShards = AWAKEN_SHARD_COST + 2;
    await db
      .update(schema.users)
      .set({ awakeningShards: initialShards })
      .where(eq(schema.users.id, p1Id));

    const [aw1, aw2] = await Promise.all([
      awakenPost(makeReq("/api/me/cards/david/awaken", "POST", {}, p1Cookie), {
        params: Promise.resolve({ id: "david" }),
      }),
      awakenPost(makeReq("/api/me/cards/david/awaken", "POST", {}, p1Cookie), {
        params: Promise.resolve({ id: "david" }),
      }),
    ]);

    const statuses = [aw1.status, aw2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const [userAfter] = await db.select().from(schema.users).where(eq(schema.users.id, p1Id));
    expect(userAfter?.awakeningShards).toBe(2);

    const [cardAfter] = await db
      .select()
      .from(schema.userCards)
      .where(and(eq(schema.userCards.userId, p1Id), eq(schema.userCards.cardId, "david")));
    expect(cardAfter?.isAwakened).toBe(true);
  });
});
