import type { ReactElement } from "react";
import th from "@/i18n/th.json";
import en from "@/i18n/en.json";

export default function Loading(): ReactElement {
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6">
      <p className="text-base text-ink" aria-live="polite">
        <span
          aria-hidden="true"
          className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-wood border-t-gold align-[-2px]"
        />
        {th.loadingLabel} {en.loadingLabel}
      </p>
    </main>
  );
}
