import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getBattleSnapshotForUser } from "@/server/services/battle";
import { getStaticBiblePack } from "@/server/services/cipher";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { BattleArena } from "@/components/battle/BattleArena";

export const dynamic = "force-dynamic";

export default async function BattlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const now = new Date();
  const res = await getBattleSnapshotForUser(id, user, now.getTime());

  if (!res.ok) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="rounded-2xl border border-wood bg-card p-6">
          <h1 className="text-lg font-bold text-ink">{res.error}</h1>
          <Link
            href="/arena"
            className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-sm font-bold text-white"
          >
            Back to Arena
          </Link>
        </div>
      </main>
    );
  }

  const dailyOil = resolveDailyLampOil(
    {
      lampOil: user.lampOil,
      lastOilResetDate: user.lastOilResetDate,
      lastActiveDate: user.lastActiveDate,
    },
    now,
  );
  const initialPack = getStaticBiblePack(user.preferredBibleVersion);

  return (
    <BattleArena
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialPack={initialPack}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      initialSnapshot={{
        ...res.data,
        sanctuaryWindow: {
          status: res.data.sanctuaryWindow.status,
          activeLabel: res.data.sanctuaryWindow.activeLabel,
          nextOpenAtUtc:
            res.data.sanctuaryWindow.nextOpenAtUtc?.toISOString() ?? null,
        },
      }}
    />
  );
}
