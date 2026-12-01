import Link from "next/link";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getChurchIslandSnapshot } from "@/server/services/island";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { HomeHubClient } from "@/components/island/HomeHubClient";
import { GameAsset } from "@/components/shared/GameAsset";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedUser();

  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-8 text-center">
        <div className="w-full rounded-2xl border-2 border-wood bg-card p-6 shadow-sm">
          <div className="mx-auto mb-4 h-24 w-24">
            <GameAsset
              slot="mascots"
              id="eli_dove"
              variant="active"
              alt="Eli the Messenger Dove"
            />
          </div>
          <h1 className="thai-title-safe text-2xl font-bold text-ink">
            Bible Adventure — Sanctuary Core
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            เกม RPG คู่พระคัมภีร์เล่มจริงและเกาะสามัคคีธรรมสำหรับอนุชนคริสตจักร
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href="/join"
              className="flex min-h-[48px] items-center justify-center rounded-xl bg-emerald px-5 py-3 text-base font-bold text-white"
            >
              เข้าร่วมใหม่ / Join Church Youth
            </Link>
            <Link
              href="/login"
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-wood bg-warm px-5 py-3 text-base font-semibold text-ink"
            >
              เข้าสู่ระบบ / Sign In
            </Link>
          </div>
        </div>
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
  const snapshot = await getChurchIslandSnapshot(user, null, now);

  return (
    <HomeHubClient
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      role={user.role}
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
