import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getRaidSnapshot } from "@/server/services/raid";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { RaidClient } from "@/components/battle/RaidClient";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export default async function RaidPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const snapshot = UuidSchema.safeParse(id).success
    ? await getRaidSnapshot(
        id,
        user.preferredLocale,
        user.preferredBibleVersion,
      )
    : null;

  if (!snapshot || snapshot.raid.churchId !== user.churchId) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <section role="alert" className="rounded-2xl border-2 border-wood bg-card p-6">
          <h1 className="thai-title-safe text-xl font-bold text-ink">
            {user.preferredLocale === "th" ? "ไม่พบ Raid นี้" : "Raid not found"}
          </h1>
          <Link
            href="/arena"
            className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white"
          >
            {user.preferredLocale === "th" ? "กลับไป Arena" : "Back to Arena"}
          </Link>
        </section>
      </main>
    );
  }

  const now = new Date();
  const dailyOil = resolveDailyLampOil(
    {
      lampOil: user.lampOil,
      lastOilResetDate: user.lastOilResetDate,
      lastActiveDate: user.lastActiveDate,
    },
    now,
  );
  const initialJoined = snapshot.participants.some((p) => p.userId === user.id);

  return (
    <RaidClient
      userId={user.id}
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      initialJoined={initialJoined}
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
