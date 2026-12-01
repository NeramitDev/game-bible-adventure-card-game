"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import type {
  BiblePack,
  Locale,
  PlayerSide,
  ScriptureRef,
} from "@/domain/shared/types";

export function PostMatchStudyList({
  winnerSide,
  actorSide,
  missedRefs,
  biblePack,
  locale,
}: {
  winnerSide: PlayerSide | "DRAW" | "BOSS" | null;
  actorSide: PlayerSide | null;
  missedRefs: readonly ScriptureRef[];
  biblePack: BiblePack;
  locale: Locale;
}): ReactElement {
  const won = actorSide !== null && winnerSide === actorSide;
  const draw = winnerSide === "DRAW";

  return (
    <section className="rounded-2xl border-2 border-gold bg-card p-5 shadow-sm">
      <h2 className="thai-title-safe text-xl font-bold text-ink">
        {won
          ? locale === "en"
            ? "Victory! Trial Overcome"
            : "ชนะแล้ว! ผ่านบททดสอบสำเร็จ"
          : draw
            ? locale === "en"
              ? "Draw — Shared Grace"
              : "เสมอกัน — ก้าวหน้าไปด้วยกัน"
            : locale === "en"
              ? "Match Complete — Keep Growing"
              : "จบการประลอง — สู้ใหม่ได้เสมอ"}
      </h2>

      <div className="mt-4">
        <p className="text-sm font-bold text-ink">
          {locale === "en"
            ? "Scripture Study References:"
            : "ข้อพระคัมภีร์แนะนำให้เปิดอ่านทบทวน:"}
        </p>
        {missedRefs.length === 0 ? (
          <p className="mt-1.5 text-sm text-emerald font-semibold">
            {locale === "en"
              ? "100% Quiz accuracy — zero missed references!"
              : "ตอบถูกทุกข้อ ไม่มีข้อที่พลาดเลย!"}
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {missedRefs.map((ref, idx) => (
              <li
                key={`${ref.bookId}-${ref.chapter}-${ref.verseStart}-${idx}`}
                className="rounded-xl border border-wood bg-warm/60 px-3.5 py-2 text-sm font-semibold text-ink"
              >
                {formatScriptureRef(ref, biblePack)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link
          href="/arena"
          className="inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-sm font-bold text-white"
        >
          {locale === "en" ? "Back to Arena" : "กลับไป Arena"}
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center rounded-xl border border-wood bg-warm px-5 py-2.5 text-sm font-semibold text-ink"
        >
          {locale === "en" ? "Church Island" : "เกาะคริสตจักร"}
        </Link>
      </div>
    </section>
  );
}
