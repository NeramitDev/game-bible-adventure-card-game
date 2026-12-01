import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getChurchSanctuaryWindow } from "@/server/services/cipher";
import { listChurchRaids } from "@/server/services/raid";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { ArenaLobbyClient } from "@/components/battle/ArenaLobbyClient";

export const dynamic = "force-dynamic";

export default async function ArenaPage() {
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
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, now);
  const raids = await listChurchRaids(user.churchId);
  const activeRaids = raids
    .filter((r) => r.status === "LOBBY" || r.status === "ACTIVE" || r.status === "PAUSED_WORSHIP")
    .map((r) => ({
      id: r.id,
      bossId: r.bossId,
      currentHp: r.currentHp,
      maxHp: r.maxHp,
      status: r.status,
      roomCode: r.roomCode,
    }));

  return (
    <ArenaLobbyClient
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      windowStatus={sanctuaryWindow.status}
      activeRaids={activeRaids}
    />
  );
}
