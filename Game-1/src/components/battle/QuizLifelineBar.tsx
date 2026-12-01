"use client";

import type { ReactElement } from "react";
import type { Locale, QuizBuffType } from "@/domain/shared/types";

const BUFF_LABELS: Record<QuizBuffType, { th: string; en: string }> = {
  ELIMINATE_TWO: { th: "50/50 ตัดตัวเลือกผิด", en: "50/50 Eliminate Two" },
  EXTEND_TIMER: { th: "+5 วิ เวลาเพิ่ม", en: "+5s Extended Timer" },
  REVEAL_SCRIPTURE_HINT: { th: "เปิดคำใบ้พระธรรม-บท", en: "Book & Chapter Hint" },
  SECOND_CHANCE: { th: "กัน Combo ขาด", en: "Combo Shield" },
  DOUBLE_SPIRIT_NEXT: { th: "Spirit x1.5 + โบนัส Combo", en: "1.5x Spirit Boost" },
};

export function QuizLifelineBar({
  activeBuffs,
  locale,
}: {
  activeBuffs: readonly QuizBuffType[];
  locale: Locale;
}): ReactElement | null {
  if (activeBuffs.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Active Quiz Lifelines">
      {activeBuffs.map((buff) => (
        <span
          key={buff}
          className="rounded-full border border-gold bg-amber/50 px-2.5 py-0.5 text-xs font-semibold text-ink"
        >
          {BUFF_LABELS[buff][locale]}
        </span>
      ))}
    </div>
  );
}
