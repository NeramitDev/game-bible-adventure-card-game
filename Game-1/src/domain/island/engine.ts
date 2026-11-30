import { BALANCE } from "@/content/balance";
import mergesCatalog from "@/content/merges.json";
import type {
  BasicTileType,
  HexCoord,
  IslandPlaceResult,
  IslandTileState,
  MergeHint,
  MergeRecipe,
  MergedLandmarkType,
} from "@/domain/shared/types";

const DEFAULT_RECIPES = mergesCatalog as MergeRecipe[];

const AXIAL_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

const BASIC_TILE_WELLBEING: Record<BasicTileType, number> = {
  prayer_tent: 3,
  worship_camp: 3,
  word_scroll: 2,
  fellowship_fire: 4,
  water_dam: 4,
  garden_plot: 2,
};

function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

function isCenterAltar(q: number, r: number): boolean {
  return q === 0 && r === 0;
}

export function isValidIslandHex(q: number, r: number): boolean {
  if (!Number.isInteger(q) || !Number.isInteger(r)) return false;
  const radius = BALANCE.ISLAND_HEX_RADIUS;
  return (
    Math.abs(q) <= radius &&
    Math.abs(r) <= radius &&
    Math.abs(q + r) <= radius
  );
}

export function allValidIslandCoords(): HexCoord[] {
  const radius = BALANCE.ISLAND_HEX_RADIUS;
  const coords: HexCoord[] = [];
  for (let q = -radius; q <= radius; q++) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r++) {
      coords.push({ q, r });
    }
  }
  return coords;
}

export function getHexNeighbors(q: number, r: number): HexCoord[] {
  const neighbors: HexCoord[] = [];
  for (const dir of AXIAL_DIRECTIONS) {
    const nq = q + dir.q;
    const nr = r + dir.r;
    if (isValidIslandHex(nq, nr)) {
      neighbors.push({ q: nq, r: nr });
    }
  }
  return neighbors;
}

export function computeWellbeingScore(
  grid: readonly IslandTileState[],
  recipes: readonly MergeRecipe[] = DEFAULT_RECIPES,
): number {
  const recipeById = new Map<MergedLandmarkType, MergeRecipe>();
  for (const recipe of recipes) {
    recipeById.set(recipe.id, recipe);
  }

  let total = 0;
  for (const tile of grid) {
    const multiplier = tile.isUnityHalo ? BALANCE.UNITY_HALO_WELLBEING_MULT : 1;
    if (tile.isMerged) {
      const recipe = recipeById.get(tile.tileType as MergedLandmarkType);
      total += (recipe?.wellbeingBonus ?? 0) * multiplier;
    } else {
      const base = BASIC_TILE_WELLBEING[tile.tileType as BasicTileType] ?? 0;
      total += base * multiplier;
    }
  }

  return Math.min(100, Math.max(0, Math.round(total)));
}

function findMatchingClusterForRecipe(
  startCoord: HexCoord,
  placedType: BasicTileType,
  occupiedMap: ReadonlyMap<string, IslandTileState>,
  recipe: MergeRecipe,
): IslandTileState[] | null {
  const needed: BasicTileType[] = [...recipe.ingredients];
  const placedIdx = needed.indexOf(placedType);
  if (placedIdx === -1) return null;
  needed.splice(placedIdx, 1);

  if (needed.length === 0) return [];

  const visited = new Set<string>([coordKey(startCoord.q, startCoord.r)]);
  const queue: HexCoord[] = [startCoord];
  const consumed: IslandTileState[] = [];

  while (queue.length > 0 && needed.length > 0) {
    const current = queue.shift()!;
    for (const neighborCoord of getHexNeighbors(current.q, current.r)) {
      const key = coordKey(neighborCoord.q, neighborCoord.r);
      if (visited.has(key)) continue;
      visited.add(key);

      const tile = occupiedMap.get(key);
      if (!tile || tile.isMerged) continue;

      const matchIdx = needed.indexOf(tile.tileType as BasicTileType);
      if (matchIdx !== -1) {
        needed.splice(matchIdx, 1);
        consumed.push(tile);
        queue.push({ q: tile.q, r: tile.r });
        if (needed.length === 0) {
          return consumed;
        }
      }
    }
  }

  return null;
}

