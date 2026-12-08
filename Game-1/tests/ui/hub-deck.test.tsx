// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HomeHubClient, type HomeHubClientProps } from "@/components/island/HomeHubClient";
import { HexIslandMap } from "@/components/island/HexIslandMap";
import { DeckClient } from "@/components/deck/DeckClient";
import { tileName } from "@/components/island/tile-labels";
import { getMergeSilhouetteHints } from "@/domain/island/engine";
import TH1971 from "@/content/bible-packs/TH1971.json";
import type { BiblePack, IslandTileState } from "@/domain/shared/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  window.localStorage.setItem("ba_tutorial_dismissed_v1", "1");
});
afterEach(() => {
  cleanup();
});

const TILES: IslandTileState[] = [
  { q: 1, r: 0, tileType: "prayer_tent", isMerged: false, contributorIds: ["u1"], isUnityHalo: false, weekKey: "2026-W49" },
  { q: -1, r: 0, tileType: "upper_room", isMerged: true, contributorIds: ["u1", "u2"], isUnityHalo: true, weekKey: "2026-W49" },
];

describe("tileName", () => {
  it("returns localized names for basic tiles and merged landmarks, falling back to the id", () => {
    expect(tileName("prayer_tent", "th")).toBe("เต็นท์อธิษฐาน");
    expect(tileName("upper_room", "en")).toBe("Upper Room");
    expect(tileName("mystery", "en")).toBe("mystery");
  });
});

describe("HexIslandMap", () => {
  const map = (locale: "th" | "en") => (
    <HexIslandMap
      tiles={TILES}
      mergeHints={getMergeSilhouetteHints(TILES, "worship_camp")}
      tileInHand="worship_camp"
      selectedCoord={null}
      onSelectHex={() => {}}
      locale={locale}
    />
  );

  it("labels cells in the active language, not raw tile ids", () => {
    render(map("th"));
    expect(screen.getByTestId("hex-1-0").getAttribute("aria-label")).toContain("เต็นท์อธิษฐาน");
    expect(screen.getByTestId("hex--1-0").getAttribute("aria-label")).toContain("ห้องชั้นบน");
    expect(screen.getByTestId("hex-1-0").getAttribute("aria-label")).not.toContain("prayer_tent");
  });

  it("does not print axial coordinates inside empty hexes", () => {
    const { container } = render(map("en"));
    const texts = Array.from(container.querySelectorAll("svg text")).map((t) => t.textContent);
    expect(texts.some((t) => /^-?\d+,-?\d+$/.test(t ?? ""))).toBe(false);
  });

  it("draws with design tokens instead of hard-coded hex colours", () => {
    const { container } = render(map("en"));
    const fills = Array.from(container.querySelectorAll("polygon")).map((p) => p.getAttribute("fill"));
    expect(fills.some((f) => f?.startsWith("#"))).toBe(false);
    expect(fills.some((f) => f?.startsWith("var(--color-"))).toBe(true);
  });

  it("pulses the Unity Halo ring and explains the symbols in a legend", () => {
    const { container } = render(map("en"));
    expect(container.querySelectorAll("polygon.halo-pulse")).toHaveLength(1);
    expect(screen.getByText(/Placing here can merge/)).toBeTruthy();
  });

  it("marks the selected hex as pressed for assistive tech", () => {
    render(
      <HexIslandMap
        tiles={TILES}
        mergeHints={[]}
        tileInHand="prayer_tent"
        selectedCoord={{ q: 2, r: 0 }}
        onSelectHex={() => {}}
        locale="en"
      />,
    );
    expect(screen.getByTestId("hex-2-0").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("hex-0-1").getAttribute("aria-pressed")).toBe("false");
  });

  it("exposes the 36 interactive hex buttons via role=group on the SVG map", () => {
    const { container } = render(map("en"));
    expect(container.querySelector("svg")?.getAttribute("role")).toBe("group");
    expect(screen.getAllByRole("button")).toHaveLength(36);
  });
});

describe("HomeHubClient placement panel", () => {
  const props = (remaining: number): HomeHubClientProps => ({
    initialLocale: "th",
    initialBibleVersion: "TH1971",
    initialLampOil: 2,
    hasSwordCarrier: false,
    role: "YOUTH",
    initialSnapshot: {
      islandId: "isl-1",
      churchId: "ch-1",
      weekKey: "2026-W49",
      wellbeingScore: 40,
      xp: 10,
      tiles: TILES,
      mergeHints: [],
      userWeeklyPlacementsUsed: 2 - remaining,
      userWeeklyPlacementsRemaining: remaining,
      isSabbathRest: false,
      sanctuaryWindow: { status: "AT_HOME", activeLabel: null, nextOpenAtUtc: null },
    },
  });

  it("shows the localized tile name in the place prompt, not the raw id", () => {
    render(<HomeHubClient {...props(2)} />);
    fireEvent.click(screen.getByTestId("hex-2-0"));
    expect(screen.getByText(/วาง เต็นท์อธิษฐาน ที่ช่อง \(2, 0\)/)).toBeTruthy();
    expect(screen.queryByText(/prayer_tent/)).toBeNull();
  });

  it("disables placing and says why once the weekly limit is used", () => {
    render(<HomeHubClient {...props(0)} />);
    fireEvent.click(screen.getByTestId("hex-2-0"));
    expect((screen.getByRole("button", { name: "วางไทล์" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/วางครบ 2 ชิ้นแล้ว/)).toBeTruthy();
  });

  it("explains when the tapped hex is already built on", () => {
    render(<HomeHubClient {...props(2)} />);
    fireEvent.click(screen.getByTestId("hex-1-0"));
    expect(screen.getByText(/มี เต็นท์อธิษฐาน อยู่แล้ว/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "วางไทล์" })).toBeNull();
  });

  it("exposes island wellbeing as a progressbar", () => {
    render(<HomeHubClient {...props(2)} />);
    expect(screen.getByRole("progressbar", { name: "ความสุขเกาะ" }).getAttribute("aria-valuenow")).toBe("40");
  });
});

describe("DeckClient", () => {
  const deck = (shards: number, deckIds: string[]) => (
    <DeckClient
      initialLocale="th"
      initialBibleVersion="TH1971"
      initialPack={TH1971 as BiblePack}
      initialLampOil={3}
      hasSwordCarrier={false}
      windowStatus="AT_HOME"
      initialShards={shards}
      initialDeckIds={deckIds as never}
      initialOwnedCards={
        [
          { cardId: "david", isAwakened: false, deckSlot: null },
          { cardId: "esther", isAwakened: false, deckSlot: null },
        ] as never
      }
    />
  );

  it("shows deck progress and tells the player how many more cards to pick", () => {
    render(deck(0, ["david", "esther"]));
    expect(screen.getByRole("img", { name: "เลือกแล้ว 2 จาก 8 ใบ" })).toBeTruthy();
    expect(screen.getByText("เลือกอีก 6 ใบ")).toBeTruthy();
    expect((screen.getByRole("button", { name: "บันทึกเด็ค 8 ใบ" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("explains why Awaken is disabled when Shards are short", () => {
    render(deck(3, []));
    expect(screen.getAllByText("ต้องมี Shards 10").length).toBeGreaterThanOrEqual(1);
  });

  it("uses touch-friendly 48px buttons on owned cards", () => {
    render(deck(10, []));
    const add = screen.getAllByRole("button", { name: "ใส่เข้าเด็ค" })[0]!;
    expect(add.className).toContain("min-h-[48px]");
  });
});
