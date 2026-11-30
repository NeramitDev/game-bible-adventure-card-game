import { describe, expect, it } from "vitest";
import mergesJson from "@/content/merges.json";
import { BALANCE } from "@/content/balance";
import type { BasicTileType, IslandTileState, MergeRecipe } from "@/domain/shared/types";
import {
  allValidIslandCoords,
  computeWellbeingScore,
  getHexNeighbors,
  getMergeSilhouetteHints,
  isValidIslandHex,
  placeTileAndResolveMerges,
} from "@/domain/island/engine";

const RECIPES = mergesJson as MergeRecipe[];

describe("37-Hex Shared Church Island Lite engine", () => {
  it("validates 37-hex axial bounds (36 buildable hexes excluding center 0,0)", () => {
    const coords = allValidIslandCoords();
    expect(coords).toHaveLength(37);

    const buildable = coords.filter((c) => !(c.q === 0 && c.r === 0));
    expect(buildable).toHaveLength(36);

    expect(isValidIslandHex(0, 0)).toBe(true);
    expect(isValidIslandHex(3, -3)).toBe(true);
    expect(isValidIslandHex(-3, 0)).toBe(true);
    expect(isValidIslandHex(3, 1)).toBe(false);
    expect(isValidIslandHex(-4, 0)).toBe(false);

    expect(getHexNeighbors(0, 0)).toHaveLength(6);
    expect(getHexNeighbors(3, 0)).toHaveLength(3);

    const centerAttempt = placeTileAndResolveMerges(
      [],
      {
        q: 0,
        r: 0,
        tileType: "prayer_tent",
        userId: "u1",
        weekKey: "2026-W48",
        userWeeklyPlacements: 0,
      },
      RECIPES,
    );
    expect(centerAttempt.ok).toBe(false);
    expect(centerAttempt.reason).toBeDefined();

    const outOfBoundsAttempt = placeTileAndResolveMerges(
      [],
      {
        q: 4,
        r: 0,
        tileType: "prayer_tent",
        userId: "u1",
        weekKey: "2026-W48",
        userWeeklyPlacements: 0,
      },
      RECIPES,
    );
    expect(outOfBoundsAttempt.ok).toBe(false);
  });

  it("enforces weekly placement cap (2/player/weekKey) and occupied hex rejection", () => {
    const capBlocked = placeTileAndResolveMerges(
      [],
      {
        q: 1,
        r: 0,
        tileType: "prayer_tent",
        userId: "u1",
        weekKey: "2026-W48",
        userWeeklyPlacements: BALANCE.WEEKLY_TILE_PLACEMENTS_CAP,
      },
      RECIPES,
    );
    expect(capBlocked.ok).toBe(false);

    const first = placeTileAndResolveMerges(
      [],
      {
        q: 1,
        r: 0,
        tileType: "prayer_tent",
        userId: "u1",
        weekKey: "2026-W48",
        userWeeklyPlacements: 0,
      },
      RECIPES,
    );
    expect(first.ok).toBe(true);
    expect(first.nextGrid).toHaveLength(1);
    expect(first.wellbeingScore).toBe(3);

    const occupied = placeTileAndResolveMerges(
      first.nextGrid,
      {
        q: 1,
        r: 0,
        tileType: "worship_camp",
        userId: "u2",
        weekKey: "2026-W48",
        userWeeklyPlacements: 0,
      },
      RECIPES,
    );
    expect(occupied.ok).toBe(false);
  });

  it("resolves all 5 core merge recipes and recycles consumed neighbor hexes", () => {
    const expectedPairs: Array<{
      first: BasicTileType;
      second: BasicTileType;
      landmark: MergeRecipe["id"];
      xp: number;
      wellbeing: number;
    }> = [
      { first: "prayer_tent", second: "worship_camp", landmark: "upper_room", xp: 50, wellbeing: 10 },
      { first: "word_scroll", second: "prayer_tent", landmark: "lighthouse_tower", xp: 50, wellbeing: 10 },
      { first: "fellowship_fire", second: "garden_plot", landmark: "agape_feast_hall", xp: 60, wellbeing: 12 },
      { first: "word_scroll", second: "fellowship_fire", landmark: "youth_cell_hub", xp: 50, wellbeing: 10 },
      { first: "worship_camp", second: "fellowship_fire", landmark: "sanctuary_amphitheater", xp: 60, wellbeing: 12 },
    ];

    for (const pair of expectedPairs) {
      const seedGrid: IslandTileState[] = [
        {
          q: 1,
          r: 0,
          tileType: pair.first,
          isMerged: false,
          contributorIds: ["u1"],
          isUnityHalo: false,
          weekKey: "2026-W48",
        },
      ];

      const merged = placeTileAndResolveMerges(
        seedGrid,
        {
          q: 1,
          r: -1,
          tileType: pair.second,
          userId: "u1",
          weekKey: "2026-W48",
          userWeeklyPlacements: 1,
        },
        RECIPES,
      );

      expect(merged.ok).toBe(true);
      expect(merged.mergedLandmark).toBe(pair.landmark);
      expect(merged.consumedCoords).toEqual([{ q: 1, r: 0 }]);
      expect(merged.nextGrid).toHaveLength(1);
      expect(merged.nextGrid[0]).toMatchObject({
        q: 1,
        r: -1,
        tileType: pair.landmark,
        isMerged: true,
        contributorIds: ["u1"],
        isUnityHalo: false,
      });
      expect(merged.unityHaloGranted).toBe(false);
      expect(merged.xpAwarded).toBe(pair.xp);
      expect(merged.wellbeingScore).toBe(pair.wellbeing);
    }
  });

  it("grants Cross-Player Unity Halo (1.5x Wellbeing) only when >= 2 distinct contributors merge", () => {
    const seedGrid: IslandTileState[] = [
      {
        q: 1,
        r: 0,
        tileType: "prayer_tent",
        isMerged: false,
        contributorIds: ["u1"],
        isUnityHalo: false,
        weekKey: "2026-W48",
      },
    ];

    const sameUser = placeTileAndResolveMerges(
      seedGrid,
      {
        q: 2,
        r: 0,
        tileType: "worship_camp",
        userId: "u1",
        weekKey: "2026-W48",
        userWeeklyPlacements: 1,
      },
      RECIPES,
    );
    expect(sameUser.unityHaloGranted).toBe(false);
    expect(sameUser.wellbeingScore).toBe(10);

    const crossUser = placeTileAndResolveMerges(
      seedGrid,
      {
        q: 2,
        r: 0,
        tileType: "worship_camp",
        userId: "u2",
        weekKey: "2026-W48",
        userWeeklyPlacements: 0,
      },
      RECIPES,
    );
    expect(crossUser.ok).toBe(true);
    expect(crossUser.mergedLandmark).toBe("upper_room");
    expect(crossUser.unityHaloGranted).toBe(true);
    expect(crossUser.nextGrid[0]?.contributorIds).toEqual(["u1", "u2"]);
    expect(crossUser.nextGrid[0]?.isUnityHalo).toBe(true);
    expect(crossUser.wellbeingScore).toBe(15);
  });

  it("generates merge silhouette hints and clamps Wellbeing score between 0 and 100", () => {
    const grid: IslandTileState[] = [
      {
        q: 3,
        r: 0,
        tileType: "prayer_tent",
        isMerged: false,
        contributorIds: ["u1"],
        isUnityHalo: false,
        weekKey: "2026-W48",
      },
    ];

    const allHints = getMergeSilhouetteHints(grid, null, RECIPES);
    // (3,0) has 3 valid neighbors: (3,-1), (2,0), (2,1). prayer_tent participates in upper_room (needs worship_camp) and lighthouse_tower (needs word_scroll).
    expect(allHints).toHaveLength(6);

    const filteredHints = getMergeSilhouetteHints(grid, "worship_camp", RECIPES);
    expect(filteredHints).toHaveLength(3);
    expect(filteredHints.every((h) => h.targetLandmark === "upper_room" && h.missingTile === "worship_camp")).toBe(true);

    const overloadedGrid: IslandTileState[] = Array.from({ length: 8 }, (_, idx) => ({
      q: -3 + (idx % 3),
      r: 1 + Math.floor(idx / 3),
      tileType: "agape_feast_hall" as const,
      isMerged: true,
      contributorIds: ["u1", "u2"],
      isUnityHalo: true,
      weekKey: "2026-W48",
    }));
    expect(computeWellbeingScore([], RECIPES)).toBe(0);
    expect(computeWellbeingScore(overloadedGrid, RECIPES)).toBe(100);
  });
});
