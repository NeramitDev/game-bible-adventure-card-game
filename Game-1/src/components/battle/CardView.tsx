"use client";

import type { ReactElement } from "react";
import cardsCatalog from "@/content/cards.json";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import { GameAsset } from "@/components/shared/GameAsset";
import type { BiblePack, BookId, CardId, Locale } from "@/domain/shared/types";

export interface CardViewProps {
  cardId: CardId;
  isAwakened?: boolean;
  effectiveCost?: number;
  biblePack: BiblePack;
  locale: Locale;
  canPlay?: boolean;
  /** Shown on the disabled Play button so players know why they cannot play it. */
  disabledReason?: string;
  onPlay?: () => void;
}

export function CardView({
  cardId,
  isAwakened = false,
  effectiveCost,
  biblePack,
  locale,
  canPlay = false,
  disabledReason,
  onPlay,
}: CardViewProps): ReactElement | null {
  const card = cardsCatalog.find((c) => c.id === cardId);
  if (!card) return null;

  const th = locale === "th";
  const displayCost = effectiveCost ?? card.cost;
  const isDiscounted = displayCost < card.cost;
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
      className={`flex min-h-[222px] aspect-[2/3] w-[148px] shrink-0 snap-start flex-col justify-between gap-1 rounded-2xl border-2 p-2.5 ${
        isAwakened ? "border-gold bg-amber/25" : "border-wood bg-card"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          role="img"
          aria-label={
            isDiscounted
              ? `${th ? "ค่ามานาลดเหลือ" : "Discounted mana cost"} ${displayCost} (${card.cost})`
              : `${th ? "ค่ามานา" : "Mana cost"} ${displayCost}`
          }
          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-sm font-bold tabular-nums text-white ${
            isDiscounted ? "bg-emerald ring-2 ring-gold" : "bg-sky"
          }`}
        >
          {displayCost}
        </span>
        <span className="rounded-md bg-warm px-1.5 py-0.5 text-xs font-bold text-ink">
          {card.keyword}
        </span>
      </div>

      <div className="aspect-[5/4] w-full overflow-hidden rounded-xl bg-parchment">
        <GameAsset
          slot="cards"
          id={card.id}
          variant={isAwakened ? "2a" : "base"}
          alt={card.name[locale]}
        />
      </div>

      <div>
        <h3 className="thai-title-safe truncate text-sm font-bold text-ink">
          {card.name[locale]}
        </h3>
        <p className="line-clamp-2 text-xs leading-[1.5] text-ink-muted">{desc}</p>
        <p className="mt-0.5 truncate text-xs font-semibold text-sky">{refFormatted}</p>
      </div>

      <div className="flex items-center justify-between gap-1">
        <span
          role="img"
          aria-label={`${th ? "พลังโจมตี" : "Attack"} ${atk}`}
          className="rounded-md bg-coral px-2 py-0.5 text-sm font-bold tabular-nums text-white"
        >
          {atk}
        </span>
        <span
          role="img"
          aria-label={`${th ? "พลังชีวิต" : "Health"} ${hp}`}
          className="rounded-md bg-emerald px-2 py-0.5 text-sm font-bold tabular-nums text-white"
        >
          {hp}
        </span>
      </div>

      {onPlay && (
        <button
          type="button"
          disabled={!canPlay}
          onClick={onPlay}
          className="min-h-[48px] w-full rounded-xl bg-emerald px-2 py-1 text-sm font-bold leading-tight text-white disabled:bg-warm disabled:text-ink-muted"
        >
          {canPlay ? (th ? "ลงการ์ด" : "Play") : (disabledReason ?? (th ? "ลงการ์ด" : "Play"))}
        </button>
      )}
    </article>
  );
}
