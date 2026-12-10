import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { DbUserRecord } from "@/server/auth/guards";
import { getBroadcaster } from "@/server/realtime/broadcaster";
import { getChurchSanctuaryWindow } from "@/server/services/cipher";
import { sanitizeTelemetryProps } from "@/server/services/telemetry";
import { BALANCE } from "@/content/balance";
import {
  getMergeSilhouetteHints,
  placeTileAndResolveMerges,
} from "@/domain/island/engine";
import { weekKeyBkk } from "@/domain/shared/time";
import type {
  BasicTileType,
  HexCoord,
  IslandTileState,
  MergeHint,
  MergedLandmarkType,
  SanctuaryWindowEvaluation,
} from "@/domain/shared/types";

export interface ChurchIslandSnapshot {
  islandId: string;
  churchId: string;
  weekKey: string;
  wellbeingScore: number;
  xp: number;
  tiles: IslandTileState[];
  mergeHints: MergeHint[];
  userWeeklyPlacementsUsed: number;
  userWeeklyPlacementsRemaining: number;
  isSabbathRest: boolean;
  sanctuaryWindow: SanctuaryWindowEvaluation;
}

function mapTileRow(
  row: typeof schema.islandTiles.$inferSelect,
): IslandTileState {
  const isMerged = row.mergedInto !== null;
  return {
    q: row.q,
    r: row.r,
    tileType: (row.mergedInto ?? row.tileType) as
      | BasicTileType
      | MergedLandmarkType,
    isMerged,
    contributorIds: row.contributorIdsJson,
    isUnityHalo: row.isUnityHalo,
    weekKey: row.weekKey,
  };
}

async function ensureChurchIslandRow(churchId: string): Promise<void> {
  await db
    .insert(schema.islands)
    .values({ churchId })
    .onConflictDoNothing({ target: schema.islands.churchId });
}

async function countUserWeeklyPlacements(
  executor: Pick<typeof db, "select">,
  churchId: string,
  userId: string,
  weekKey: string,
): Promise<number> {
  const [row] = await executor
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.telemetryEvents)
    .where(
      and(
        eq(schema.telemetryEvents.churchId, churchId),
        eq(schema.telemetryEvents.userId, userId),
        eq(schema.telemetryEvents.eventName, "island_tile_placed"),
        sql`${schema.telemetryEvents.propsJson}->>'weekKey' = ${weekKey}`,
      ),
    );
  return row?.count ?? 0;
}

export async function getChurchIslandSnapshot(
  user: DbUserRecord,
  tileInHand?: BasicTileType | null,
  nowUtc: Date = new Date(),
): Promise<ChurchIslandSnapshot> {
  await ensureChurchIslandRow(user.churchId);
  const weekKey = weekKeyBkk(nowUtc);

  const [island] = await db
    .select()
    .from(schema.islands)
    .where(eq(schema.islands.churchId, user.churchId));

  if (!island) {
    throw new Error("Failed to load church island row");
  }

  const tileRows = await db
    .select()
    .from(schema.islandTiles)
    .where(eq(schema.islandTiles.islandId, island.id));

  const tiles = tileRows.map(mapTileRow);
  const used = await countUserWeeklyPlacements(
    db,
    user.churchId,
    user.id,
    weekKey,
  );
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);

  return {
    islandId: island.id,
    churchId: user.churchId,
    weekKey,
    wellbeingScore: island.wellbeingScore,
    xp: island.xp,
    tiles,
    mergeHints: getMergeSilhouetteHints(tiles, tileInHand ?? null),
    userWeeklyPlacementsUsed: used,
    userWeeklyPlacementsRemaining: Math.max(
      0,
      BALANCE.WEEKLY_TILE_PLACEMENTS_CAP - used,
    ),
    isSabbathRest: user.lampOil === 0,
    sanctuaryWindow,
  };
}

