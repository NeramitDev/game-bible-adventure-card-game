"use client";

import type { ReactElement } from "react";
import cardsCatalog from "@/content/cards.json";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import { GameAsset } from "@/components/shared/GameAsset";
import type { BiblePack, BookId, CardId, Locale } from "@/domain/shared/types";

export interface CardViewProps {
  cardId: CardId;
  isAwakened?: boolean;
  biblePack: BiblePack;
  locale: Locale;
  canPlay?: boolean;
  onPlay?: () => void;
}

export function CardView({
  cardId,
  isAwakened = false,
  biblePack,
  locale,
  canPlay = false,
  onPlay,
}: CardViewProps): ReactElement | null {
  const card = cardsCatalog.find((c) => c.id === cardId);
  if (!card) return null;

  const atk = isAwakened ? card.awakenedAtk : card.baseAtk;
  const hp = isAwakened ? card.awakenedHp : card.baseHp;
  const desc = isAwakened ? card.awakenedDesc[locale] : card.baseDesc[locale];
  const refFormatted = formatScriptureRef(
    {
      bookId: card.scriptureRef.bookId as BookId,
      chapter: card.scriptureRef.chapter,
      verseStart: card.scriptureRef.verseStart,
      verseEnd: card.scriptureRef.verseEnd,
    },
    biblePack,
  );

  return (
    <article
      className={`flex aspect-[2/3] w-[136px] shrink-0 flex-col justify-between rounded-2xl border-2 p-2.5 shadow-sm transition-transform ${
        isAwakened
          ? "border-gold bg-gradient-to-b from-amber/30 to-card"
          : "border-wood bg-card"
      } ${canPlay && onPlay ? "cursor-pointer hover:-translate-y-0.5" : ""}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-tabular inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-sky px-1.5 text-xs font-bold text-white">
          {card.cost}
        </span>
        <span className="rounded-md bg-warm px-1.5 py-0.5 text-[10px] font-bold text-ink">
          {card.keyword}
        </span>
      </div>

      <div className="my-1 aspect-[5/4] w-full overflow-hidden rounded-xl bg-parchment">
        <GameAsset
          slot="cards"
          id={card.id}
          variant={isAwakened ? "2a" : "base"}
          alt={card.name[locale]}
        />
      </div>

      <div>
        <h3 className="thai-title-safe truncate text-xs font-bold text-ink">
          {card.name[locale]}
        </h3>
        <p className="line-clamp-2 text-[10px] leading-snug text-ink-muted">
          {desc}
        </p>
        <p className="mt-0.5 truncate text-[10px] font-semibold text-sky">
          {refFormatted}
        </p>
      </div>

      <div className="mt-1 flex items-center justify-between gap-1">
        <span className="font-tabular rounded-md bg-coral px-1.5 py-0.5 text-[11px] font-bold text-white">
          {atk}
        </span>
        {onPlay && (
          <button
            type="button"
            disabled={!canPlay}
            onClick={onPlay}
            className="min-h-[32px] rounded-lg bg-emerald px-2 py-0.5 text-[10px] font-bold text-white disabled:opacity-40"
          >
            {locale === "en" ? "Play" : "ลง"}
          </button>
        )}
        <span className="font-tabular rounded-md bg-emerald px-1.5 py-0.5 text-[11px] font-bold text-white">
          {hp}
        </span>
      </div>
    </article>
  );
}
