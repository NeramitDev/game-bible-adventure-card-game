// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CardView } from "@/components/battle/CardView";
import { HeroPortrait } from "@/components/battle/HeroPortrait";
import { QuizClashPanel } from "@/components/battle/QuizClashPanel";
import { QuizResultStrip } from "@/components/battle/QuizResultStrip";
import TH1971 from "@/content/bible-packs/TH1971.json";
import type { BiblePack, ClientQuestionPayload, QuizGradeResult } from "@/domain/shared/types";

let reduced = false;
vi.mock("framer-motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("framer-motion")>();
  return { ...actual, useReducedMotion: () => reduced };
});

afterEach(() => {
  cleanup();
  reduced = false;
});

const question = (deadlineInMs: number): ClientQuestionPayload => ({
  id: "q-1",
  format: "MCQ_4",
  prompt: "ข้อใดถูกต้อง?",
  options: ["ตัวเลือกหนึ่ง", "ตัวเลือกสอง", "ตัวเลือกสาม", "ตัวเลือกสี่"],
  maskedIndices: [],
  bookChapterHint: null,
  activeBuffs: [],
  issuedAtMs: Date.now() - 1_000,
  deadlineAtMs: Date.now() + deadlineInMs,
});

const grade = (over: Partial<QuizGradeResult>): QuizGradeResult => ({
  questionId: "q-1",
  isCorrect: true,
  isTimeout: false,
  elapsedMs: 3000,
  speedTier: "NORMAL",
  nextCombo: 2,
  spiritGain: 25,
  missedScriptureRef: null,
  consumedBuffs: [],
  ...over,
});

describe("QuizClashPanel feedback states", () => {
  it("keeps option accessible names exact while showing A-D markers as decoration", () => {
    render(<QuizClashPanel question={question(15_000)} combo={0} locale="th" onAnswer={() => {}} />);
    const btn = screen.getByRole("button", { name: "ตัวเลือกสอง" });
    const marker = btn.querySelector('[aria-hidden="true"]');
    expect(marker?.textContent).toBe("B");
  });

  it("marks the tapped option as selected", () => {
    const onAnswer = vi.fn();
    render(<QuizClashPanel question={question(15_000)} combo={0} locale="th" onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "ตัวเลือกสาม" }));
    expect(onAnswer).toHaveBeenCalledWith(2);
    expect(screen.getByRole("button", { name: "ตัวเลือกสาม" }).getAttribute("data-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "ตัวเลือกหนึ่ง" }).getAttribute("data-selected")).toBeNull();
  });

  it("flags low time (<= 5s) on the timer and exposes a progressbar", () => {
    render(<QuizClashPanel question={question(3_000)} combo={0} locale="th" onAnswer={() => {}} />);
    expect(screen.getByRole("timer").getAttribute("data-low")).toBe("true");
    expect(screen.getByRole("progressbar", { name: "เวลาที่เหลือ" })).toBeTruthy();
  });

  it("does not flag low time while plenty of time remains", () => {
    render(<QuizClashPanel question={question(12_000)} combo={0} locale="en" onAnswer={() => {}} />);
    expect(screen.getByRole("timer").getAttribute("data-low")).toBe("false");
  });

  it("shows a time's up message once the deadline has passed", () => {
    render(<QuizClashPanel question={question(-500)} combo={0} locale="en" onAnswer={() => {}} />);
    expect(screen.getByText(/Time's up/)).toBeTruthy();
  });
});

describe("QuizResultStrip", () => {
  const pack = TH1971 as BiblePack;

  it("celebrates a correct fast answer with spirit gain and combo", () => {
    render(<QuizResultStrip result={grade({ speedTier: "FAST" })} biblePack={pack} locale="en" />);
    expect(screen.getByText(/Correct!/)).toBeTruthy();
    expect(screen.getByText("Fast")).toBeTruthy();
    expect(screen.getByText(/\+25 Spirit/)).toBeTruthy();
  });

  it("explains a timeout and points to the paper Bible reference only", () => {
    const { container } = render(
      <QuizResultStrip
        result={grade({
          isCorrect: false,
          isTimeout: true,
          spiritGain: 0,
          nextCombo: 0,
          missedScriptureRef: { bookId: "PSA", chapter: 139, verseStart: 14 },
        })}
        biblePack={pack}
        locale="th"
      />,
    );
    expect(container.querySelector("[data-result]")?.getAttribute("data-result")).toBe("timeout");
    expect(screen.getByText("หมดเวลา")).toBeTruthy();
    expect(screen.getByText("สดุดี 139:14")).toBeTruthy();
  });

  it("shows a wrong answer without a spirit-gain line", () => {
    render(
      <QuizResultStrip
        result={grade({ isCorrect: false, spiritGain: 0, nextCombo: 0 })}
        biblePack={pack}
        locale="en"
      />,
    );
    expect(screen.getByText("Not quite")).toBeTruthy();
    expect(screen.queryByText(/Spirit/)).toBeNull();
  });
});

describe("CardView play affordance", () => {
  const pack = TH1971 as BiblePack;

  it("uses a 48px play button and no gradient on awakened cards", () => {
    const { container } = render(
      <CardView cardId="david" isAwakened biblePack={pack} locale="th" canPlay onPlay={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "ลงการ์ด" }).className).toContain("min-h-[48px]");
    expect(container.querySelector("article")?.className).not.toContain("gradient");
  });

  it("tells the player why a card cannot be played", () => {
    render(
      <CardView
        cardId="david"
        biblePack={pack}
        locale="th"
        canPlay={false}
        disabledReason="มานาไม่พอ"
        onPlay={() => {}}
      />,
    );
    const btn = screen.getByRole("button", { name: "มานาไม่พอ" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it("labels attack and health values for assistive tech", () => {
    render(<CardView cardId="david" biblePack={pack} locale="en" />);
    expect(screen.getByRole("img", { name: /^Attack \d+$/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /^Health \d+$/ })).toBeTruthy();
  });
});

describe("HeroPortrait meters & reasons", () => {
  const props = {
    heroId: "worshipper" as const,
    heroHp: 20,
    heroMaxHp: 20,
    heroArmor: 0,
    mana: 1,
    maxMana: 2,
    spiritGauge: 35,
    isTransformed: false,
    usedHeroPower: false,
    canAct: true,
    locale: "en" as const,
    onUseHeroPower: () => {},
    onTriggerTransform: () => {},
  };

  it("exposes HP and Spirit as progressbars with values", () => {
    render(<HeroPortrait {...props} />);
    expect(screen.getByRole("progressbar", { name: "HP" }).getAttribute("aria-valuenow")).toBe("20");
    expect(screen.getByRole("progressbar", { name: "Spirit" }).getAttribute("aria-valuenow")).toBe("35");
  });

  it("explains why Transform and Hero Power are disabled", () => {
    render(<HeroPortrait {...props} />);
    expect(screen.getByText("Needs 100 Spirit")).toBeTruthy();
    expect(screen.getByText("Not enough Mana")).toBeTruthy();
  });

  it("honours reduced motion", () => {
    reduced = true;
    const { container } = render(<HeroPortrait {...props} isTransformed />);
    expect(container.querySelector("section")?.getAttribute("data-reduced-motion")).toBe("true");
  });
});