export function placeTileAndResolveMerges(
  grid: readonly IslandTileState[],
  input: {
    q: number;
    r: number;
    tileType: BasicTileType;
    userId: string;
    weekKey: string;
    userWeeklyPlacements: number;
  },
  recipes: readonly MergeRecipe[] = DEFAULT_RECIPES,
): IslandPlaceResult {
  const currentWellbeing = computeWellbeingScore(grid, recipes);
  const fail = (reason: string): IslandPlaceResult => ({
    ok: false,
    reason,
    nextGrid: [...grid],
    mergedLandmark: null,
    consumedCoords: [],
    unityHaloGranted: false,
    xpAwarded: 0,
    wellbeingScore: currentWellbeing,
  });

  if (!isValidIslandHex(input.q, input.r)) {
    return fail("OUT_OF_BOUNDS");
  }
  if (isCenterAltar(input.q, input.r)) {
    return fail("CENTER_ALTAR_RESERVED");
  }
  if (input.userWeeklyPlacements >= BALANCE.WEEKLY_TILE_PLACEMENTS_CAP) {
    return fail("WEEKLY_CAP_REACHED");
  }

  const occupiedMap = new Map<string, IslandTileState>();
  for (const tile of grid) {
    occupiedMap.set(coordKey(tile.q, tile.r), tile);
  }
  const targetKey = coordKey(input.q, input.r);
  if (occupiedMap.has(targetKey)) {
    return fail("HEX_OCCUPIED");
  }

  let matchedRecipe: MergeRecipe | null = null;
  let consumedTiles: IslandTileState[] = [];

  for (const recipe of recipes) {
    const match = findMatchingClusterForRecipe(
      { q: input.q, r: input.r },
      input.tileType,
      occupiedMap,
      recipe,
    );
    if (match) {
      matchedRecipe = recipe;
      consumedTiles = match;
      break;
    }
  }

  if (!matchedRecipe) {
    const placedTile: IslandTileState = {
      q: input.q,
      r: input.r,
      tileType: input.tileType,
      isMerged: false,
      contributorIds: [input.userId],
      isUnityHalo: false,
      weekKey: input.weekKey,
    };
    const nextGrid = [...grid, placedTile];
    return {
      ok: true,
      nextGrid,
      mergedLandmark: null,
      consumedCoords: [],
      unityHaloGranted: false,
      xpAwarded: 0,
      wellbeingScore: computeWellbeingScore(nextGrid, recipes),
    };
  }

  const consumedKeySet = new Set(consumedTiles.map((t) => coordKey(t.q, t.r)));
  const contributorSet = new Set<string>();
  for (const tile of consumedTiles) {
    for (const contributor of tile.contributorIds) {
      contributorSet.add(contributor);
    }
  }
  contributorSet.add(input.userId);

  const contributorIds = Array.from(contributorSet);
  const isUnityHalo = contributorIds.length >= 2;

  const mergedTile: IslandTileState = {
    q: input.q,
    r: input.r,
    tileType: matchedRecipe.id,
    isMerged: true,
    contributorIds,
    isUnityHalo,
    weekKey: input.weekKey,
  };

  const nextGrid = [
    ...grid.filter((tile) => !consumedKeySet.has(coordKey(tile.q, tile.r))),
    mergedTile,
  ];

  return {
    ok: true,
    nextGrid,
    mergedLandmark: matchedRecipe.id,
    consumedCoords: consumedTiles.map((t) => ({ q: t.q, r: t.r })),
    unityHaloGranted: isUnityHalo,
    xpAwarded: matchedRecipe.xpReward,
    wellbeingScore: computeWellbeingScore(nextGrid, recipes),
  };
}

export function getMergeSilhouetteHints(
  grid: readonly IslandTileState[],
  tileInHand?: BasicTileType | null,
  recipes: readonly MergeRecipe[] = DEFAULT_RECIPES,
): MergeHint[] {
  const occupiedMap = new Map<string, IslandTileState>();
  for (const tile of grid) {
    occupiedMap.set(coordKey(tile.q, tile.r), tile);
  }

  const hints: MergeHint[] = [];
  const seen = new Set<string>();

  for (const coord of allValidIslandCoords()) {
    if (isCenterAltar(coord.q, coord.r)) continue;
    if (occupiedMap.has(coordKey(coord.q, coord.r))) continue;

    const neighborBasicTypes: BasicTileType[] = [];
    for (const neighborCoord of getHexNeighbors(coord.q, coord.r)) {
      const neighbor = occupiedMap.get(coordKey(neighborCoord.q, neighborCoord.r));
      if (neighbor && !neighbor.isMerged) {
        neighborBasicTypes.push(neighbor.tileType as BasicTileType);
      }
    }
    if (neighborBasicTypes.length === 0) continue;

    for (const recipe of recipes) {
      if (recipe.ingredients.length !== 2) continue;
      const first = recipe.ingredients[0];
      const second = recipe.ingredients[1];
      if (!first || !second) continue;

      const candidatePairs: Array<{ present: BasicTileType; missing: BasicTileType }> = [
        { present: first, missing: second },
        { present: second, missing: first },
      ];

      for (const pair of candidatePairs) {
        if (!neighborBasicTypes.includes(pair.present)) continue;
        if (tileInHand && pair.missing !== tileInHand) continue;

        const hintKey = `${coord.q},${coord.r}:${recipe.id}:${pair.missing}`;
        if (seen.has(hintKey)) continue;
        seen.add(hintKey);

        hints.push({
          q: coord.q,
          r: coord.r,
          targetLandmark: recipe.id,
          missingTile: pair.missing,
        });
      }
    }
  }

  return hints;
}