export async function placeIslandTile(
  user: DbUserRecord,
  input: { q: number; r: number; tileType: BasicTileType },
  nowUtc: Date = new Date(),
): Promise<
  | {
      ok: true;
      data: {
        snapshot: ChurchIslandSnapshot;
        placement: {
          q: number;
          r: number;
          tileType: BasicTileType;
          mergedLandmark: MergedLandmarkType | null;
          consumedCoords: HexCoord[];
          unityHaloGranted: boolean;
          xpAwarded: number;
          wellbeingScore: number;
        };
      };
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const sanctuaryWindow = await getChurchSanctuaryWindow(user.churchId, nowUtc);
  if (sanctuaryWindow.status === "WORSHIP_LOCK") {
    return {
      ok: false,
      status: 423,
      code: "WORSHIP_LOCK_ACTIVE",
      error: "Worship in progress; Shared Island building is paused until service ends.",
    };
  }

  await ensureChurchIslandRow(user.churchId);
  const weekKey = weekKeyBkk(nowUtc);

  const txResult = await db.transaction(async (tx) => {
    const [island] = await tx
      .select()
      .from(schema.islands)
      .where(eq(schema.islands.churchId, user.churchId))
      .for("update");

    if (!island) {
      return {
        ok: false as const,
        status: 404,
        code: "ISLAND_NOT_FOUND",
        error: "Church island not found",
      };
    }

    const tileRows = await tx
      .select()
      .from(schema.islandTiles)
      .where(eq(schema.islandTiles.islandId, island.id));

    const currentGrid = tileRows.map(mapTileRow);
    const userWeeklyPlacements = await countUserWeeklyPlacements(
      tx,
      user.churchId,
      user.id,
      weekKey,
    );

    const placeOutcome = placeTileAndResolveMerges(currentGrid, {
      q: input.q,
      r: input.r,
      tileType: input.tileType,
      userId: user.id,
      weekKey,
      userWeeklyPlacements,
    });

    if (!placeOutcome.ok) {
      const reason = placeOutcome.reason ?? "INVALID_PLACEMENT";
      const status =
        reason === "OUT_OF_BOUNDS" || reason === "CENTER_ALTAR_RESERVED"
          ? 400
          : 409;
      return {
        ok: false as const,
        status,
        code: reason,
        error: `Island tile placement rejected (${reason})`,
      };
    }

    // Return consumed neighbor hexes immediately to open meadow
    for (const consumed of placeOutcome.consumedCoords) {
      await tx
        .delete(schema.islandTiles)
        .where(
          and(
            eq(schema.islandTiles.islandId, island.id),
            eq(schema.islandTiles.q, consumed.q),
            eq(schema.islandTiles.r, consumed.r),
          ),
        );
    }

    const placedState = placeOutcome.nextGrid.find(
      (t) => t.q === input.q && t.r === input.r,
    );
    if (!placedState) {
      throw new Error("Missing newly placed tile in domain grid");
    }

    await tx.insert(schema.islandTiles).values({
      islandId: island.id,
      q: input.q,
      r: input.r,
      tileType: placedState.tileType,
      mergedInto: placeOutcome.mergedLandmark,
      contributorIdsJson: placedState.contributorIds,
      isUnityHalo: placedState.isUnityHalo,
      weekKey,
      placedAt: nowUtc,
    });

    const nextXp = island.xp + placeOutcome.xpAwarded;
    await tx
      .update(schema.islands)
      .set({
        wellbeingScore: placeOutcome.wellbeingScore,
        xp: nextXp,
        updatedAt: nowUtc,
      })
      .where(eq(schema.islands.id, island.id));

    await tx.insert(schema.telemetryEvents).values({
      churchId: user.churchId,
      userId: user.id,
      eventName: "island_tile_placed",
      propsJson: sanitizeTelemetryProps({
        weekKey,
        q: input.q,
        r: input.r,
        tileType: input.tileType,
        mergedLandmark: placeOutcome.mergedLandmark,
      }),
    });

    if (placeOutcome.mergedLandmark) {
      await tx.insert(schema.telemetryEvents).values({
        churchId: user.churchId,
        userId: user.id,
        eventName: "island_merge_triggered",
        propsJson: sanitizeTelemetryProps({
          weekKey,
          q: input.q,
          r: input.r,
          landmark: placeOutcome.mergedLandmark,
          unityHalo: placeOutcome.unityHaloGranted,
          xpAwarded: placeOutcome.xpAwarded,
        }),
      });
    }

    const nextUsed = userWeeklyPlacements + 1;
    const snapshot: ChurchIslandSnapshot = {
      islandId: island.id,
      churchId: user.churchId,
      weekKey,
      wellbeingScore: placeOutcome.wellbeingScore,
      xp: nextXp,
      tiles: placeOutcome.nextGrid,
      mergeHints: getMergeSilhouetteHints(placeOutcome.nextGrid, null),
      userWeeklyPlacementsUsed: nextUsed,
      userWeeklyPlacementsRemaining: Math.max(
        0,
        BALANCE.WEEKLY_TILE_PLACEMENTS_CAP - nextUsed,
      ),
      isSabbathRest: user.lampOil === 0,
      sanctuaryWindow,
    };

    return {
      ok: true as const,
      data: {
        snapshot,
        placement: {
          q: input.q,
          r: input.r,
          tileType: input.tileType,
          mergedLandmark: placeOutcome.mergedLandmark,
          consumedCoords: placeOutcome.consumedCoords,
          unityHaloGranted: placeOutcome.unityHaloGranted,
          xpAwarded: placeOutcome.xpAwarded,
          wellbeingScore: placeOutcome.wellbeingScore,
        },
      },
    };
  });

  if (!txResult.ok) return txResult;

  getBroadcaster().publish(`island:${user.churchId}`, {
    event: "island_update",
    data: {
      wellbeingScore: txResult.data.snapshot.wellbeingScore,
      xp: txResult.data.snapshot.xp,
      placement: txResult.data.placement,
    },
  });

  return txResult;
}
