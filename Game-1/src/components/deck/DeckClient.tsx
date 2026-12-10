"use client";

import { useState, type ReactElement } from "react";
import cardsCatalog from "@/content/cards.json";
import { BALANCE } from "@/content/balance";
import { AWAKEN_SHARD_COST } from "@/domain/shared/constants-client";
import { formatScriptureRef } from "@/domain/quiz/bible-pack";
import { GameAsset } from "@/components/shared/GameAsset";
import { SanctuaryBanner } from "@/components/shared/SanctuaryBanner";
import { BottomNav } from "@/components/shared/BottomNav";
import { mapApiError } from "@/lib/error-messages";
import type {
  BiblePack,
  BibleVersionCode,
  BookId,
  CardId,
  Locale,
  SanctuaryWindowStatus,
} from "@/domain/shared/types";

interface OwnedCardState {
  cardId: CardId;
  isAwakened: boolean;
  deckSlot: number | null;
}

export function DeckClient({
  initialLocale,
  initialBibleVersion,
  initialPack,
  initialLampOil,
  hasSwordCarrier,
  windowStatus,
  initialShards,
  initialDeckIds,
  initialOwnedCards,
}: {
  initialLocale: Locale;
  initialBibleVersion: BibleVersionCode;
  initialPack: BiblePack;
  initialLampOil: number;
  hasSwordCarrier: boolean;
  windowStatus: SanctuaryWindowStatus;
  initialShards: number;
  initialDeckIds: CardId[];
  initialOwnedCards: OwnedCardState[];
}): ReactElement {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [bibleVersion, setBibleVersion] =
    useState<BibleVersionCode>(initialBibleVersion);
  const [pack, setPack] = useState<BiblePack>(initialPack);
  const [shards, setShards] = useState(initialShards);
  const [deckIds, setDeckIds] = useState<CardId[]>(initialDeckIds);
  const [ownedMap, setOwnedMap] = useState<Map<CardId, OwnedCardState>>(
    () => new Map(initialOwnedCards.map((c) => [c.cardId, c])),
  );
  const [savingDeck, setSavingDeck] = useState(false);
  const [awakeningId, setAwakeningId] = useState<CardId | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    kind: "error" | "success" | "info";
    text: string;
  } | null>(null);

  async function handleLocaleChange(next: Locale): Promise<void> {
    setLocale(next);
    await fetch("/api/me/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLocale: next }),
    }).catch(() => {});
  }

  function handlePackChange(code: BibleVersionCode, nextPack: BiblePack): void {
    setBibleVersion(code);
    setPack(nextPack);
  }

  function toggleDeckCard(cardId: CardId): void {
    setStatusMsg(null);
    if (deckIds.includes(cardId)) {
      setDeckIds(deckIds.filter((id) => id !== cardId));
    } else if (deckIds.length < BALANCE.DECK_SIZE) {
      setDeckIds([...deckIds, cardId]);
    } else {
      setStatusMsg({
        kind: "info",
        text:
          locale === "en"
            ? `Deck already has ${BALANCE.DECK_SIZE} cards — tap an In Deck card to remove it first.`
            : `เด็คครบ ${BALANCE.DECK_SIZE} ใบแล้ว แตะการ์ดที่อยู่ในเด็คเพื่อถอดออกก่อนสับเปลี่ยน`,
      });
    }
  }

  async function handleSaveDeck(): Promise<void> {
    if (deckIds.length !== BALANCE.DECK_SIZE) return;
    setSavingDeck(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/me/deck", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deckCardIds: deckIds }),
      });
      const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: mapApiError(
            body.code,
            locale,
            "บันทึกเด็คไม่สำเร็จ ลองอีกครั้ง",
            "Could not save the deck. Please try again.",
          ),
        });
        return;
      }
      setStatusMsg({
        kind: "success",
        text: locale === "en" ? "8-Card Deck saved!" : "บันทึกเด็ค 8 ใบสำเร็จ!",
      });
    } catch {
      setStatusMsg({
        kind: "error",
        text:
          locale === "en"
            ? "Network error while saving deck. Please try again."
            : "เชื่อมต่อไม่สำเร็จขณะบันทึกเด็ค กรุณาลองใหม่",
      });
    } finally {
      setSavingDeck(false);
    }
  }

  async function handleAwaken(cardId: CardId): Promise<void> {
    setAwakeningId(cardId);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/me/cards/${cardId}/awaken`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
        nextAwakeningShards?: number;
      };
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: mapApiError(
            body.code,
            locale,
            "ปลุกพลังการ์ดไม่สำเร็จ ลองอีกครั้ง",
            "Could not awaken the card. Please try again.",
          ),
        });
        return;
      }
      setOwnedMap((prev) => {
        const next = new Map(prev);
        const cur = next.get(cardId);
        if (cur) {
          next.set(cardId, { ...cur, isAwakened: true });
        }
        return next;
      });
      if (typeof body.nextAwakeningShards === "number") {
        setShards(body.nextAwakeningShards);
      }
      const awakenedName = cardsCatalog.find((c) => c.id === cardId)?.name[locale] ?? cardId;
      setStatusMsg({
        kind: "success",
        text:
          locale === "en" ? `Awakened ${awakenedName} to 2A!` : `ปลุกพลัง (2A) ${awakenedName} สำเร็จ!`,
      });
    } catch {
      setStatusMsg({
        kind: "error",
        text:
          locale === "en"
            ? "Network error while awakening card. Please try again."
            : "เชื่อมต่อไม่สำเร็จขณะปลุกพลังการ์ด กรุณาลองใหม่",
      });
    } finally {
      setAwakeningId(null);
    }
  }

  return (
    <div className="min-h-screen bg-parchment pb-24">
      <SanctuaryBanner
        lampOil={initialLampOil}
        windowStatus={windowStatus}
        locale={locale}
        onLocaleChange={(n) => void handleLocaleChange(n)}
        bibleVersion={bibleVersion}
        onBiblePackChange={handlePackChange}
        hasSwordCarrier={hasSwordCarrier}
        sticky={false}
      />

      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 pb-5">
        <header className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-wood bg-parchment px-4 py-3">
          <div>
            <h1 className="thai-title-safe text-xl font-bold text-ink">
              {locale === "en" ? "8-Card Deck & 2A Awakening" : "จัดเด็ค 8 ใบ & ปลุกพลัง 2A"}
            </h1>
            <p className="flex items-center gap-2 text-sm text-ink">
              <span
                role="img"
                aria-label={locale === "en" ? `Selected ${deckIds.length} of ${BALANCE.DECK_SIZE}` : `เลือกแล้ว ${deckIds.length} จาก ${BALANCE.DECK_SIZE} ใบ`}
                className="flex gap-1"
              >
                {Array.from({ length: BALANCE.DECK_SIZE }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={`h-3 w-3 rounded-full border-2 border-emerald ${i < deckIds.length ? "bg-emerald" : "bg-transparent"}`}
                  />
                ))}
              </span>
              <span className="tabular-nums">
                {locale === "en"
                  ? `${deckIds.length}/${BALANCE.DECK_SIZE} · Shards ${shards}`
                  : `${deckIds.length}/${BALANCE.DECK_SIZE} ใบ · Shards ${shards}`}
              </span>
            </p>
          </div>
          <div className="flex flex-col items-end">
            <button
              type="button"
              disabled={deckIds.length !== BALANCE.DECK_SIZE || savingDeck}
              onClick={() => void handleSaveDeck()}
              className="min-h-[48px] rounded-xl bg-emerald px-5 py-2.5 text-base font-bold text-white hover:opacity-95 disabled:bg-warm disabled:text-ink-muted"
            >
              {savingDeck
                ? locale === "en"
                  ? "Saving…"
                  : "กำลังบันทึก…"
                : locale === "en"
                  ? "Save 8-Card Deck"
                  : "บันทึกเด็ค 8 ใบ"}
            </button>
            {deckIds.length !== BALANCE.DECK_SIZE && (
              <p className="mt-0.5 text-sm text-ink-muted">
                {locale === "en"
                  ? `Pick ${BALANCE.DECK_SIZE - deckIds.length} more`
                  : `เลือกอีก ${BALANCE.DECK_SIZE - deckIds.length} ใบ`}
              </p>
            )}
          </div>
        </header>

        {statusMsg && (
          <p
            role={statusMsg.kind === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${
              statusMsg.kind === "error"
                ? "border-coral bg-coral/10 text-coral"
                : statusMsg.kind === "success"
                  ? "border-emerald bg-emerald/10 text-emerald"
                  : "border-gold bg-amber/40 text-ink"
            }`}
          >
            {statusMsg.text}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {cardsCatalog.map((card) => {
            const id = card.id as CardId;
            const owned = ownedMap.get(id);
            const isOwned = Boolean(owned);
            const isAwakened = Boolean(owned?.isAwakened);
            const inDeck = deckIds.includes(id);

            const formattedRef = formatScriptureRef(
              {
                bookId: card.scriptureRef.bookId as BookId,
                chapter: card.scriptureRef.chapter,
                verseStart: card.scriptureRef.verseStart,
                verseEnd: card.scriptureRef.verseEnd,
              },
              pack,
            );

            return (
              <article
                key={id}
                className={`flex flex-col justify-between rounded-2xl border-2 p-2.5 ${
                  isAwakened ? "border-gold bg-amber/25" : inDeck ? "border-emerald bg-card" : "border-wood bg-card"
                } ${isOwned ? "" : "opacity-80"}`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-sky px-2 py-0.5 text-sm font-bold tabular-nums text-white">
                      {card.cost} {locale === "en" ? "Mana" : "มานา"}
                    </span>
                    <span className="rounded-lg bg-warm px-2 py-0.5 text-xs font-bold text-ink">
                      {card.keyword}
                    </span>
                  </div>

                  <div className="mx-auto mb-2 aspect-[5/4] w-full max-w-[160px]">
                    <GameAsset
                      slot="cards"
                      id={id}
                      variant={isAwakened ? "2a" : "base"}
                      alt={card.name[locale]}
                    />
                  </div>

                  <h2 className="thai-title-safe text-base font-bold leading-snug text-ink">
                    {card.name[locale]} {isAwakened ? "(2A)" : ""}
                  </h2>
                  <p className="line-clamp-2 text-xs leading-[1.5] text-ink-muted">
                    {isAwakened ? card.awakenedDesc[locale] : card.baseDesc[locale]}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-sky">
                    {formattedRef}
                  </p>
                </div>

                <div className="mt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span className="tabular-nums">
                      ATK {isAwakened ? card.awakenedAtk : card.baseAtk} / HP{" "}
                      {isAwakened ? card.awakenedHp : card.baseHp}
                    </span>
                    {!isOwned && (
                      <span className="text-ink-muted">
                        {locale === "en" ? "Locked" : "ยังไม่ปลดล็อก"}
                      </span>
                    )}
                  </div>

                  {isOwned && (
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        aria-pressed={inDeck}
                        onClick={() => toggleDeckCard(id)}
                        className={`min-h-[48px] rounded-xl px-3 py-1.5 text-sm font-bold ${
                          inDeck
                            ? "bg-emerald text-white"
                            : "border border-wood bg-warm text-ink"
                        }`}
                      >
                        {inDeck
                          ? locale === "en"
                            ? "In Deck"
                            : "อยู่ในเด็ค"
                          : locale === "en"
                            ? "Add to Deck"
                            : "ใส่เข้าเด็ค"}
                      </button>

                      {!isAwakened ? (
                        <>
                        <button
                          type="button"
                          disabled={shards < AWAKEN_SHARD_COST || awakeningId === id}
                          onClick={() => void handleAwaken(id)}
                          className="min-h-[48px] rounded-xl border border-gold bg-amber px-3 py-1.5 text-sm font-bold text-ink disabled:border-wood disabled:bg-warm disabled:text-ink-muted"
                        >
                          {awakeningId === id
                            ? locale === "en"
                              ? "Awakening…"
                              : "กำลังปลุก 2A…"
                            : locale === "en"
                              ? `Awaken (${AWAKEN_SHARD_COST})`
                              : `ปลุก 2A (${AWAKEN_SHARD_COST})`}
                        </button>
                        {shards < AWAKEN_SHARD_COST && (
                          <p className="-mt-1 text-xs text-ink-muted">
                            {locale === "en"
                              ? `Needs ${AWAKEN_SHARD_COST} Shards`
                              : `ต้องมี Shards ${AWAKEN_SHARD_COST}`}
                          </p>
                        )}
                        </>
                      ) : (
                        <span className="flex min-h-[48px] items-center justify-center rounded-xl bg-amber/50 text-sm font-bold text-ink">
                          2A Max
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      <BottomNav locale={locale} />
    </div>
  );
}
