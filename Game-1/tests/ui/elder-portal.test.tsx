// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ElderPortalClient } from "@/components/elder/ElderPortalClient";

afterEach(() => {
  cleanup();
});

const portal = () => (
  <ElderPortalClient
    token="t"
    elderDisplayName="สมชาย"
    churchName="Grace"
    initialNote={null}
    activeWeeklyFocus={{
      titleI18n: { th: "ความเชื่อ", en: "Faith" },
      scriptureRef: { bookId: "PSA", chapter: 23, verseStart: 1 },
    }}
  />
);

describe("ElderPortalClient", () => {
  it("shows Thai book names, not raw ids", () => {
    render(portal());
    expect(screen.getByText(/สดุดี 23:1/)).toBeTruthy();
    expect(screen.getByRole("option", { name: "สดุดี" })).toBeTruthy();
  });

  it("uses a True/False radio group for the correct answer", () => {
    render(portal());
    const f = screen.getByRole("radio", { name: "เท็จ / False" }) as HTMLInputElement;
    expect((screen.getByRole("radio", { name: "จริง / True" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(f);
    expect(f.checked).toBe(true);
  });

  it("explains an empty submission instead of doing nothing", () => {
    render(portal());
    fireEvent.click(screen.getByRole("button", { name: /Save Note/ }));
    expect(screen.getByText("กรุณาเขียนคำหนุนใจก่อนบันทึก")).toBeTruthy();
  });
});
