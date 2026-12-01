import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { BALANCE } from "@/content/balance";

const SLOTS = ["heroes", "cards", "bosses", "tiles", "mascots", "relics"] as const;
const EXT_PRIORITY: Record<string, number> = {
  ".svg": 3,
  ".webp": 2,
  ".png": 1,
};

export interface BuildAssetManifestOptions {
  customDir?: string;
  outFile?: string;
  maxBytes?: number;
}

export function buildAssetManifest(
  options: BuildAssetManifestOptions = {},
): Record<string, string> {
  const customDir = options.customDir ?? resolve("public/assets/custom");
  const outFile = options.outFile ?? resolve("src/content/asset-manifest.json");
  const maxBytes = options.maxBytes ?? BALANCE.MAX_CUSTOM_ASSET_BYTES;

  const picked = new Map<string, { url: string; priority: number }>();

  for (const slot of SLOTS) {
    const slotDir = join(customDir, slot);
    if (!existsSync(slotDir)) continue;

    for (const fileName of readdirSync(slotDir)) {
      const fullPath = join(slotDir, fileName);
      const stat = statSync(fullPath);
      if (!stat.isFile()) continue;

      const ext = extname(fileName).toLowerCase();
      const priority = EXT_PRIORITY[ext];
      if (!priority) continue;

      if (stat.size > maxBytes) {
        throw new Error(
          `Custom asset "${slot}/${fileName}" (${stat.size} bytes) exceeds ${maxBytes}-byte limit (60KB). Optimize or remove embedded rasters.`,
        );
      }

      const stem = fileName.slice(0, fileName.length - ext.length);
      const key = `${slot}/${stem}`;
      const existing = picked.get(key);
      if (!existing || priority > existing.priority) {
        picked.set(key, {
          url: `/assets/custom/${slot}/${fileName}`,
          priority,
        });
      }
    }
  }

  const manifest: Record<string, string> = {};
  for (const key of Array.from(picked.keys()).sort()) {
    const entry = picked.get(key);
    if (entry) {
      manifest[key] = entry.url;
    }
  }

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

const isCli =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]).toLowerCase() ===
    resolve("scripts/build-asset-manifest.ts").toLowerCase();

if (isCli) {
  const manifest = buildAssetManifest();
  console.log(
    `Generated src/content/asset-manifest.json (${Object.keys(manifest).length} custom asset overrides)`,
  );
}
