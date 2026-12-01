// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomeHubClient, type HomeHubClientProps } from "@/components/island/HomeHubClient";
import { CipherClient } from "@/components/cipher/CipherClient";
import { getMergeSilhouetteHints } from "@/domain/island/engine";
import type { IslandTileState } from "@/domain/shared/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const SEED_TILES: IslandTileState[] = [
  {
    q: 1,
    r: 0,
    tileType: "prayer_tent",
    isMerged: false,
    contributorIds: ["u1"],
    isUnityHalo: false,
    weekKey: "2026-W49",
  },
];

function buildHubProps(
  overrides?: Partial<HomeHubClientProps> & {
    windowStatus?: "AT_HOME" | "SANCTUARY_OPEN" | "WORSHIP_LOCK";
  },
): HomeHubClientProps {
  const status = overrides?.windowStatus ?? "AT_HOME";
  return {
    initialLocale: "th",
    initialBibleVersion: "TH1971",
    initialLampOil: overrides?.initialLampOil ?? 2,
    hasSwordCarrier: false,
    role: "YOUTH",
    initialSnapshot: {
      islandId: "isl-1",
      churchId: "ch-1",
      weekKey: "2026-W49",
      wellbeingScore: 3,
      xp: 0,
      tiles: SEED_TILES,
      mergeHints: getMergeSilhouetteHints(SEED_TILES, null),
      userWeeklyPlacementsUsed: 0,
      userWeeklyPlacementsRemaining: 2,
      isSabbathRest: (overrides?.initialLampOil ?? 2) === 0,
      sanctuaryWindow: {
        status,
        activeLabel: null,
        nextOpenAtUtc: null,
      },
    },
    ...overrides,
  };
}

describe("Task 10B UI Hub: 37-Hex Island, WORSHIP_LOCK, Sabbath Rest & Daily Cipher", () => {
  beforeEach(() => {
    window.localStorage.setItem("ba_tutorial_dismissed_v1", "1");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows 37-hex Silhouette Hint for selected tile, previews MergeSilhouetteTooltip, and submits POST /api/island/place", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/island/place") {
        return new Response(
          JSON.stringify({
            snapshot: {
              ...buildHubProps().initialSnapshot,
              wellbeingScore: 15,
              xp: 50,
              userWeeklyPlacementsUsed: 1,
              userWeeklyPlacementsRemaining: 1,
              tiles: [
                {
                  q: 1,
                  r: -1,
                  tileType: "upper_room",
                  isMerged: true,
                  contributorIds: ["u1", "u2"],
                  isUnityHalo: true,
                  weekKey: "2026-W49",
                },
              ],
              mergeHints: [],
            },
            placement: {
              q: 1,
              r: -1,
              tileType: "worship_camp",
              mergedLandmark: "upper_room",
              consumedCoords: [{ q: 1, r: 0 }],
              unityHaloGranted: true,
              xpAwarded: 50,
              wellbeingScore: 15,
            },
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<HomeHubClient {...buildHubProps()} />);

    // Select worship_camp tile in hand
    const worshipCampBtn = screen.getByRole("button", { name: /worship_camp|ค่ายนมัสการ|Worship Camp/i });
    fireEvent.click(worshipCampBtn);

    // Adjacent hex (1, -1) shows upper_room merge silhouette hint
    const targetHex = screen.getByTestId("hex-1--1");
    expect(targetHex.getAttribute("data-merge-hint")).toBe("upper_room");

    fireEvent.click(targetHex);

    // MergeSilhouetteTooltip shows target landmark preview
    expect(screen.getByText(/ห้องชั้นบน|Upper Room/i)).toBeDefined();

    // Confirm place triggers POST /api/island/place
    const placeBtn = screen.getByRole("button", { name: /วางไทล์|Place Tile/i });
    fireEvent.click(placeBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/island/place",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ q: 1, r: -1, tileType: "worship_camp" }),
        }),
      );
    });
  });

  it("blocks interactive Island map & placement actions when WORSHIP_LOCK is active", () => {
    render(<HomeHubClient {...buildHubProps({ windowStatus: "WORSHIP_LOCK" })} />);

    expect(screen.getByRole("status")).toBeDefined();
    expect(screen.queryByTestId("hex-1--1")).toBeNull();
    expect(screen.queryByRole("button", { name: /วางไทล์|Place Tile/i })).toBeNull();
  });

  it("opens 0-Oil Sabbath Rest modal and shows sleeping MascotBuilders", () => {
    render(<HomeHubClient {...buildHubProps({ initialLampOil: 0 })} />);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(screen.getAllByText(/Zzz/i).length).toBeGreaterThanOrEqual(1);
  });

  it("renders untimed Daily Cipher with formatted reference and submits POST /api/cipher/today", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          dayKey: "2026-12-01",
          isCorrect: true,
          correctIndex: 0,
          scriptureRefFormatted: "1 ซามูเอล 17:45-47",
          shardsAwarded: 2,
          nextAwakeningShards: 2,
          basicTileGranted: "word_scroll",
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CipherClient
        initialLocale="th"
        initialBibleVersion="TH1971"
        initialLampOil={3}
        hasSwordCarrier={false}
        initialAwakeningShards={0}
        initialCipherState={{
          ok: true,
          dayKey: "2026-12-01",
          alreadyCompleted: false,
          sanctuaryWindow: { status: "AT_HOME", activeLabel: null, nextOpenAtUtc: null },
          cipher: {
            id: "q-cipher-1",
            format: "MCQ_4",
            prompt: "ดาวิดเผชิญหน้าโกลิอัทด้วยความมั่นใจในสิ่งใด?",
            options: ["พระนามพระเจ้า", "ดาบเหล็ก", "โล่ทองสัมฤทธิ์", "รถม้าศึก"],
            scriptureRef: { bookId: "1SA", chapter: 17, verseStart: 45, verseEnd: 47 },
            scriptureRefFormatted: "1 ซามูเอล 17:45-47",
          },
        }}
      />,
    );

    expect(screen.getByText("1 ซามูเอล 17:45-47")).toBeDefined();
    // Untimed: no timer bar
    expect(screen.queryByRole("timer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "พระนามพระเจ้า" }));
    fireEvent.click(screen.getByRole("button", { name: /ส่งคำตอบ|Submit/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cipher/today",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ choiceIndex: 0 }),
        }),
      );
    });

    expect(screen.getByText(/\+2/)).toBeDefined();
  });
});
