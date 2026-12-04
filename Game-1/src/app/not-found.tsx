import type { ReactElement } from "react";
import Link from "next/link";
import th from "@/i18n/th.json";
import en from "@/i18n/en.json";

export default function NotFound(): ReactElement {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <section className="rounded-2xl border-2 border-wood bg-card p-6">
        <h1 className="thai-title-safe text-xl font-bold text-ink">{th.notFoundTitle}</h1>
        <p className="mt-1 text-base text-ink">{en.notFoundTitle}</p>
        <Link
          href="/"
          className="mt-5 flex min-h-[48px] items-center justify-center rounded-xl bg-emerald px-4 py-2.5 text-base font-semibold text-white hover:opacity-95"
        >
          {th.backHome} / {en.backHome}
        </Link>
      </section>
    </main>
  );
}
