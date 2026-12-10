import { getElderPortalByToken } from "@/server/services/elder";
import { ElderPortalClient } from "@/components/elder/ElderPortalClient";

export const dynamic = "force-dynamic";

export default async function ElderTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const portal = await getElderPortalByToken(token);

  if (!portal) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center bg-parchment px-6 py-10 text-center text-[20px] text-ink">
        <div role="alert" className="rounded-2xl border-2 border-coral bg-card p-8">
          <h1 className="text-[28px] font-bold text-ink">
            ไม่พบลิงก์ผู้ใหญ่ หรือลิงก์หมดอายุแล้ว
          </h1>
          <p className="mt-2 text-[22px] font-bold text-ink">
            Elder Link Not Found or Expired
          </p>
          <p className="mt-3 text-[20px] text-ink">
            กรุณาขอลิงก์ใหม่จากพี่เลี้ยงอนุชนประจำคริสตจักร
          </p>
          <p className="mt-1 text-[20px] text-ink">
            Please request a new link from your church youth leader.
          </p>
        </div>
      </main>
    );
  }

  return (
    <ElderPortalClient
      token={token}
      elderDisplayName={portal.displayName}
      churchName={portal.churchName}
      initialNote={portal.encouragementNoteI18n}
      activeWeeklyFocus={portal.activeWeeklyFocus}
    />
  );
}
