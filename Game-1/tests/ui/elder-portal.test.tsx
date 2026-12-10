// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ElderPortalClient } from "@/components/elder/ElderPortalClient";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const portal = () => (
  <ElderPortalClient
    token="t"
    elderDisplayName="สมชาย"
    churchName="Grace"
    initialNote={null}
    activeWeeklyFocus={{
      titleI18n: { th: "ความเชื่อ", en: "Faith" },
      scriptureRef: { bookId: "PSA", chapter: 23, verseStart: 1, verseEnd: 6 },
    }}
  />
);

describe("ElderPortalClient", () => {
  it("shows Thai book names and verseEnd, not raw ids", () => {
    render(portal());
    expect(screen.getByText(/สดุดี 23:1-6/)).toBeTruthy();
    expect(screen.getByRole("option", { name: "สดุดี" })).toBeTruthy();
  });

  it("uses a True/False radio group for the correct answer", () => {
    render(portal());
    const f = screen.getByRole("radio", { name: "เท็จ / False" }) as HTMLInputElement;
    expect((screen.getByRole("radio", { name: "จริง / True" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(f);
    expect(f.checked).toBe(true);
  });

  it("explains an empty submission with role=alert and allows clearing numeric chapter input without snapping to 0", async () => {
    render(portal());
    fireEvent.click(screen.getByRole("button", { name: /Save Note/ }));
    expect(screen.getByRole("alert").textContent).toContain("กรุณาเขียนคำหนุนใจก่อนบันทึก");

    const chInput = screen.getByLabelText("บท") as HTMLInputElement;
    fireEvent.change(chInput, { target: { value: "" } });
    expect(chInput.value).toBe("");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );
    fireEvent.change(screen.getByLabelText(/คำหนุนใจ/), { target: { value: "พระเจ้าอวยพร" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Save Note/ }));
    });
    expect(screen.getByRole("status").textContent).toContain("Encouragement note saved");
  });
});
