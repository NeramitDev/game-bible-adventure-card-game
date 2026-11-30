import type {
  BiblePack,
  Locale,
  LocalizedText,
  ScriptureRef,
} from "@/domain/shared/types";

export function resolveLocalizedText(
  text: LocalizedText,
  locale: Locale
): string {
  return text[locale];
}

/**
 * Formats a ScriptureRef using canonical book names from the active BiblePack.
 * Never touches verse text.
 */
export function formatScriptureRef(
  ref: ScriptureRef,
  pack: BiblePack,
  useAbbr = false
): string {
  const entry = pack.books[ref.bookId];
  const book = useAbbr ? entry.abbr : entry.name;
  const verses =
    ref.verseEnd !== undefined && ref.verseEnd !== ref.verseStart
      ? `${ref.verseStart}-${ref.verseEnd}`
      : `${ref.verseStart}`;

  return pack.refTemplate
    .replace("{book}", book)
    .replace("{chapter}", String(ref.chapter))
    .replace("{verses}", verses);
}

/**
 * Formats Book + Chapter hint for REVEAL_SCRIPTURE_HINT (e.g., "Daniel 6").
 */
export function formatBookChapterHint(
  ref: ScriptureRef,
  pack: BiblePack
): string {
  const book = pack.books[ref.bookId].name;
  return `${book} ${ref.chapter}`;
}
