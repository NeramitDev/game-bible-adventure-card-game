"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import th from "@/i18n/th.json";
import en from "@/i18n/en.json";

// Error boundaries cannot read the user's locale, so both languages are shown.
export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): ReactElement {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <section role="alert" className="rounded-2xl border-2 border-coral bg-card p-6">
        <h1 className="thai-title-safe text-xl font-bold text-ink">{th.errorTitle}</h1>
        <p className="mt-1 text-base text-ink">{en.errorTitle}</p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="min-h-[48px] rounded-xl bg-emerald px-4 py-2.5 text-base font-semibold text-white hover:opacity-95"
          >
            {th.errorRetry} / {en.errorRetry}
          </button>
          <Link
            href="/"
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-wood bg-warm px-4 py-2.5 text-base font-semibold text-ink hover:bg-parchment"
          >
            {th.backHome} / {en.backHome}
          </Link>
        </div>
      </section>
    </main>
  );
}
