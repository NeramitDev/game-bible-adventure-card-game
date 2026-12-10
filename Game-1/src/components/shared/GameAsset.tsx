"use client";

import { useState, type ReactElement } from "react";
import assetManifest from "@/content/asset-manifest.json";
import { HeroPlaceholderSvg } from "@/components/svg/heroes";
import { CardPlaceholderSvg } from "@/components/svg/cards";
import { BossPlaceholderSvg } from "@/components/svg/bosses";
import { TilePlaceholderSvg } from "@/components/svg/tiles";
import { MascotPlaceholderSvg } from "@/components/svg/mascots";
import { RelicPlaceholderSvg } from "@/components/svg/relics";

export type GameAssetSlot =
  | "heroes"
  | "cards"
  | "bosses"
  | "tiles"
  | "mascots"
  | "relics";

export interface GameAssetProps {
  slot: GameAssetSlot;
  id: string;
  variant?: string;
  alt: string;
  className?: string;
  manifestOverride?: Record<string, string>;
}

const DEFAULT_VARIANT: Record<GameAssetSlot, string> = {
  heroes: "base",
  cards: "base",
  bosses: "base",
  tiles: "base",
  mascots: "active",
  relics: "base",
};

export function GameAsset({
  slot,
  id,
  variant,
  alt,
  className = "w-full h-full",
  manifestOverride,
}: GameAssetProps): ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const resolvedVariant = variant ?? DEFAULT_VARIANT[slot];
  const manifest = manifestOverride ?? (assetManifest as Record<string, string>);
  const lookupKey = `${slot}/${id}-${resolvedVariant}`;
  const customUrl = manifest[lookupKey];

  // A custom file that 404s or is corrupt falls back to the built-in SVG placeholder.
  if (customUrl && customUrl !== failedUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={customUrl}
        alt={alt}
        loading="lazy"
        onError={() => setFailedUrl(customUrl)}
        className={`w-full h-full object-contain ${className}`.trim()}
      />
    );
  }

  switch (slot) {
    case "heroes":
      return <HeroPlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
    case "cards":
      return <CardPlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
    case "bosses":
      return <BossPlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
    case "tiles":
      return <TilePlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
    case "mascots":
      return <MascotPlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
    case "relics":
      return <RelicPlaceholderSvg id={id} variant={resolvedVariant} alt={alt} className={className} />;
  }
}
