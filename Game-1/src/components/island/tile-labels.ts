import mergesCatalog from "@/content/merges.json";
import type { Locale, LocalizedText } from "@/domain/shared/types";

export const BASIC_TILE_LABELS: Record<string, LocalizedText> = {
  prayer_tent: { th: "เต็นท์อธิษฐาน", en: "Prayer Tent" },
  worship_camp: { th: "ค่ายนมัสการ", en: "Worship Camp" },
  word_scroll: { th: "ม้วนพระคัมภีร์", en: "Word Scroll" },
  fellowship_fire: { th: "กองไฟสามัคคีธรรม", en: "Fellowship Fire" },
  water_dam: { th: "เขื่อนน้ำใส", en: "Water Dam" },
  garden_plot: { th: "สวนผักแบ่งปัน", en: "Garden Plot" },
};

/** Short labels that fit inside a hex. Deliberately not the full names. */
export const SHORT_TILE_LABELS: Record<string, LocalizedText> = {
  prayer_tent: { th: "อธิษฐาน", en: "Pray" },
  worship_camp: { th: "นมัสการ", en: "Camp" },
  word_scroll: { th: "พระคำ", en: "Word" },
  fellowship_fire: { th: "กองไฟ", en: "Fire" },
  water_dam: { th: "เขื่อน", en: "Dam" },
  garden_plot: { th: "สวน", en: "Farm" },
  upper_room: { th: "ชั้นบน", en: "Upper" },
  lighthouse_tower: { th: "ประภา", en: "Light" },
  agape_feast_hall: { th: "อากาเป้", en: "Agape" },
  youth_cell_hub: { th: "เซลล์", en: "Cell" },
  sanctuary_amphitheater: { th: "หอ", en: "Hall" },
};

/** Full display name for any tile id (basic tile or merged landmark). */
export function tileName(id: string, locale: Locale): string {
  const basic = BASIC_TILE_LABELS[id];
  if (basic) return basic[locale];
  const recipe = (mergesCatalog as Array<{ id: string; name: LocalizedText }>).find(
    (r) => r.id === id,
  );
  return recipe ? recipe.name[locale] : id;
}
