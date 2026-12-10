import { z } from "zod";
import { getRaidSnapshot, verifyRaidProjectorToken } from "@/server/services/raid";
import { ProjectorClient } from "@/components/battle/ProjectorClient";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export default async function ProjectorPage({
  params,
  searchParams,
}: {
  params: Promise<{ raidId: string }>;
  searchParams: Promise<{ token?: string; projectorToken?: string }>;
}) {
  const { raidId } = await params;
  const query = await searchParams;
  const rawToken = query.token ?? query.projectorToken ?? "";

  const verified =
    rawToken && UuidSchema.safeParse(raidId).success
      ? await verifyRaidProjectorToken(raidId, rawToken)
      : { ok: false };

  if (!verified.ok) {
    return (
      <main
        data-testid="projector-unauthorized"
        className="flex min-h-screen flex-col items-center justify-center bg-proj-bg p-8 text-center text-proj-text"
      >
        <h1 className="text-5xl font-bold leading-tight text-proj-gold">
          Projector Access Denied
        </h1>
        <p className="mt-2 text-3xl text-proj-text">ไม่มีสิทธิ์เปิดหน้าจอโปรเจกเตอร์</p>
        <p className="mt-4 max-w-4xl text-3xl leading-relaxed text-proj-text/80">
          Missing or invalid projectorToken. Ask a Youth Leader to launch the authorized Projector link from /leader.
        </p>
      </main>
    );
  }

  const snapshot = await getRaidSnapshot(raidId, "th", "TH1971");
  if (!snapshot) {
    return (
      <main
        data-testid="projector-unauthorized"
        className="flex min-h-screen flex-col items-center justify-center bg-proj-bg p-8 text-center text-proj-text"
      >
        <h1 className="text-5xl font-bold leading-tight text-proj-gold">Raid Not Found</h1>
        <p className="mt-2 text-3xl text-proj-text">ไม่พบ Raid นี้</p>
      </main>
    );
  }

  return (
    <ProjectorClient
      raidId={raidId}
      projectorToken={rawToken}
      initialSnapshot={{
        ...snapshot,
        sanctuaryWindow: {
          status: snapshot.sanctuaryWindow.status,
          activeLabel: snapshot.sanctuaryWindow.activeLabel,
          nextOpenAtUtc:
            snapshot.sanctuaryWindow.nextOpenAtUtc?.toISOString() ?? null,
        },
      }}
    />
  );
}
