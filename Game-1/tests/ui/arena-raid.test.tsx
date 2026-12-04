// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TurnRelicBanner } from "@/components/battle/TurnRelicBanner";
import { PostMatchStudyList } from "@/components/battle/PostMatchStudyList";
import { ProjectorClient } from "@/components/battle/ProjectorClient";
import { RaidClient, type SerializableRaidSnapshot } from "@/components/battle/RaidClient";
import { ArenaLobbyClient } from "@/components/battle/ArenaLobbyClient";
import ESV from "@/content/bible-packs/ESV.json";
import type { BiblePack } from "@/domain/shared/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/arena",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
});

const raidSnapshot = (over: Partial<SerializableRaidSnapshot["raid"]> = {}): SerializableRaidSnapshot => ({
  raid: {
    id: "raid-1",
    churchId: "church-1",
    bossId: "goliath_of_doubt",
    maxHp: 0,
    currentHp: 0,
    currentRound: 1,
    roundDeadlineAt: null,
    status: "LOBBY",
    roomCode: "7R65U9",
    createdAt: "2026-12-06T01:40:00.000Z",
    ...over,
  },
  participantCount: 0,
  participants: [],
  currentQuestion: null,
  sanctuaryWindow: { status: "SANCTUARY_OPEN", activeLabel: null, nextOpenAtUtc: null },
});

describe("TurnRelicBanner award label", () => {
  const base = { relicId: "oil_lamp" as const, locale: "en" as const };

  it("says You / Opponent relative to the viewer, not raw P1/P2", () => {
    const { rerender } = render(<TurnRelicBanner {...base} awardedTo="P1" actorSide="P1" />);
    expect(screen.getByText("You")).toBeTruthy();
    rerender(<TurnRelicBanner {...base} awardedTo="P2" actorSide="P1" />);
    expect(screen.getByText("Opponent")).toBeTruthy();
    expect(screen.queryByText("P2")).toBeNull();
  });

  it("shows both on a tie blessing and nothing when unawarded", () => {
    const { rerender } = render(<TurnRelicBanner {...base} awardedTo="TIE_BLESSING" actorSide="P1" />);
    expect(screen.getByText("Both of you")).toBeTruthy();
    rerender(<TurnRelicBanner {...base} awardedTo="NONE" actorSide="P1" />);
    expect(screen.queryByText("Both of you")).toBeNull();
  });
});

describe("PostMatchStudyList summary", () => {
  it("shows total boss damage when provided and keeps references as exact text", () => {
    render(
      <PostMatchStudyList
        winnerSide="P1"
        actorSide="P1"
        missedRefs={[{ bookId: "PSA", chapter: 139, verseStart: 14 }]}
        biblePack={ESV as BiblePack}
        locale="en"
        totalBossDamage={18}
      />,
    );
    expect(screen.getByText("18")).toBeTruthy();
    expect(screen.getByText("Psalms 139:14")).toBeTruthy();
  });
});

describe("ProjectorClient", () => {
  it("shows the localized boss name and no 0/0 HP while the lobby is empty", () => {
    render(<ProjectorClient raidId="raid-1" projectorToken="t" initialSnapshot={raidSnapshot()} />);
    expect(screen.getByText("Sunday Live Boss Raid")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ยักษ์แห่งความสงสัย");
    expect(screen.queryByText(/0 \/ 0 HP/)).toBeNull();
  });

  it("shows HP and a round countdown during an active round", () => {
    render(
      <ProjectorClient
        raidId="raid-1"
        projectorToken="t"
        initialSnapshot={raidSnapshot({
          status: "ACTIVE",
          maxHp: 150,
          currentHp: 120,
          roundDeadlineAt: new Date(Date.now() + 12_000).toISOString(),
        })}
      />,
    );
    expect(screen.getByText("120 / 150 HP")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toMatch(/^\d+s$/);
  });
});

describe("RaidClient lobby", () => {
  const props = {
    userId: "u1",
    initialLocale: "en" as const,
    initialBibleVersion: "ESV" as const,
    initialLampOil: 3,
    hasSwordCarrier: false,
    initialJoined: false,
  };

  it("does not render a scary 0/0 HP badge before anyone has joined", () => {
    render(<RaidClient {...props} initialSnapshot={raidSnapshot()} />);
    expect(screen.queryByText(/0\/0 HP/)).toBeNull();
    expect(screen.getByText(/Boss HP is set once players join/)).toBeTruthy();
    expect(screen.getByText(/Costs no Lamp Oil/)).toBeTruthy();
  });

  it("shows HP exactly once after the boss has HP", () => {
    render(
      <RaidClient
        {...props}
        initialJoined
        initialSnapshot={raidSnapshot({ status: "ACTIVE", maxHp: 150, currentHp: 150 })}
      />,
    );
    expect(screen.getAllByText(/150\/150 HP/)).toHaveLength(1);
  });
});

describe("ArenaLobbyClient", () => {
  const props = {
    initialLocale: "en" as const,
    initialBibleVersion: "ESV" as const,
    hasSwordCarrier: false,
    windowStatus: "AT_HOME" as const,
    activeRaids: [
      { id: "r1", bossId: "goliath_of_doubt", currentHp: 0, maxHp: 0, status: "LOBBY", roomCode: "ABC123" },
    ],
  };

  it("labels the room-code input and shows a localized boss name in raid list", () => {
    render(<ArenaLobbyClient {...props} initialLampOil={3} />);
    expect(screen.getByLabelText("Join a friend's 1v1 room")).toBeTruthy();
    expect(screen.getByText(/Goliath of Doubt · Room/)).toBeTruthy();
    expect(screen.getByText("Waiting")).toBeTruthy();
  });

  it("explains that sparring is still free when Lamp Oil is used up", () => {
    render(<ArenaLobbyClient {...props} initialLampOil={0} />);
    expect(screen.getByText(/Friendly Sparring is still free/)).toBeTruthy();
  });

  it("does not show the out-of-oil notice while oil remains", () => {
    render(<ArenaLobbyClient {...props} initialLampOil={2} />);
    expect(screen.queryByText(/Friendly Sparring is still free/)).toBeNull();
  });
});
