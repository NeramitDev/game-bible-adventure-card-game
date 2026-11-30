import "dotenv/config";
import { resolve } from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { hashSecret, isValidLeaderPassphrase } from "@/server/auth/pin";
import { BALANCE } from "@/content/balance";
import cardsCatalog from "@/content/cards.json";
import { DEFAULT_BIBLE_VERSION, type Locale } from "@/domain/shared/types";
import { dayKeyBkk } from "@/domain/shared/time";

export interface BootstrapLeaderInput {
  inviteCode: string;
  displayName: string;
  passphrase: string;
  preferredLocale?: Locale;
}

export async function bootstrapLeader(input: BootstrapLeaderInput) {
  const inviteCode = input.inviteCode.trim().toUpperCase();
  const displayName = input.displayName.trim();
  const passphrase = input.passphrase;
  const preferredLocale: Locale = input.preferredLocale ?? "th";

  if (!displayName) {
    throw new Error("Leader displayName cannot be empty.");
  }
  if (!isValidLeaderPassphrase(passphrase)) {
    throw new Error(
      `Leader passphrase must be at least ${BALANCE.LEADER_PASSPHRASE_MIN_LENGTH} characters.`,
    );
  }

  const [church] = await db
    .select()
    .from(schema.churches)
    .where(eq(schema.churches.inviteCode, inviteCode));

  if (!church) {
    throw new Error(`Church not found for invite code "${inviteCode}".`);
  }

  const pinHash = await hashSecret(passphrase);
  const todayBkk = dayKeyBkk(new Date());

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(schema.users)
      .where(
        and(
          eq(schema.users.churchId, church.id),
          eq(schema.users.displayName, displayName),
        ),
      );

    if (existing) {
      if (existing.role !== "LEADER") {
        throw new Error(
          `Existing user "${displayName}" in church "${inviteCode}" has role ${existing.role}, refusing to overwrite as LEADER.`,
        );
      }

      const [updated] = await tx
        .update(schema.users)
        .set({
          pinHash,
          pinFailedAttempts: 0,
          pinLockedUntil: null,
          sessionVersion: sql`${schema.users.sessionVersion} + 1`,
        })
        .where(eq(schema.users.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error("Failed to update leader credentials.");
      }
      return updated;
    }

    const [created] = await tx
      .insert(schema.users)
      .values({
        churchId: church.id,
        role: "LEADER",
        displayName,
        ageGroup: "ADULT",
        parentalConsentAcceptedAt: new Date(),
        pinHash,
        preferredLocale,
        preferredBibleVersion: DEFAULT_BIBLE_VERSION[preferredLocale],
        lampOil: BALANCE.MAX_LAMP_OIL,
        lastOilResetDate: todayBkk,
        lastActiveDate: todayBkk,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to insert leader account.");
    }

    const starterCards = cardsCatalog.filter((c) => c.isStarter).slice(0, BALANCE.DECK_SIZE);
    if (starterCards.length > 0) {
      await tx.insert(schema.userCards).values(
        starterCards.map((card, idx) => ({
          userId: created.id,
          cardId: card.id,
          isAwakened: false,
          deckSlot: idx,
        })),
      );
    }

    return created;
  });
}

function parseCliArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token || !token.startsWith("--")) continue;
    const key = token.slice(2);
    const val = argv[i + 1];
    if (val && !val.startsWith("--")) {
      out[key] = val;
      i++;
    }
  }
  return out;
}

const isCliEntry =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]).toLowerCase() === resolve("scripts/bootstrap-leader.ts").toLowerCase();

if (isCliEntry) {
  const args = parseCliArgs(process.argv.slice(2));
  const inviteCode = args.invite ?? "SANCTUARY26";
  const displayName = args.name ?? "Leader";
  const passphrase = args.passphrase ?? process.env.LEADER_BOOTSTRAP_PASSPHRASE ?? "";
  const preferredLocale = args.locale === "en" ? "en" : "th";

  bootstrapLeader({
    inviteCode,
    displayName,
    passphrase,
    preferredLocale,
  })
    .then((leader) => {
      console.log(
        `Bootstrapped LEADER "${leader.displayName}" (id=${leader.id}, sessionVersion=${leader.sessionVersion})`,
      );
      process.exit(0);
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Leader bootstrap failed: ${msg}`);
      process.exit(1);
    });
}
