import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getSanctuaryStatus } from "@/server/services/sanctuary";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { CheckinClient } from "@/components/checkin/CheckinClient";

export const dynamic = "force-dynamic";

export default async function CheckinPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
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
  const status = await getSanctuaryStatus(user, null, now);

  return (
    <CheckinClient
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      initialWindowStatus={status.sanctuaryWindow.status}
      initialCheckedInToday={status.checkedInToday}
    />
  );
}
