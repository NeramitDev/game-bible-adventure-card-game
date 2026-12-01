import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/server/auth/guards";
import {
  getChurchSanctuaryWindow,
  getStaticBiblePack,
  getUserDeckAndCards,
} from "@/server/services/cipher";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { DeckClient } from "@/components/deck/DeckClient";

export const dynamic = "force-dynamic";

export default async function DeckPage() {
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
  const deckState = await getUserDeckAndCards(user.id);
  const initialPack = getStaticBiblePack(user.preferredBibleVersion);

  return (
    <DeckClient
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialPack={initialPack}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      windowStatus={sanctuaryWindow.status}
      initialShards={user.awakeningShards}
      initialDeckIds={deckState.deckCardIds}
      initialOwnedCards={deckState.ownedCards}
    />
  );
}
