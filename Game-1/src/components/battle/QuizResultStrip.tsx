"use client";

import type { ReactElement } from "react";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import type { BiblePack, Locale, QuizGradeResult } from "@/domain/shared/types";

/**
 * Shows how the player's last Quiz Clash answer went. The reducer keeps
 * `lastQuizResult` for the rest of the turn, so this works after the phase advances.
 * Never shows a verse's text, only the reference to look up in the paper Bible.
 */
export function QuizResultStrip({
  result,
  biblePack,
  locale,
}: {
  result: QuizGradeResult;
  biblePack: BiblePack;
  locale: Locale;
}): ReactElement {
  const th = locale === "th";
  const tone = result.isCorrect
    ? "border-emerald bg-emerald/10"
    : "border-coral bg-coral/10";
  const title = result.isCorrect
    ? th
      ? "ตอบถูก!"
      : "Correct!"
    : result.isTimeout
      ? th
        ? "หมดเวลา"
        : "Time's up"
      : th
        ? "ยังไม่ถูก"
        : "Not quite";

  return (
    <section
      aria-live="polite"
      data-result={result.isCorrect ? "correct" : result.isTimeout ? "timeout" : "wrong"}
      className={`rounded-2xl border-2 p-3.5 ${tone}`}
    >
      <p className="text-base font-bold text-ink">
        {title}
        {result.isCorrect && result.speedTier === "FAST" && (
          <span className="ml-2 rounded-full bg-gold px-2 py-0.5 text-sm font-bold text-ink">
            {th ? "ตอบไว" : "Fast"}
          </span>
        )}
      </p>
      <p className="mt-0.5 text-sm tabular-nums text-ink">
        {result.spiritGain > 0 && `+${result.spiritGain} Spirit · `}
        Combo {result.nextCombo}x
      </p>
      {result.missedScriptureRef && (
        <p className="mt-1.5 text-sm text-ink">
          {th ? "เปิดพระคัมภีร์เล่มจริงอ่าน: " : "Look it up in your paper Bible: "}
          <span className="font-bold text-sky">
            {formatScriptureRef(result.missedScriptureRef, biblePack)}
          </span>
        </p>
      )}
    </section>
  );
}
