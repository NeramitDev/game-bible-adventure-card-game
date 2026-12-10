// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GameAsset } from "@/components/shared/GameAsset";
import { BottomNav } from "@/components/shared/BottomNav";
import { LocaleToggle } from "@/components/shared/LocaleToggle";
import { SabbathRestModal } from "@/components/shared/SabbathRestModal";
import { FirstTimeTutorialModal } from "@/components/shared/FirstTimeTutorialModal";

let mockPath = "/arena";
vi.mock("next/navigation", () => ({ usePathname: () => mockPath }));

afterEach(() => {
  cleanup();
  mockPath = "/arena";
});

describe("Phase 1 shared a11y & resilience", () => {
  it("BottomNav marks only the current tab with aria-current and has a localized label", () => {
    render(<BottomNav locale="th" />);
    const nav = screen.getByRole("navigation", { name: "เมนูหลัก" });
    const current = nav.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.getAttribute("href")).toBe("/arena");
  });

  it("BottomNav home tab is only current on exactly '/'", () => {
    mockPath = "/";
    render(<BottomNav locale="en" />);
    const current = screen.getByRole("navigation", { name: "Primary navigation" }).querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.getAttribute("href")).toBe("/");
  });

  it("LocaleToggle labels follow the active locale and still switch", () => {
    const onChange = vi.fn();
    render(<LocaleToggle locale="th" onChange={onChange} />);
    expect(screen.getByRole("group", { name: "สลับภาษา" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(onChange).toHaveBeenCalledWith("en");
  });

  it("GameAsset falls back to the SVG placeholder when a custom image fails to load", () => {
    const { container } = render(
      <GameAsset
        slot="cards"
        id="david"
        variant="base"
        alt="David card art"
        manifestOverride={{ "cards/david-base": "/assets/custom/cards/david-base.svg" }}
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "David card art" }));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("SabbathRestModal focuses inside, closes on Escape, and restores focus", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    const { unmount } = render(<SabbathRestModal open locale="en" onClose={onClose} />);

    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("SabbathRestModal traps Tab between first and last control", () => {
    render(<SabbathRestModal open locale="en" onClose={() => {}} onOpenSparring={() => {}} />);
    const buttons = screen.getAllByRole("button");
    const last = buttons[buttons.length - 1]!;
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("SabbathRestModal pulls focus back inside when Tab is pressed from outside the dialog", () => {
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    render(<SabbathRestModal open locale="en" onClose={() => {}} onOpenSparring={() => {}} />);
    outside.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    outside.remove();
  });

  it("FirstTimeTutorialModal dismisses on Escape", () => {
    const onDismiss = vi.fn();
    render(<FirstTimeTutorialModal locale="th" forceOpen onDismiss={onDismiss} />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
