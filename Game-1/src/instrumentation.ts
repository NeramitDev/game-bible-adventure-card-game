export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { rehydrateActiveRaidsOnBoot } = await import("@/server/services/raid");
    await rehydrateActiveRaidsOnBoot();
  }
}
