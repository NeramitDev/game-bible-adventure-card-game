// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  BibleVersionDropdown,
  clearBiblePackCache,
} from "@/components/shared/BibleVersionDropdown";
import JoinPage from "@/app/(auth)/join/page";
import ESV_PACK from "@/content/bible-packs/ESV.json";
import NIV_PACK from "@/content/bible-packs/NIV.json";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: vi.fn(),
  }),
}));

describe("BibleVersionDropdown & Join PDPA consent", () => {
  beforeEach(() => {
    clearBiblePackCache();
    mockPush.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("lazy-fetches packs, caches loaded versions, persists PATCH /api/me/preferences, and recovers with retry on error", async () => {
    let failNiv = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/content/bible-pack/ESV") {
        return new Response(JSON.stringify(ESV_PACK), { status: 200 });
      }
      if (url === "/api/content/bible-pack/NIV") {
        if (failNiv) {
          return new Response(JSON.stringify({ error: "Network fail" }), { status: 500 });
        }
        return new Response(JSON.stringify(NIV_PACK), { status: 200 });
      }
      if (url === "/api/me/preferences" && init?.method === "PATCH") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const onPackChange = vi.fn();
    render(
      <BibleVersionDropdown
        value="TH1971"
        locale="th"
        onPackChange={onPackChange}
      />,
    );

    const select = screen.getByRole("combobox") as HTMLSelectElement;
    expect(select.value).toBe("TH1971");

    // First switch: TH1971 -> ESV fetches pack and persists preference
    fireEvent.change(select, { target: { value: "ESV" } });
    await waitFor(() => {
      expect(onPackChange).toHaveBeenCalledWith("ESV", expect.objectContaining({ versionCode: "ESV" }));
    });
    expect(select.value).toBe("ESV");

    // Failed fetch for NIV retains ESV and shows Retry alert
    fireEvent.change(select, { target: { value: "NIV" } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
    });
    expect(select.value).toBe("ESV");

    // Retry succeeds after clearing failure
    failNiv = false;
    fireEvent.click(screen.getByRole("button", { name: /Retry|ลองใหม่/i }));
    await waitFor(() => {
      expect(onPackChange).toHaveBeenCalledWith("NIV", expect.objectContaining({ versionCode: "NIV" }));
    });
    expect(select.value).toBe("NIV");

    // Switching back to cached ESV does NOT re-fetch /api/content/bible-pack/ESV
    const esvCallsBefore = fetchMock.mock.calls.filter(
      (c) => String(c[0]) === "/api/content/bible-pack/ESV",
    ).length;
    expect(esvCallsBefore).toBe(1);

    fireEvent.change(select, { target: { value: "ESV" } });
    await waitFor(() => {
      expect(select.value).toBe("ESV");
    });
    const esvCallsAfter = fetchMock.mock.calls.filter(
      (c) => String(c[0]) === "/api/content/bible-pack/ESV",
    ).length;
    expect(esvCallsAfter).toBe(1);

    // Keeps current selected value if PATCH /api/me/preferences fails
    const failPrefMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/content/bible-pack/THSV11") {
        return new Response(JSON.stringify(ESV_PACK), { status: 200 });
      }
      if (url === "/api/me/preferences" && init?.method === "PATCH") {
        return new Response(JSON.stringify({ error: "fail" }), { status: 500 });
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", failPrefMock);
    fireEvent.change(select, { target: { value: "THSV11" } });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
    });
    expect(select.value).toBe("ESV");
  });

  it("enforces PDPA parental consent checkbox for UNDER_20 and hides it for ADULT on JoinPage", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ user: { id: "u1" } }), { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<JoinPage />);

    fireEvent.change(screen.getByLabelText(/รหัสเชิญโบสถ์|Invite Code/i), {
      target: { value: "SANCTUARY26" },
    });
    fireEvent.change(screen.getByLabelText(/ชื่อที่ใช้แสดง|Display Name/i), {
      target: { value: "NongTest" },
    });
    fireEvent.change(screen.getByLabelText(/PIN 6 หลัก|6-Digit PIN/i), {
      target: { value: "123456" },
    });

    // Default UNDER_20: PDPA checkbox visible & blocks submit when unchecked
    const consentCheckbox = screen.getByRole("checkbox") as HTMLInputElement;
    expect(consentCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /เข้าร่วม|Join/i }));
    expect(fetchMock).not.toHaveBeenCalled();

    // Check PDPA consent -> submits with parentalConsentAccepted: true
    fireEvent.click(consentCheckbox);
    fireEvent.click(screen.getByRole("button", { name: /เข้าร่วม|Join/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const sentBody = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown[] | undefined)?.[1] ? ((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body : "{}"),
    ) as { ageGroup: string; parentalConsentAccepted: boolean };
    expect(sentBody.ageGroup).toBe("UNDER_20");
    expect(sentBody.parentalConsentAccepted).toBe(true);

    // Switch to ADULT -> hides UNDER_20 consent checkbox
    const adultRadio = screen.getByRole("radio", { name: /20 ปีขึ้นไป|20\+|Adult/i });
    fireEvent.click(adultRadio);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
