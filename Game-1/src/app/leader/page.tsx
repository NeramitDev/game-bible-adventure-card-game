import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db, schema } from "@/server/db";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getPrintableElderCards } from "@/server/services/elder";
import {
  getLeaderTelemetrySummary,
  listSchedules,
} from "@/server/services/leader";
import { generateRotatingPin } from "@/domain/sanctuary/presence";
import { LeaderDashboardClient } from "@/components/leader/LeaderDashboardClient";

export const dynamic = "force-dynamic";

export default async function LeaderPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "LEADER") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <div role="alert" className="rounded-2xl border border-coral bg-card p-6">
          <h1 className="text-xl font-bold text-ink">403 — Leader Access Only</h1>
          <p className="mt-2 text-sm text-ink-muted">
            หน้านี้สำหรับพี่เลี้ยงเท่านั้น / This page is restricted to church leaders.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-sm font-bold text-white"
          >
            กลับหน้าหลัก / Return Home
          </Link>
        </div>
      </main>
    );
  }

  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.id, user.churchId));
  if (!church) {
    redirect("/login");
  }

  const now = new Date();
  const rotatingPin = generateRotatingPin(church.qrSecret, now);
  const schedules = await listSchedules(church.id);
  const printData = await getPrintableElderCards(church.id, now);
  const telemetry = await getLeaderTelemetrySummary(church.id, now);

  const youthRows = await db
    .select({
      id: schema.users.id,
      displayName: schema.users.displayName,
      swordCarrierUntil: schema.users.swordCarrierUntil,
    })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.churchId, church.id),
        eq(schema.users.role, "YOUTH"),
      ),
    );

  const pendingQRows = await db
    .select({
      id: schema.questions.id,
      format: schema.questions.format,
      promptI18n: schema.questions.promptI18n,
      optionsI18n: schema.questions.optionsI18n,
      correctIndex: schema.questions.correctIndex,
      bookId: schema.questions.bookId,
      chapter: schema.questions.chapter,
      verseStart: schema.questions.verseStart,
    })
    .from(schema.questions)
    .where(
      and(
        eq(schema.questions.churchId, church.id),
        eq(schema.questions.approvalStatus, "PENDING"),
      ),
    )
    .limit(50);

  return (
    <LeaderDashboardClient
      churchName={church.name}
      inviteCode={church.inviteCode}
      rotatingPin={rotatingPin}
      initialOverrideMode={church.overrideMode}
      initialWindowStatus={telemetry.sanctuaryWindow.status}
      initialSchedules={schedules.map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        windowMode: s.windowMode,
        labelI18n: s.labelI18n,
      }))}
      initialWeekKey={printData.weekKey}
      initialCards={printData.cards}
      initialYouth={youthRows.map((y) => ({
        id: y.id,
        displayName: y.displayName,
        swordCarrierUntil: y.swordCarrierUntil?.toISOString() ?? null,
      }))}
      initialPendingQuestions={pendingQRows.map((q) => ({
        id: q.id,
        format: q.format,
        promptTh: q.promptI18n.th,
        promptEn: q.promptI18n.en,
        optionsI18n: q.optionsI18n,
        correctIndex: q.correctIndex,
        bookId: q.bookId,
        chapter: q.chapter,
        verseStart: q.verseStart,
      }))}
      initialTelemetry={{
        activeYouthCount: telemetry.activeYouthCount,
        todayCheckins: telemetry.todayCheckins,
        pendingQuestionsCount: telemetry.pendingQuestionsCount,
        approvedQuestionsCount: telemetry.approvedQuestionsCount,
        islandWellbeingScore: telemetry.islandWellbeingScore,
        islandXp: telemetry.islandXp,
      }}
    />
  );
}
