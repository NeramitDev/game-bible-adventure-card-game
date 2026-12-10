"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import type { ClientQuestionPayload, Locale } from "@/domain/shared/types";
import { QuizLifelineBar } from "./QuizLifelineBar";

const LOW_TIME_SECONDS = 5;
const MARKERS = ["A", "B", "C", "D"] as const;

export function QuizClashPanel({
  question,
  combo,
  locale,
  disabled = false,
  onAnswer,
  onTimeout,
}: {
  question: ClientQuestionPayload;
  combo: number;
  locale: Locale;
  disabled?: boolean;
  onAnswer: (choiceIndex: number) => void;
  onTimeout?: () => void;
}): ReactElement {
  const th = locale === "th";
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.ceil((question.deadlineAtMs - Date.now()) / 1000)),
  );
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const timedOutRef = useRef(false);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    setSelectedIdx(null);
    timedOutRef.current = false;
    const update = () => {
      const nowMs = Date.now();
      setSecondsLeft(
        Math.max(0, Math.ceil((question.deadlineAtMs - nowMs) / 1000)),
      );
      if (nowMs >= question.deadlineAtMs + 150 && !timedOutRef.current) {
        timedOutRef.current = true;
        onTimeoutRef.current?.();
      }
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [question.id, question.deadlineAtMs]);

  const totalSec = Math.max(
    1,
    Math.ceil((question.deadlineAtMs - question.issuedAtMs) / 1000),
  );
  const pct = Math.min(100, Math.max(0, Math.round((secondsLeft / totalSec) * 100)));
  const isLow = secondsLeft > 0 && secondsLeft <= LOW_TIME_SECONDS;
  const isTimeUp = secondsLeft === 0;

  return (
    <section className="rounded-2xl border-2 border-gold bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-sky px-3 py-1 text-sm font-bold text-white">
            {th ? "ศึกคำถาม" : "Quiz Clash"}
          </span>
          <span className="rounded-xl border border-wood bg-warm px-2.5 py-1 text-sm font-bold tabular-nums text-ink">
            Combo {combo}x
          </span>
        </div>
        <span
          role="timer"
          aria-live="off"
          data-low={isLow ? "true" : "false"}
          className={`font-tabular text-lg font-bold ${isLow || isTimeUp ? "text-coral" : "text-ink"}`}
        >
          {secondsLeft}s
        </span>
        <span className="sr-only" aria-live="polite">
          {secondsLeft === LOW_TIME_SECONDS
            ? th
              ? "เหลือ 5 วินาที"
              : "5 seconds remaining"
            : ""}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={th ? "เวลาที่เหลือ" : "Time remaining"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mb-3 h-2.5 w-full overflow-hidden rounded-full bg-warm"
      >
        <div
          className={`h-full transition-[width] duration-200 ease-linear ${isLow || isTimeUp ? "bg-coral" : "bg-emerald"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <QuizLifelineBar activeBuffs={question.activeBuffs} locale={locale} />

      {question.bookChapterHint && (
        <p className="mt-2 inline-block rounded-lg border border-sky/40 bg-sky/10 px-2.5 py-1 text-sm font-bold text-sky">
          {question.bookChapterHint}
        </p>
      )}

      <p className="mt-3 text-lg font-bold leading-relaxed text-ink">{question.prompt}</p>

      {isTimeUp && (
        <p aria-live="polite" className="mt-2 text-sm font-semibold text-coral">
          {th ? "หมดเวลา — กำลังส่งผล…" : "Time's up — sending result…"}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2.5">
        {question.options.map((opt, idx) => {
          const isMasked = question.maskedIndices.includes(idx);
          const isSelected = selectedIdx === idx;
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || isMasked || isTimeUp}
              data-selected={isSelected ? "true" : undefined}
              onClick={() => {
                if (!disabled && !isMasked && !isTimeUp) {
                  setSelectedIdx(idx);
                  onAnswer(idx);
                }
              }}
              className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-3 py-3 text-left text-base font-semibold leading-snug transition-colors ${
                isMasked
                  ? "cursor-not-allowed border-wood bg-warm/50 text-ink-muted line-through opacity-50"
                  : isSelected
                    ? "border-2 border-sky bg-sky/10 text-ink"
                    : "border-wood bg-parchment text-ink hover:border-emerald hover:bg-emerald/10 disabled:opacity-50"
              }`}
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warm text-sm font-bold text-ink"
              >
                {MARKERS[idx] ?? idx + 1}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
