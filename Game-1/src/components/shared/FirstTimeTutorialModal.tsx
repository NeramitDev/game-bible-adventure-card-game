"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import thMessages from "@/i18n/th.json";
import enMessages from "@/i18n/en.json";
import type { Locale } from "@/domain/shared/types";
import { GameAsset } from "./GameAsset";
import { useDialogFocus } from "./useDialogFocus";

const STORAGE_KEY = "ba_tutorial_dismissed_v1";

const STEPS: Record<Locale, Array<{ title: string; body: string }>> = {
  th: [
    {
      title: "1. เลือกเวอร์ชันพระคัมภีร์ของคุณ",
      body: "สลับ TH1971, THSV11, ESV หรือ NIV ได้ตลอดเวลา แล้วเปิดเล่มจริงคู่กับ Daily Cipher",
    },
    {
      title: "2. ตอบ Quiz Clash เทิร์น 1, 3, 5",
      body: "ตอบไวและแม่นเพื่อสะสม Spirit 100 แต้ม ปลดล็อกร่าง Awakened Transform สู้บอส",
    },
    {
      title: "3. ร่วมสร้างเกาะ 37 ช่องกับเพื่อน",
      body: "วางไทล์สัปดาห์ละ 2 ชิ้น ต่อติดกับเพื่อนเพื่อรับ Unity Halo +50% และพักซะบาโตเมื่อครบ 3 ตะเกียง",
    },
  ],
  en: [
    {
      title: "1. Pick Your Bible Translation Pack",
      body: "Switch between TH1971, THSV11, ESV, or NIV anytime to match your paper Bible.",
    },
    {
      title: "2. Quiz Clash on Turns 1, 3 & 5",
      body: "Answer fast and accurately to charge 100 Spirit and unleash your Hero's Awakened Form.",
    },
    {
      title: "3. Build the 37-Hex Church Island",
      body: "Place 2 tiles/week next to teammates for +50% Unity Halo, and enjoy Sabbath Rest at 0 Oil.",
    },
  ],
};

export function FirstTimeTutorialModal({
  locale,
  forceOpen = false,
  onDismiss,
}: {
  locale: Locale;
  forceOpen?: boolean;
  onDismiss?: () => void;
}): ReactElement | null {
  const [open, setOpen] = useState(forceOpen);
  const [stepIndex, setStepIndex] = useState(0);
  const msg = locale === "en" ? enMessages : thMessages;

  useEffect(() => {
    if (forceOpen) {
      setOpen(true);
      return;
    }
    try {
      const dismissed = window.localStorage.getItem(STORAGE_KEY);
      if (!dismissed) {
        setOpen(true);
      }
    } catch {
      // ignore storage failure
    }
  }, [forceOpen]);

  if (!open) return null;

  function dismiss(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    setOpen(false);
    onDismiss?.();
  }

  return (
    <TutorialDialog
      locale={locale}
      msg={msg}
      stepIndex={stepIndex}
      onNext={() => setStepIndex((i) => i + 1)}
      onDismiss={dismiss}
    />
  );
}

function TutorialDialog({
  locale,
  msg,
  stepIndex,
  onNext,
  onDismiss: dismiss,
}: {
  locale: Locale;
  msg: typeof thMessages;
  stepIndex: number;
  onNext: () => void;
  onDismiss: () => void;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, dismiss);
  const steps = STEPS[locale];
  const current = steps[stepIndex] ?? steps[0]!;
  const isLast = stepIndex >= steps.length - 1;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-step-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-wood bg-card p-6">
        <div className="mx-auto mb-4 h-24 w-24">
          <GameAsset
            slot="mascots"
            id="eli_dove"
            variant="active"
            alt="Eli the Dove guide"
          />
        </div>
        <h2 id="tutorial-step-title" className="thai-title-safe text-center text-lg font-bold text-ink">
          {current.title}
        </h2>
        <p className="mt-2 text-center text-sm text-ink-muted">{current.body}</p>

        <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-2 rounded-full transition-all ${
                idx === stepIndex ? "w-6 bg-gold" : "w-2 bg-wood"
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={dismiss}
            className="min-h-[48px] rounded-xl px-4 py-2 text-sm font-semibold text-ink hover:bg-warm"
          >
            {msg.tutorialSkip}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isLast) {
                dismiss();
              } else {
                onNext();
              }
            }}
            className="min-h-[48px] rounded-xl bg-emerald px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            {isLast ? msg.tutorialDone : msg.tutorialNext}
          </button>
        </div>
      </div>
    </div>
  );
}
