import "dotenv/config";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "./index";
import { QuestionSeedListSchema, assertNoForbiddenVerseKeys } from "@/content/schemas";
import questionsSeedJson from "@/content/questions-seed.json";
import { BALANCE } from "@/content/balance";
import type { LocalizedText, SanctuaryWindowStatus, ScriptureRef } from "@/domain/shared/types";

interface WeeklyFocusSeed {
  weekNumber: number;
  weekKey: string;
  titleI18n: LocalizedText;
  scriptureRef: ScriptureRef;
  isActive: boolean;
}

const WEEKLY_FOCUSES: readonly WeeklyFocusSeed[] = [
  {
    weekNumber: 1,
    weekKey: "PILOT-W01",
    titleI18n: { th: "สัปดาห์ 1: อัตลักษณ์ในพระเจ้า", en: "Week 1: Identity in God" },
    scriptureRef: { bookId: "PSA", chapter: 139, verseStart: 13, verseEnd: 16 },
    isActive: true,
  },
  {
    weekNumber: 2,
    weekKey: "PILOT-W02",
    titleI18n: { th: "สัปดาห์ 2: ความกล้าหาญในการยืนหยัด", en: "Week 2: Courage to Stand" },
    scriptureRef: { bookId: "DAN", chapter: 3, verseStart: 16, verseEnd: 18 },
    isActive: false,
  },
  {
    weekNumber: 3,
    weekKey: "PILOT-W03",
    titleI18n: { th: "สัปดาห์ 3: ชุมชนและสามัคคีธรรม", en: "Week 3: Real Community" },
    scriptureRef: { bookId: "ACT", chapter: 2, verseStart: 42, verseEnd: 47 },
    isActive: false,
  },
  {
    weekNumber: 4,
    weekKey: "PILOT-W04",
    titleI18n: { th: "สัปดาห์ 4: ความเชื่อที่ลงมือทำ", en: "Week 4: Active Faith" },
    scriptureRef: { bookId: "1TI", chapter: 4, verseStart: 12 },
    isActive: false,
  },
];

const DEFAULT_SCHEDULES: ReadonlyArray<{
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  windowMode: Exclude<SanctuaryWindowStatus, "AT_HOME">;
  labelI18n: LocalizedText;
}> = [
  {
    dayOfWeek: 0,
    startTime: "08:30",
    endTime: "09:45",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "สามัคคีธรรมก่อนนมัสการ", en: "Pre-Service Fellowship" },
  },
  {
    dayOfWeek: 0,
    startTime: "09:45",
    endTime: "11:30",
    windowMode: "WORSHIP_LOCK",
    labelI18n: { th: "ช่วงนมัสการและฟังเทศนา", en: "Worship & Sermon Focus" },
  },
  {
    dayOfWeek: 0,
    startTime: "11:30",
    endTime: "13:30",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "หลังนมัสการและกลุ่มอนุชน", en: "Post-Service & Youth Time" },
  },
  {
    dayOfWeek: 6,
    startTime: "13:00",
    endTime: "17:00",
    windowMode: "SANCTUARY_OPEN",
    labelI18n: { th: "กลุ่มอนุชนวันเสาร์", en: "Saturday Youth Fellowship" },
  },
];

export interface SeedOptions {
  approveSeededQuestions?: boolean;
  inviteCode?: string;
  churchName?: string;
}

