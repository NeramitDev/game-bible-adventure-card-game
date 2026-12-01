"use client";

import { useEffect, useState, type ReactElement } from "react";
import type { ClientQuestionPayload, Locale } from "@/domain/shared/types";
import { QuizLifelineBar } from "./QuizLifelineBar";

export function QuizClashPanel({
  question,
  combo,
  locale,
  disabled = false,
  onAnswer,
}: {
  question: ClientQuestionPayload;
  combo: number;
  locale: Locale;
  disabled?: boolean;
  onAnswer: (choiceIndex: number) => void;
}): ReactElement {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.ceil((question.deadlineAtMs - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      setSecondsLeft(
        Math.max(0, Math.ceil((question.deadlineAtMs - Date.now()) / 1000)),
      );
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [question.deadlineAtMs]);

  const totalSec = Math.max(
    1,
    Math.ceil((question.deadlineAtMs - question.issuedAtMs) / 1000),
  );
  const pct = Math.min(100, Math.max(0, Math.round((secondsLeft / totalSec) * 100)));

  return (
    <section className="rounded-2xl border-2 border-gold bg-card p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-sky px-3 py-1 text-xs font-bold text-white">
            Quiz Clash
          </span>
          <span className="font-tabular rounded-xl border border-wood bg-warm px-2.5 py-1 text-xs font-bold text-ink">
            Combo {combo}x
          </span>
        </div>
        <span
          role="timer"
          aria-live="off"
          className="font-tabular text-sm font-bold text-coral"
        >
          {secondsLeft}s
        </span>
      </div>

      <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-warm">
        <div
          className="h-full bg-emerald transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>

      <QuizLifelineBar activeBuffs={question.activeBuffs} locale={locale} />

      {question.bookChapterHint && (
        <p className="mt-2 inline-block rounded-lg border border-sky/40 bg-sky/10 px-2.5 py-1 text-xs font-bold text-sky">
          {question.bookChapterHint}
        </p>
      )}

      <p className="mt-3 text-base font-bold text-ink">{question.prompt}</p>

      <div className="mt-4 flex flex-col gap-2.5">
        {question.options.map((opt, idx) => {
          const isMasked = question.maskedIndices.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || isMasked}
              onClick={() => {
                if (!disabled && !isMasked) {
                  onAnswer(idx);
                }
              }}
              className={`min-h-[48px] rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                isMasked
                  ? "cursor-not-allowed border-wood bg-warm/50 text-ink-muted line-through opacity-50"
                  : "border-wood bg-parchment text-ink hover:border-emerald hover:bg-emerald/10 disabled:opacity-50"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </section>
  );
}
