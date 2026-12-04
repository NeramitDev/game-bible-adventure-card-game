"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Layers, Map as MapIcon, Swords } from "lucide-react";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type { Locale } from "@/domain/shared/types";

export function BottomNav({ locale }: { locale: Locale }): ReactElement {
  const pathname = usePathname();
  const msg = locale === "en" ? enMessages : thMessages;

  const tabs = [
    { href: "/", label: msg.navIsland, icon: MapIcon },
    { href: "/arena", label: msg.navArena, icon: Swords },
    { href: "/cipher", label: msg.navCipher, icon: BookOpen },
    { href: "/deck", label: msg.navDeck, icon: Layers },
  ];

  return (
    <nav
      aria-label={msg.navPrimaryLabel}
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-wood bg-warm pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-xl grid-cols-4 gap-1 px-2 py-1.5">
        {tabs.map((tab) => {
          const active =
            tab.href === "/"
              ? pathname === "/"
              : pathname.startsWith(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl px-1 py-1 text-xs font-semibold leading-tight transition-colors ${
                active
                  ? "bg-card text-ink border border-gold"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <Icon className="h-5 w-5 mb-0.5" aria-hidden="true" />
              <span className="text-center">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
