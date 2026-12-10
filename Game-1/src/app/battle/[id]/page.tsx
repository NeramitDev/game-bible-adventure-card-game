import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getBattleSnapshotForUser } from "@/server/services/battle";
import { getStaticBiblePack } from "@/server/services/cipher";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { BattleArena } from "@/components/battle/BattleArena";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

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
  const res = UuidSchema.safeParse(id).success
    ? await getBattleSnapshotForUser(id, user, now.getTime())
    : { ok: false as const };

  if (!res.ok) {
    // Never show the raw server error to players; it can leak internals.
    const th = user.preferredLocale === "th";
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <section role="alert" className="rounded-2xl border-2 border-wood bg-card p-6">
          <h1 className="thai-title-safe text-xl font-bold text-ink">
            {th ? "ไม่พบแมตช์นี้" : "Match not found"}
          </h1>
          <p className="mt-1 text-base text-ink-muted">
            {th
              ? "แมตช์อาจจบไปแล้ว หรือคุณไม่มีสิทธิ์เข้าดู"
              : "It may have ended, or you may not have access to it."}
          </p>
          <Link
            href="/arena"
            className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white"
          >
            {th ? "กลับไป Arena" : "Back to Arena"}
          </Link>
        </section>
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
