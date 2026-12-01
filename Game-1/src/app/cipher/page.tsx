import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/server/auth/guards";
import { getTodayCipher } from "@/server/services/cipher";
import { resolveDailyLampOil } from "@/domain/economy/lamp-oil";
import { CipherClient, type SerializableCipherState } from "@/components/cipher/CipherClient";

export const dynamic = "force-dynamic";

export default async function CipherPage() {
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
  const cipherRes = await getTodayCipher(user, now);

  const initialCipherState: SerializableCipherState = cipherRes.ok
    ? {
        ok: true,
        dayKey: cipherRes.data.dayKey,
        alreadyCompleted: cipherRes.data.alreadyCompleted,
        sanctuaryWindow: {
          status: cipherRes.data.sanctuaryWindow.status,
          activeLabel: cipherRes.data.sanctuaryWindow.activeLabel,
          nextOpenAtUtc:
            cipherRes.data.sanctuaryWindow.nextOpenAtUtc?.toISOString() ?? null,
        },
        cipher: cipherRes.data.cipher,
      }
    : { ok: false, error: cipherRes.error };

  return (
    <CipherClient
      initialLocale={user.preferredLocale}
      initialBibleVersion={user.preferredBibleVersion}
      initialLampOil={dailyOil.lampOil}
      hasSwordCarrier={Boolean(
        user.swordCarrierUntil && user.swordCarrierUntil.getTime() > now.getTime(),
      )}
      initialAwakeningShards={user.awakeningShards}
      initialCipherState={initialCipherState}
    />
  );
}
