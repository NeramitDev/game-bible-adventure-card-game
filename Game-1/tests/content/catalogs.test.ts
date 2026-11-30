import { describe, expect, it } from "vitest";
import {
  BiblePackManifestSchema,
  BiblePackSchema,
  BossCatalogSchema,
  CardCatalogSchema,
  HeroCatalogSchema,
  MascotCatalogSchema,
  MergeCatalogSchema,
  RelicCatalogSchema,
  assertNoForbiddenVerseKeys,
} from "@/content/schemas";
import { CANONICAL_BOOK_IDS } from "@/domain/shared/types";
import heroesJson from "@/content/heroes.json";
import cardsJson from "@/content/cards.json";
import mergesJson from "@/content/merges.json";
import bossesJson from "@/content/bosses.json";
import mascotsJson from "@/content/mascots.json";
import relicsJson from "@/content/relics.json";
import manifestJson from "@/content/bible-packs/manifest.json";
import packTh1971 from "@/content/bible-packs/TH1971.json";
import packThsv11 from "@/content/bible-packs/THSV11.json";
import packEsv from "@/content/bible-packs/ESV.json";
import packNiv from "@/content/bible-packs/NIV.json";
import thDict from "@/i18n/th.json";
import enDict from "@/i18n/en.json";

describe("Game-1 Content Catalogs & Zero-Verse-Text Invariant", () => {
  it("parses 4 canonical Hero archetypes", () => {
    const heroes = HeroCatalogSchema.parse(heroesJson);
    expect(heroes).toHaveLength(4);
    expect(heroes.map((h) => h.id)).toEqual([
      "worshipper",
      "intercessor",
      "messenger",
      "servant_builder",
    ]);
  });

  it("parses 12 Biblical Figure cards (8 day-1 starters + 4 unlockables) with zero full verse text", () => {
    assertNoForbiddenVerseKeys(cardsJson);
    const cards = CardCatalogSchema.parse(cardsJson);
    expect(cards).toHaveLength(12);
    expect(cards.filter((c) => c.isStarter)).toHaveLength(8);
    expect(cards.filter((c) => !c.isStarter)).toHaveLength(4);
    for (const card of cards) {
      expect(CANONICAL_BOOK_IDS).toContain(card.scriptureRef.bookId);
    }
  });

  it("parses 5 Pilot Slice core merge recipes", () => {
    const merges = MergeCatalogSchema.parse(mergesJson);
    expect(merges).toHaveLength(5);
    expect(merges.map((m) => m.id)).toEqual([
      "upper_room",
      "lighthouse_tower",
      "agape_feast_hall",
      "youth_cell_hub",
      "sanctuary_amphitheater",
    ]);
  });

  it("parses 4 symbolic bosses, 4 mascot builders, and 4 turn relics", () => {
    const bosses = BossCatalogSchema.parse(bossesJson);
    expect(bosses).toHaveLength(4);
    expect(bosses.map((b) => b.id)).toEqual([
      "goliath_of_doubt",
      "walls_of_fear",
      "storm_of_anxiety",
      "wilderness_fatigue",
    ]);

    const mascots = MascotCatalogSchema.parse(mascotsJson);
    expect(mascots).toHaveLength(4);
    expect(mascots.map((m) => m.id)).toEqual([
      "chai_beaver",
      "eli_dove",
      "mimi_lamb",
      "toby_beaver",
    ]);

    const relics = RelicCatalogSchema.parse(relicsJson);
    expect(relics).toHaveLength(4);
    expect(relics.map((r) => r.id)).toEqual([
      "shield_of_faith",
      "davids_sling",
      "oil_lamp",
      "scroll_of_wisdom",
    ]);
  });

  it("parses manifest and 4 book-name-only Bible version packs with all 66 canonical books", () => {
    const manifest = BiblePackManifestSchema.parse(manifestJson);
    expect(manifest.defaults).toEqual({ th: "TH1971", en: "ESV" });
    expect(manifest.versions.map((v) => v.code)).toEqual([
      "TH1971",
      "THSV11",
      "ESV",
      "NIV",
    ]);

    const packs = [packTh1971, packThsv11, packEsv, packNiv];
    for (const raw of packs) {
      assertNoForbiddenVerseKeys(raw);
      const pack = BiblePackSchema.parse(raw);
      for (const bookId of CANONICAL_BOOK_IDS) {
        const entry = pack.books[bookId];
        expect(entry).toBeDefined();
        expect(entry?.name.length).toBeGreaterThan(0);
        expect(entry?.abbr.length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps th.json and en.json UI translation keys in sync", () => {
    expect(Object.keys(thDict).sort()).toEqual(Object.keys(enDict).sort());
  });
});
