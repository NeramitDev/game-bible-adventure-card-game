// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LeaderDashboardClient } from "@/components/leader/LeaderDashboardClient";

afterEach(() => {
  cleanup();
});

const props = (over: Partial<Parameters<typeof LeaderDashboardClient>[0]> = {}) => ({
  churchName: "Grace Church",
  inviteCode: "GRACE1",
  rotatingPin: "123456",
  initialOverrideMode: "FORCE_OPEN" as const,
  initialWindowStatus: "SANCTUARY_OPEN" as const,
  initialSchedules: [
    {
      id: "s1",
      dayOfWeek: 0,
      startTime: "09:45",
      endTime: "11:30",
      windowMode: "WORSHIP_LOCK" as const,
      labelI18n: { th: "ช่วงนมัสการ", en: "Worship Lock" },
    },
  ],
  initialWeekKey: "2026-W49",
  initialCards: [],
  initialYouth: [{ id: "y1", displayName: "Ploy", swordCarrierUntil: null }],
  initialPendingQuestions: [],
  initialTelemetry: {
    activeYouthCount: 1,
    todayCheckins: 0,
    pendingQuestionsCount: 0,
    approvedQuestionsCount: 3,
    islandWellbeingScore: 40,
    islandXp: 5,
  },
  ...over,
});

describe("LeaderDashboardClient", () => {
  it("names the weekday in schedules instead of a bare day number", () => {
    render(<LeaderDashboardClient {...props()} />);
    expect(screen.getByText(/อาทิตย์ \/ Sunday/, { selector: "span" })).toBeTruthy();
    expect(screen.queryByText(/Day 0/)).toBeNull();
  });

  it("labels schedule fields and uses time inputs", () => {
    render(<LeaderDashboardClient {...props()} />);
    expect((screen.getByLabelText("Start (24h)") as HTMLInputElement).type).toBe("time");
    expect(screen.getByLabelText("Day of week")).toBeTruthy();
  });

  it("does not prefill a known PIN in the reset form", () => {
    render(<LeaderDashboardClient {...props()} />);
    expect((screen.getByLabelText("New 6-digit PIN") as HTMLInputElement).value).toBe("");
  });

  it("marks the active override mode as pressed and keeps e2e button names", () => {
    render(<LeaderDashboardClient {...props()} />);
    expect(screen.getByRole("button", { name: "Force SANCTUARY_OPEN" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "1-Tap WORSHIP_LOCK" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("gives the delete button a descriptive accessible name", () => {
    render(<LeaderDashboardClient {...props()} />);
    expect(screen.getByRole("button", { name: /Delete schedule อาทิตย์/ })).toBeTruthy();
  });

  it("shows empty states", () => {
    render(<LeaderDashboardClient {...props({ initialSchedules: [], initialYouth: [] })} />);
    expect(screen.getByText(/No schedule rules yet/)).toBeTruthy();
    expect(screen.getByText(/No youth have joined yet/)).toBeTruthy();
  });

  it("requires confirmation dialogs for PIN Reset and Schedule Delete, and shows Reject + options in pending questions", () => {
    render(
      <LeaderDashboardClient
        {...props({
          initialPendingQuestions: [
            {
              id: "pq-1",
              format: "TRUE_FALSE",
              promptTh: "พระเจ้าทรงเลี้ยงดูประชากร",
              promptEn: "God provides for His people",
              optionsI18n: [
                { th: "จริง", en: "True" },
                { th: "เท็จ", en: "False" },
              ],
              correctIndex: 0,
              bookId: "PSA",
              chapter: 23,
              verseStart: 1,
            },
          ],
        })}
      />,
    );

    expect(screen.getByLabelText("Raid Boss")).toBeTruthy();
    expect(screen.getByText(/\[✓\] จริง/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reject" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Delete schedule อาทิตย์/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.change(screen.getByLabelText("New 6-digit PIN"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset PIN" }));
    expect(screen.getByRole("dialog").textContent).toContain("Ploy");
  });
});
