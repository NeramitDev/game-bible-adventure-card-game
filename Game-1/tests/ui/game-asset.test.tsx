// @vitest-environment jsdom
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { GameAsset } from "@/components/shared/GameAsset";
import { buildAssetManifest } from "../../scripts/build-asset-manifest";
import { BALANCE } from "@/content/balance";

afterEach(() => {
  cleanup();
});

describe("<GameAsset> & build-time asset manifest", () => {
  it("renders <img className='object-contain'> without inline SVG when manifest entry exists", () => {
    const { container } = render(
      <GameAsset
        slot="cards"
        id="david"
        variant="base"
        alt="David card art"
        manifestOverride={{
          "cards/david-base": "/assets/custom/cards/david-base.svg",
        }}
      />,
    );

    const img = screen.getByRole("img", { name: "David card art" });
    expect(img.getAttribute("src")).toBe("/assets/custom/cards/david-base.svg");
    expect(img.className).toContain("object-contain");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("renders clean SVG fallback placeholders across all 6 asset slots when manifest entry is absent", () => {
    const cases = [
      { slot: "heroes" as const, id: "worshipper", variant: "base" },
      { slot: "cards" as const, id: "esther", variant: "2a" },
      { slot: "bosses" as const, id: "goliath_of_doubt", variant: "base" },
      { slot: "tiles" as const, id: "upper_room", variant: "base" },
      { slot: "mascots" as const, id: "chai_beaver", variant: "sleep" },
      { slot: "relics" as const, id: "shield_of_faith", variant: "base" },
    ];

    for (const c of cases) {
      const { container, unmount } = render(
        <GameAsset
          slot={c.slot}
          id={c.id}
          variant={c.variant}
          alt={`${c.slot}-${c.id}`}
          manifestOverride={{}}
        />,
      );
      const svg = container.querySelector("svg");
      expect(svg).not.toBeNull();
      expect(screen.getByRole("img", { name: `${c.slot}-${c.id}` })).toBeTruthy();
      expect(container.querySelector("img")).toBeNull();
      unmount();
    }
  });

  it("enforces svg > webp > png priority and fails build if any custom asset exceeds 60KB", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "ba-assets-"));
    try {
      const customDir = join(tempRoot, "custom");
      const outFile = join(tempRoot, "asset-manifest.json");
      mkdirSync(join(customDir, "cards"), { recursive: true });
      mkdirSync(join(customDir, "relics"), { recursive: true });

      writeFileSync(join(customDir, "cards", "david-base.png"), Buffer.from("png"));
      writeFileSync(join(customDir, "cards", "david-base.svg"), "<svg/>");
      writeFileSync(join(customDir, "relics", "oil_lamp-base.webp"), Buffer.from("webp"));

      const manifest = buildAssetManifest({ customDir, outFile });
      expect(manifest["cards/david-base"]).toBe("/assets/custom/cards/david-base.svg");
      expect(manifest["relics/oil_lamp-base"]).toBe(
        "/assets/custom/relics/oil_lamp-base.webp",
      );

      const written = JSON.parse(readFileSync(outFile, "utf8")) as Record<string, string>;
      expect(written["cards/david-base"]).toBe("/assets/custom/cards/david-base.svg");

      // Oversized custom asset (> 60KB) must throw
      const oversized = Buffer.alloc(BALANCE.MAX_CUSTOM_ASSET_BYTES + 1, 0x41);
      writeFileSync(join(customDir, "cards", "bloated-base.svg"), oversized);
      expect(() => buildAssetManifest({ customDir, outFile })).toThrow(/exceeds/i);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
