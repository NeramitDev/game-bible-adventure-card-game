"use client";

import type { ReactElement } from "react";
import mascotsCatalog from "@/content/mascots.json";
import type { Locale } from "@/domain/shared/types";
import { GameAsset } from "@/components/shared/GameAsset";

export function MascotBuilders({
  isSabbathRest,
  locale,
}: {
  isSabbathRest: boolean;
  locale: Locale;
}): ReactElement {
  return (
    <section className="rounded-2xl border border-wood bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="thai-title-safe text-base font-bold text-ink">
          {locale === "en" ? "Island Mascot Builders" : "มาสคอตผู้ช่วยสร้างเกาะ"}
        </h3>
        {isSabbathRest && (
          <span className="rounded-full border border-gold bg-amber px-2.5 py-0.5 text-xs font-semibold text-ink">
            {locale === "en" ? "Sabbath Rest Zzz" : "พักซะบาโต Zzz"}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {mascotsCatalog.map((m) => (
          <div
            key={m.id}
            className="flex items-center gap-2 rounded-xl border border-wood bg-warm/60 p-2"
          >
            <div className="h-12 w-12 shrink-0">
              <GameAsset
                slot="mascots"
                id={m.id}
                variant={isSabbathRest ? "sleep" : "active"}
                alt={m.name[locale]}
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ink">{m.name[locale]}</p>
              <p className="text-[11px] text-ink-muted">
                {isSabbathRest
                  ? locale === "en"
                    ? "Resting (Zzz)"
                    : "พักผ่อน (Zzz)"
                  : locale === "en"
                    ? "Building"
                    : "กำลังก่อสร้าง"}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
