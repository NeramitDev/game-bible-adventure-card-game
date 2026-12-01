"use client";

import type { ReactElement } from "react";
import { motion } from "framer-motion";
import heroesCatalog from "@/content/heroes.json";
import { BALANCE } from "@/content/balance";
import { GameAsset } from "@/components/shared/GameAsset";
import type { HeroArchetypeId, Locale } from "@/domain/shared/types";

export function HeroPortrait({
  heroId,
  heroHp,
  heroMaxHp,
  heroArmor,
  mana,
  maxMana,
  spiritGauge,
  isTransformed,
  usedHeroPower,
  canAct,
  locale,
  onUseHeroPower,
  onTriggerTransform,
}: {
  heroId: HeroArchetypeId;
  heroHp: number;
  heroMaxHp: number;
  heroArmor: number;
  mana: number;
  maxMana: number;
  spiritGauge: number;
  isTransformed: boolean;
  usedHeroPower: boolean;
  canAct: boolean;
  locale: Locale;
  onUseHeroPower: () => void;
  onTriggerTransform: () => void;
}): ReactElement {
  const hero = heroesCatalog.find((h) => h.id === heroId) ?? heroesCatalog[0]!;
  const powerCost = isTransformed && hero.id === "worshipper" ? 0 : hero.heroPowerCost;
  const canUsePower = canAct && !usedHeroPower && mana >= powerCost;
  const canTransform =
    canAct && !isTransformed && spiritGauge >= BALANCE.TRANSFORM_SPIRIT_THRESHOLD;

  return (
    <motion.section
      animate={isTransformed ? { scale: [1, 1.02, 1] } : undefined}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={`rounded-2xl border-2 p-3.5 ${
        isTransformed
          ? "border-gold bg-gradient-to-r from-amber/40 via-card to-amber/30 shadow-md"
          : "border-wood bg-card"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="h-16 w-16 shrink-0">
          <GameAsset
            slot="heroes"
            id={hero.id}
            variant={isTransformed ? "awakened" : "base"}
            alt={hero.name[locale]}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="thai-title-safe text-base font-bold text-ink">
              {hero.name[locale]}{" "}
              {isTransformed && (
                <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-ink">
                  Awakened!
                </span>
              )}
            </h3>
            <span className="font-tabular text-xs font-bold text-ink">
              HP {heroHp}/{heroMaxHp}
              {heroArmor > 0 ? ` (+${heroArmor})` : ""} · Mana {mana}/{maxMana}
            </span>
          </div>

          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-warm">
            <div
              className="h-full bg-sky transition-all"
              style={{
                width: `${Math.min(100, Math.round((spiritGauge / BALANCE.TRANSFORM_SPIRIT_THRESHOLD) * 100))}%`,
              }}
            />
          </div>
          <p className="font-tabular mt-1 text-[11px] font-semibold text-sky">
            Spirit {spiritGauge}/{BALANCE.TRANSFORM_SPIRIT_THRESHOLD}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!canUsePower}
          onClick={onUseHeroPower}
          className="min-h-[48px] rounded-xl border border-sky bg-sky/10 px-3 py-2 text-left text-xs font-bold text-sky hover:bg-sky hover:text-white disabled:opacity-45"
        >
          {hero.heroPowerTitle[locale]} ({powerCost} Mana)
        </button>

        <button
          type="button"
          disabled={!canTransform}
          onClick={onTriggerTransform}
          className="min-h-[48px] rounded-xl border-2 border-gold bg-amber px-3 py-2 text-xs font-bold text-ink hover:opacity-95 disabled:opacity-45"
        >
          {locale === "en" ? "Awaken Transform (100 Spirit)" : "แปลงร่าง Awakened (100 Spirit)"}
        </button>
      </div>
    </motion.section>
  );
}
