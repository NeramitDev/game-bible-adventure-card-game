"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import TH1971 from "@/content/bible-packs/TH1971.json";
import { CANONICAL_BOOK_IDS, type BookId, type LocalizedText } from "@/domain/shared/types";

const BOOK_NAMES = (TH1971 as { books: Record<string, { name: string }> }).books;
const bookName = (id: string): string => BOOK_NAMES[id]?.name ?? id;

export function ElderPortalClient({
  token,
  elderDisplayName,
  churchName,
  initialNote,
  activeWeeklyFocus,
}: {
  token: string;
  elderDisplayName: string;
  churchName: string;
  initialNote: LocalizedText | null;
  activeWeeklyFocus: {
    titleI18n: LocalizedText;
    scriptureRef: { bookId: string; chapter: number; verseStart: number; verseEnd?: number };
  } | null;
}): ReactElement {
  const [noteTh, setNoteTh] = useState(initialNote?.th ?? "");
  const [noteEn, setNoteEn] = useState(initialNote?.en ?? "");
  const [noteStatus, setNoteStatus] = useState<string | null>(null);

  const [promptTh, setPromptTh] = useState("");
  const [promptEn, setPromptEn] = useState("");
  const [bookId, setBookId] = useState<BookId>("PSA");
  const [chapter, setChapter] = useState(23);
  const [verseStart, setVerseStart] = useState(1);
  const [correctTrue, setCorrectTrue] = useState(true);
  const [qStatus, setQStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<"note" | "question" | null>(null);

  async function handleSaveNote(e: FormEvent): Promise<void> {
    e.preventDefault();
    setNoteStatus(null);
    const th = noteTh.trim() || noteEn.trim();
    const en = noteEn.trim() || noteTh.trim();
    if (!th) {
      setNoteStatus("กรุณาเขียนคำหนุนใจก่อนบันทึก");
      return;
    }

    setBusy("note");
    const res = await fetch(`/api/elder/${encodeURIComponent(token)}/note`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ th, en }),
    }).catch(() => null);
    setBusy(null);
    if (!res || !res.ok) {
      setNoteStatus("บันทึกข้อความไม่สำเร็จ กรุณาลองอีกครั้ง");
      return;
    }
    setNoteStatus("บันทึกคำหนุนใจประจำสัปดาห์เรียบร้อยแล้ว / Encouragement note saved!");
  }

  async function handleSubmitQuestion(e: FormEvent): Promise<void> {
    e.preventDefault();
    setQStatus(null);
    const th = promptTh.trim() || promptEn.trim();
    const en = promptEn.trim() || promptTh.trim();
    if (!th) {
      setQStatus("กรุณาเขียนข้อความคำถามก่อนส่ง");
      return;
    }

    setBusy("question");
    const res = await fetch(`/api/elder/${encodeURIComponent(token)}/question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        format: "TRUE_FALSE",
        promptI18n: { th, en },
        optionsI18n: [
          { th: "จริง", en: "True" },
          { th: "เท็จ", en: "False" },
        ],
        correctIndex: correctTrue ? 0 : 1,
        bookId,
        chapter,
        verseStart,
      }),
    }).catch(() => null);
    setBusy(null);
    if (!res) {
      setQStatus("ส่งคำถามไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง");
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setQStatus(body.error ?? "ส่งคำถามไม่สำเร็จ");
      return;
    }
    setPromptTh("");
    setPromptEn("");
    setQStatus("ส่งคำถามให้พี่เลี้ยงตรวจสอบ (PENDING) เรียบร้อยแล้ว / Question sent for review!");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 bg-parchment px-5 py-8 text-[20px] leading-relaxed text-ink">
      <header className="rounded-2xl border-2 border-wood bg-card p-6">
        <p className="text-[20px] font-bold text-ink">{churchName}</p>
        <h1 className="thai-title-safe mt-1 text-[28px] font-bold text-ink">
          สวัสดีคุณ {elderDisplayName}
        </h1>
        {activeWeeklyFocus && (
          <p className="mt-2 rounded-xl border border-gold bg-amber/40 px-4 py-2 text-[20px] font-semibold text-ink">
            หัวข้อสัปดาห์นี้: {activeWeeklyFocus.titleI18n.th} ({bookName(activeWeeklyFocus.scriptureRef.bookId)}{" "}
            {activeWeeklyFocus.scriptureRef.chapter}:{activeWeeklyFocus.scriptureRef.verseStart})
          </p>
        )}
      </header>

      <section className="rounded-2xl border-2 border-wood bg-card p-6">
        <h2 className="thai-title-safe text-[28px] font-bold text-ink">
          1. เขียนคำหนุนใจประจำสัปดาห์ให้อนุชน
        </h2>
        <form onSubmit={(e) => void handleSaveNote(e)} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="elder-note-th" className="text-[20px] font-bold text-ink">
              คำหนุนใจ (ภาษาไทย)
            </label>
            <textarea
              id="elder-note-th"
              rows={3}
              value={noteTh}
              onChange={(e) => setNoteTh(e.target.value)}
              className="w-full rounded-xl border-2 border-wood bg-parchment p-3.5 text-[20px] text-ink"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="elder-note-en" className="text-[20px] font-bold text-ink">
              Encouragement Note (English — Optional)
            </label>
            <textarea
              id="elder-note-en"
              rows={2}
              value={noteEn}
              onChange={(e) => setNoteEn(e.target.value)}
              className="w-full rounded-xl border-2 border-wood bg-parchment p-3.5 text-[20px] text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="min-h-[56px] rounded-xl bg-emerald px-6 py-3 text-[20px] font-bold text-white disabled:bg-warm disabled:text-ink-muted"
          >
            {busy === "note" ? "กำลังบันทึก…" : "บันทึกคำหนุนใจ / Save Note"}
          </button>
          {noteStatus && (
            <p role="status" className="rounded-xl bg-amber/50 p-3 text-[20px] font-bold text-ink">
              {noteStatus}
            </p>
          )}
        </form>
      </section>

      <section className="rounded-2xl border-2 border-wood bg-card p-6">
        <h2 className="thai-title-safe text-[28px] font-bold text-ink">
          2. เสนอคำถามพระคัมภีร์ 1 ข้อ (ถูก / ผิด)
        </h2>
        <form onSubmit={(e) => void handleSubmitQuestion(e)} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="elder-q-th" className="text-[20px] font-bold text-ink">
              ข้อความคำถาม (ภาษาไทย)
            </label>
            <input
              id="elder-q-th"
              type="text"
              value={promptTh}
              onChange={(e) => setPromptTh(e.target.value)}
              className="min-h-[56px] rounded-xl border-2 border-wood bg-parchment px-4 py-2 text-[20px] text-ink"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="elder-q-en" className="text-[20px] font-bold text-ink">
              Question Prompt (English — Optional)
            </label>
            <input
              id="elder-q-en"
              type="text"
              value={promptEn}
              onChange={(e) => setPromptEn(e.target.value)}
              className="min-h-[56px] rounded-xl border-2 border-wood bg-parchment px-4 py-2 text-[20px] text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="elder-book" className="block text-[20px] font-bold text-ink">
                พระธรรม
              </label>
              <select
                id="elder-book"
                value={bookId}
                onChange={(e) => setBookId(e.target.value as BookId)}
                className="min-h-[56px] w-full rounded-xl border-2 border-wood bg-parchment px-3 text-[20px] text-ink"
              >
                {CANONICAL_BOOK_IDS.map((b) => (
                  <option key={b} value={b}>
                    {bookName(b)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="elder-ch" className="block text-[20px] font-bold text-ink">
                บท
              </label>
              <input
                id="elder-ch"
                type="number"
                inputMode="numeric"
                min={1}
                max={150}
                value={chapter}
                onChange={(e) => setChapter(Number(e.target.value))}
                className="min-h-[56px] w-full rounded-xl border-2 border-wood bg-parchment px-3 text-[20px] text-ink"
              />
            </div>
            <div>
              <label htmlFor="elder-vs" className="block text-[20px] font-bold text-ink">
                ข้อ
              </label>
              <input
                id="elder-vs"
                type="number"
                inputMode="numeric"
                min={1}
                max={176}
                value={verseStart}
                onChange={(e) => setVerseStart(Number(e.target.value))}
                className="min-h-[56px] w-full rounded-xl border-2 border-wood bg-parchment px-3 text-[20px] text-ink"
              />
            </div>
          </div>

<fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[20px] font-bold text-ink">คำตอบที่ถูกต้อง</legend>
            {[
              { v: true, label: "จริง / True" },
              { v: false, label: "เท็จ / False" },
            ].map((o) => (
              <label
                key={String(o.v)}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-4 py-2 text-[20px] font-bold text-ink ${
                  correctTrue === o.v ? "border-emerald bg-emerald/10" : "border-wood bg-warm"
                }`}
              >
                <input
                  type="radio"
                  name="elder-correct"
                  checked={correctTrue === o.v}
                  onChange={() => setCorrectTrue(o.v)}
                  className="h-6 w-6 accent-emerald"
                />
                <span>{o.label}</span>
              </label>
            ))}
          </fieldset>

          <button
            type="submit"
            disabled={busy !== null}
            className="min-h-[56px] rounded-xl bg-sky px-6 py-3 text-[20px] font-bold text-white disabled:bg-warm disabled:text-ink-muted"
          >
            {busy === "question" ? "กำลังส่ง…" : "ส่งคำถาม / Suggest Question"}
          </button>
          {qStatus && (
            <p role="status" className="rounded-xl bg-amber/50 p-3 text-[20px] font-bold text-ink">
              {qStatus}
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
