"use client";

import type { ReactElement } from "react";
import { motion, useReducedMotion } from "framer-motion";
import heroesCatalog from "@/content/heroes.json";
import { BALANCE } from "@/content/balance";
import { GameAsset } from "@/components/shared/GameAsset";
import type { HeroArchetypeId, Locale } from "@/domain/shared/types";

function Meter({
  label,
  value,
  max,
  barClass,
}: {
  label: string;
  value: number;
  max: number;
  barClass: string;
}): ReactElement {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm font-semibold text-ink">
        <span>{label}</span>
        <span className="tabular-nums">
          {value}/{max}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        className="mt-0.5 h-2.5 w-full overflow-hidden rounded-full bg-warm"
      >
        <div className={`h-full transition-[width] duration-200 ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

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
  const th = locale === "th";
  const reduceMotion = useReducedMotion() ?? false;
  const hero = heroesCatalog.find((h) => h.id === heroId) ?? heroesCatalog[0]!;
  const powerCost = isTransformed && hero.id === "worshipper" ? 0 : hero.heroPowerCost;
  const canUsePower = canAct && !usedHeroPower && mana >= powerCost;
  const spiritNeeded = BALANCE.TRANSFORM_SPIRIT_THRESHOLD;
  const canTransform = canAct && !isTransformed && spiritGauge >= spiritNeeded;

  // Only explain a disabled button when the player could otherwise act this turn.
  const powerReason = !canAct
    ? null
    : usedHeroPower
      ? th ? "ใช้ไปแล้วในเทิร์นนี้" : "Already used this turn"
      : mana < powerCost
        ? th ? "มานาไม่พอ" : "Not enough Mana"
        : null;
  const transformReason = !canAct
    ? null
    : isTransformed
      ? th ? "แปลงร่างอยู่แล้ว" : "Already awakened"
      : spiritGauge < spiritNeeded
        ? th ? `ต้องมี Spirit ${spiritNeeded}` : `Needs ${spiritNeeded} Spirit`
        : null;

  return (
    <motion.section
      data-reduced-motion={reduceMotion ? "true" : "false"}
      animate={isTransformed && !reduceMotion ? { scale: [1, 1.02, 1] } : undefined}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={`rounded-2xl border-2 p-3.5 ${
        isTransformed ? "border-gold bg-amber/30" : "border-wood bg-card"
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
          <h3 className="thai-title-safe text-base font-bold text-ink">
            {hero.name[locale]}{" "}
            {isTransformed && (
              <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-ink">
                {th ? "ร่าง Awakened" : "Awakened"}
              </span>
            )}
          </h3>
          <div className="mt-1 flex flex-col gap-1.5">
            <Meter
              label={`${th ? "พลังชีวิต" : "HP"}${heroArmor > 0 ? ` (+${heroArmor})` : ""}`}
              value={heroHp}
              max={heroMaxHp}
              barClass={heroHp / Math.max(1, heroMaxHp) <= 0.3 ? "bg-coral" : "bg-emerald"}
            />
            <div className="flex items-center justify-between text-sm font-semibold text-ink">
              <span>{th ? "มานา" : "Mana"}</span>
              <span
                role="img"
                aria-label={`${th ? "มานา" : "Mana"} ${mana}/${maxMana}`}
                className="flex gap-1"
              >
                {Array.from({ length: maxMana }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={`h-3 w-3 rounded-full border-2 border-sky ${i < mana ? "bg-sky" : "bg-transparent"}`}
                  />
                ))}
              </span>
            </div>
            <Meter label="Spirit" value={spiritGauge} max={spiritNeeded} barClass="bg-sky" />
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <button
            type="button"
            disabled={!canUsePower}
            onClick={onUseHeroPower}
            className="min-h-[48px] w-full rounded-xl border border-sky bg-sky/10 px-3 py-2 text-left text-sm font-bold text-sky hover:bg-sky hover:text-white disabled:border-wood disabled:bg-warm disabled:text-ink-muted disabled:hover:bg-warm disabled:hover:text-ink-muted"
          >
            {hero.heroPowerTitle[locale]} ({powerCost} {th ? "มานา" : "Mana"})
          </button>
          {powerReason && <p className="mt-1 text-xs font-semibold text-ink-muted">{powerReason}</p>}
        </div>

        <div>
          <button
            type="button"
            disabled={!canTransform}
            onClick={onTriggerTransform}
            className="min-h-[48px] w-full rounded-xl border-2 border-gold bg-amber px-3 py-2 text-left text-sm font-bold text-ink hover:opacity-95 disabled:border-wood disabled:bg-warm disabled:text-ink-muted"
          >
            {th ? `แปลงร่าง Awakened (${spiritNeeded} Spirit)` : `Awaken Transform (${spiritNeeded} Spirit)`}
          </button>
          {transformReason && <p className="mt-1 text-xs font-semibold text-ink-muted">{transformReason}</p>}
        </div>
      </div>
    </motion.section>
  );
}
