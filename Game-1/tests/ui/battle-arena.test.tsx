// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CardView } from "@/components/battle/CardView";
import { QuizClashPanel } from "@/components/battle/QuizClashPanel";
import { PostMatchStudyList } from "@/components/battle/PostMatchStudyList";
import ProjectorPage from "@/app/projector/[raidId]/page";
import TH1971 from "@/content/bible-packs/TH1971.json";
import ESV from "@/content/bible-packs/ESV.json";
import type { BiblePack } from "@/domain/shared/types";

vi.mock("@/server/services/raid", () => ({
  verifyRaidProjectorToken: vi.fn(async () => ({ ok: false })),
  getRaidSnapshot: vi.fn(async () => null),
}));

afterEach(() => {
  cleanup();
});

describe("Task 11 UI Combat: CardView, QuizClashPanel, PostMatchStudyList & Projector Guard", () => {
  it("renders generic 2:3 CardView TCG anatomy with BiblePack ref and zero full verse text", () => {
    const { container } = render(
      <CardView
        cardId="david"
        isAwakened={true}
        biblePack={TH1971 as BiblePack}
        locale="th"
        canPlay={true}
        onPlay={vi.fn()}
      />,
    );

    const cardEl = container.querySelector("article, button");
    expect(cardEl?.className).toContain("aspect-[2/3]");
    expect(screen.getByText(/ดาวิด/)).toBeDefined();
    expect(screen.getByText("Battlecry")).toBeDefined();
    expect(screen.getByText("1 ซามูเอล 17:45-50")).toBeDefined();
  });

  it("renders server-masked ELIMINATE_TWO disabled choices cleanly without exposing answers", () => {
    const onAnswer = vi.fn();
    render(
      <QuizClashPanel
        combo={2}
        locale="th"
        onAnswer={onAnswer}
        question={{
          id: "q-1",
          format: "MCQ_4",
          prompt: "ข้อใดกล่าวถึงความกล้าหาญของดาเนียล?",
          options: ["อธิษฐานวันละ 3 ครั้ง", "หนีออกนอกเมือง", "ยอมก้มกราบรูปปั้น", "ซ่อนตัวในถ้ำ"],
          maskedIndices: [1, 3],
          bookChapterHint: "ดาเนียล 6",
          activeBuffs: ["ELIMINATE_TWO", "REVEAL_SCRIPTURE_HINT"],
          issuedAtMs: Date.now(),
          deadlineAtMs: Date.now() + 15_000,
        }}
      />,
    );

    expect(screen.getByText("ดาเนียล 6")).toBeDefined();

    const opt0 = screen.getByRole("button", { name: "อธิษฐานวันละ 3 ครั้ง" }) as HTMLButtonElement;
    const opt1 = screen.getByRole("button", { name: "หนีออกนอกเมือง" }) as HTMLButtonElement;
    const opt3 = screen.getByRole("button", { name: "ซ่อนตัวในถ้ำ" }) as HTMLButtonElement;

    expect(opt0.disabled).toBe(false);
    expect(opt1.disabled).toBe(true);
    expect(opt1.className).toContain("line-through");
    expect(opt3.disabled).toBe(true);
    expect(opt3.className).toContain("line-through");

    fireEvent.click(opt1);
    expect(onAnswer).not.toHaveBeenCalled();

    fireEvent.click(opt0);
    expect(onAnswer).toHaveBeenCalledWith(0);
  });

  it("disables options and invokes onTimeout once when the quiz timer expires", async () => {
    vi.useFakeTimers();
    const onAnswer = vi.fn();
    const onTimeout = vi.fn();
    const now = Date.now();
    try {
      render(
        <QuizClashPanel
          combo={0}
          locale="en"
          onAnswer={onAnswer}
          onTimeout={onTimeout}
          question={{
            id: "q-timeout",
            format: "TRUE_FALSE",
            prompt: "Timeout test question",
            options: ["True", "False"],
            maskedIndices: [],
            bookChapterHint: null,
            activeBuffs: [],
            issuedAtMs: now - 10_000,
            deadlineAtMs: now - 500,
          }}
        />,
      );

      const trueBtn = screen.getByRole("button", { name: "True" }) as HTMLButtonElement;
      expect(trueBtn.disabled).toBe(true);
      expect(onTimeout).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1000);
      expect(onTimeout).toHaveBeenCalledTimes(1);
      fireEvent.click(trueBtn);
      expect(onAnswer).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("formats missed Scripture references in PostMatchStudyList using active BiblePack", () => {
    const { rerender } = render(
      <PostMatchStudyList
        winnerSide="P1"
        actorSide="P1"
        missedRefs={[{ bookId: "PSA", chapter: 139, verseStart: 14 }]}
        biblePack={TH1971 as BiblePack}
        locale="th"
      />,
    );
    expect(screen.getByText("สดุดี 139:14")).toBeDefined();

    rerender(
      <PostMatchStudyList
        winnerSide="P1"
        actorSide="P1"
        missedRefs={[{ bookId: "PSA", chapter: 139, verseStart: 14 }]}
        biblePack={ESV as BiblePack}
        locale="en"
      />,
    );
    expect(screen.getByText("Psalms 139:14")).toBeDefined();
  });

  it("rejects /projector/[raidId] requests missing a valid projectorToken", async () => {
    const jsx = await ProjectorPage({
      params: Promise.resolve({ raidId: "raid-1" }),
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByTestId("projector-unauthorized")).toBeDefined();
  });

  it("displays discounted effectiveCost badge and accessible label on CardView", () => {
    render(
      <CardView
        cardId="david"
        effectiveCost={0}
        biblePack={ESV as BiblePack}
        locale="en"
        canPlay={true}
      />,
    );

    const badge = screen.getByRole("img", { name: /Discounted mana cost 0/i });
    expect(badge.textContent).toBe("0");
  });

  it("announces 5 seconds remaining for screen readers in QuizClashPanel", () => {
    vi.useFakeTimers();
    const now = Date.now();
    try {
      render(
        <QuizClashPanel
          combo={1}
          locale="en"
          onAnswer={vi.fn()}
          question={{
            id: "q-low-sr",
            format: "TRUE_FALSE",
            prompt: "Low time sr-only announcement",
            options: ["True", "False"],
            maskedIndices: [],
            bookChapterHint: null,
            activeBuffs: [],
            issuedAtMs: now - 10_000,
            deadlineAtMs: now + 5_000,
          }}
        />,
      );

      expect(screen.getByText("5 seconds remaining")).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