export async function seedDatabase(options: SeedOptions = {}) {
  assertNoForbiddenVerseKeys(questionsSeedJson);
  const parsedQuestions = QuestionSeedListSchema.parse(questionsSeedJson);

  const inviteCode = options.inviteCode ?? "SANCTUARY26";
  const churchName = options.churchName ?? "Pilot Youth Sanctuary";
  const autoApprove =
    options.approveSeededQuestions ?? process.env.SEED_AUTO_APPROVE === "true";

  const qrSecret = (() => {
    if (process.env.CHURCH_QR_DEFAULT_SECRET) {
      return process.env.CHURCH_QR_DEFAULT_SECRET;
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("CHURCH_QR_DEFAULT_SECRET is required in production");
    }
    return "dev-church-qr-secret-change-me-32b";
  })();

  let [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.inviteCode, inviteCode));

  if (!church) {
    const [inserted] = await db
      .insert(schema.churches)
      .values({
        name: churchName,
        inviteCode,
        geofenceRadiusM: BALANCE.GEOFENCE_DEFAULT_RADIUS_M,
        qrSecret,
        overrideMode: "AUTO",
        timezone: BALANCE.TIMEZONE,
      })
      .returning();
    church = inserted;
  }

  if (!church) {
    throw new Error("Failed to resolve or insert default church.");
  }

  const existingSchedules = await db
    .select()
    .from(schema.sanctuarySchedules)
    .where(eq(schema.sanctuarySchedules.churchId, church.id));

  if (existingSchedules.length === 0) {
    await db.insert(schema.sanctuarySchedules).values(
      DEFAULT_SCHEDULES.map((s) => ({
        churchId: church.id,
        ...s,
        isEnabled: true,
      }))
    );
  }

  const [existingIsland] = await db
    .select()
    .from(schema.islands)
    .where(eq(schema.islands.churchId, church.id));

  if (!existingIsland) {
    await db.insert(schema.islands).values({
      churchId: church.id,
      wellbeingScore: 0,
      xp: 0,
    });
  }

  const focusMap = new Map<number, string>();
  for (const wf of WEEKLY_FOCUSES) {
    const [existingFocus] = await db
      .select()
      .from(schema.weeklyFocus)
      .where(
        and(
          eq(schema.weeklyFocus.churchId, church.id),
          eq(schema.weeklyFocus.weekKey, wf.weekKey)
        )
      );

    if (existingFocus) {
      focusMap.set(wf.weekNumber, existingFocus.id);
    } else {
      const [created] = await db
        .insert(schema.weeklyFocus)
        .values({
          churchId: church.id,
          weekKey: wf.weekKey,
          weekNumber: wf.weekNumber,
          titleI18n: wf.titleI18n,
          scriptureRef: wf.scriptureRef,
          isActive: wf.isActive,
        })
        .returning();
      if (created) {
        focusMap.set(wf.weekNumber, created.id);
      }
    }
  }

  let insertedQuestions = 0;
  for (const q of parsedQuestions) {
    const [existingQ] = await db
      .select({ id: schema.questions.id })
      .from(schema.questions)
      .where(
        and(
          eq(schema.questions.churchId, church.id),
          sql`${schema.questions.promptI18n}->>'en' = ${q.prompt.en}`
        )
      );

    if (!existingQ) {
      await db.insert(schema.questions).values({
        churchId: church.id,
        type: q.type,
        format: q.format,
        promptI18n: q.prompt,
        optionsI18n: q.options,
        correctIndex: q.correctIndex,
        bookId: q.scriptureRef.bookId,
        chapter: q.scriptureRef.chapter,
        verseStart: q.scriptureRef.verseStart,
        verseEnd: q.scriptureRef.verseEnd ?? null,
        weekNumber: q.weekNumber,
        weeklyFocusId: q.weekNumber ? (focusMap.get(q.weekNumber) ?? null) : null,
        approvalStatus: autoApprove ? "APPROVED" : "PENDING",
      });
      insertedQuestions += 1;
    }
  }

  return {
    churchId: church.id,
    insertedQuestions,
    totalSeedQuestions: parsedQuestions.length,
    approvalStatus: autoApprove ? "APPROVED" : "PENDING",
  };
}

const isCliEntry = process.argv[1]?.replace(/\\/g, "/").endsWith("/seed.ts");
if (isCliEntry) {
  seedDatabase()
    .then((res) => {
      console.log("Seed completed:", res);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
