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
  totalBossDamage,
}: {
  winnerSide: PlayerSide | "DRAW" | "BOSS" | null;
  actorSide: PlayerSide | null;
  missedRefs: readonly ScriptureRef[];
  biblePack: BiblePack;
  locale: Locale;
  /** Net damage the player dealt to the symbolic boss this match (optional summary). */
  totalBossDamage?: number;
}): ReactElement {
  const th = locale === "th";
  const won = actorSide !== null && winnerSide === actorSide;
  const draw = winnerSide === "DRAW";

  return (
    <section
      className={`rounded-2xl border-2 bg-card p-5 ${won ? "border-emerald" : "border-gold"}`}
    >
      <h2 className="thai-title-safe text-xl font-bold text-ink">
        {won
          ? th
            ? "ชนะแล้ว! ผ่านบททดสอบสำเร็จ"
            : "Victory! Trial Overcome"
          : draw
            ? th
              ? "เสมอกัน — ก้าวหน้าไปด้วยกัน"
              : "Draw — Shared Grace"
            : th
              ? "จบการประลอง — สู้ใหม่ได้เสมอ"
              : "Match Complete — Keep Growing"}
      </h2>
      {totalBossDamage !== undefined && (
        <p className="mt-1 text-base text-ink">
          {th ? "ความเสียหายที่ทำต่อบอสทั้งหมด" : "Total damage to the boss"}:{" "}
          <span className="font-bold tabular-nums">{totalBossDamage}</span>
        </p>
      )}

      <div className="mt-4">
        <p className="text-base font-bold text-ink">
          {th ? "ข้อพระคัมภีร์แนะนำให้เปิดอ่านทบทวน:" : "Scripture Study References:"}
        </p>
        {missedRefs.length === 0 ? (
          <p className="mt-1.5 text-base font-semibold text-emerald">
            {th ? "ตอบถูกทุกข้อ ไม่มีข้อที่พลาดเลย!" : "100% Quiz accuracy — zero missed references!"}
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-sm text-ink-muted">
              {th
                ? "เปิดพระคัมภีร์เล่มจริงของคุณ แล้วอ่านข้อเหล่านี้"
                : "Open your paper Bible and read these passages."}
            </p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {missedRefs.map((ref, idx) => (
                <li
                  key={`${ref.bookId}-${ref.chapter}-${ref.verseStart}-${idx}`}
                  className="rounded-xl border border-wood bg-warm/60 px-3.5 py-2 text-base font-semibold text-ink"
                >
                  {formatScriptureRef(ref, biblePack)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link
          href="/arena"
          className="inline-flex min-h-[48px] items-center rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white"
        >
          {th ? "กลับไป Arena" : "Back to Arena"}
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center rounded-xl border border-wood bg-warm px-5 py-2.5 text-base font-semibold text-ink"
        >
          {th ? "เกาะคริสตจักร" : "Church Island"}
        </Link>
      </div>
    </section>
  );
}
