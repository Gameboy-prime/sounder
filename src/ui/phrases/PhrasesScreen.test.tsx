import { act, cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../data";
import { PhrasesScreen } from "./PhrasesScreen";
import { EMPTY_LIST_TEXT, MEMORY_ONLY_TEXT, SPEECH_UNAVAILABLE_TEXT } from "./phrases-text";
import { createPhrasesRig } from "./test-helpers";
import type { PhrasesRig } from "./test-helpers";

afterEach(cleanup);

function mount(rig: PhrasesRig, onLeave?: () => void) {
  return render(<PhrasesScreen deps={rig.deps} {...(onLeave ? { onLeave } : {})} />);
}

/** Presses through the rig's hub inside act, so React re-renders. */
function act3(rig: PhrasesRig, ...gestures: ("tap" | "hold" | "longHold")[]) {
  for (const g of gestures) act(() => rig[g]());
}

function itemLabels(): string[] {
  return screen.getAllByTestId("scan-item-label").map((el) => el.textContent ?? "");
}

function highlightedLabel(): string | null {
  const item = screen
    .getAllByTestId("scan-item")
    .find((el) => el.dataset["highlighted"] === "true");
  return item?.querySelector("[data-testid='scan-item-label']")?.textContent ?? null;
}

describe("PhrasesScreen", () => {
  it("shows the header titled Phrases, the visible title and the list with the first item highlighted", () => {
    const rig = createPhrasesRig({ start: false });
    mount(rig);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Phrases");
    expect(screen.getByTestId("phrases-title").textContent).toBe("Phrases");
    expect(screen.getByRole("listbox", { name: "Phrases" })).toBeTruthy();
    expect(itemLabels()).toEqual([...DEFAULT_PHRASES, "Edit phrases", "Back"]);
    expect(highlightedLabel()).toBe("Yes");
    expect(
      screen.getAllByTestId("scan-item").filter((el) => el.dataset["highlighted"] === "true"),
    ).toHaveLength(1);
  });

  it("shows the empty-list line while the list is empty, and not otherwise", () => {
    const rig = createPhrasesRig({ start: false, phrases: [] });
    mount(rig);
    expect(screen.getByTestId("phrases-empty").textContent).toBe(EMPTY_LIST_TEXT);
    expect(itemLabels()).toEqual(["Edit phrases", "Back"]);
    cleanup();
    mount(createPhrasesRig({ start: false }));
    expect(screen.queryByTestId("phrases-empty")).toBeNull();
  });

  it('shows the "Last spoken" line after speaking, and the spoken announcement', () => {
    const rig = createPhrasesRig({ start: false });
    mount(rig);
    expect(screen.queryByTestId("last-said")).toBeNull();
    act3(rig, "tap", "tap", "hold");
    expect(rig.speaker.spoken).toEqual(["Thank you"]);
    const lastSaid = screen.getByTestId("last-said");
    expect(lastSaid.textContent).toContain("Last spoken");
    expect(lastSaid.textContent).toContain("Thank you");
    expect(screen.getByTestId("live-region").textContent).toBe("Spoken: Thank you");
    expect(screen.getByTestId("phrases-status").textContent).toBe("Spoken: Thank you");
    expect(highlightedLabel()).toBe("Thank you");
  });

  it("shows the speech-unavailable notice and still logs and shows the phrase", () => {
    const rig = createPhrasesRig({ start: false, speechAvailable: false });
    mount(rig);
    expect(screen.getByTestId("speech-unavailable").textContent).toBe(SPEECH_UNAVAILABLE_TEXT);
    act3(rig, "hold");
    expect(screen.getByTestId("last-said").textContent).toContain("Yes");
    expect(rig.session.getComposer().log.map((e) => e.text)).toEqual(["Yes"]);
  });

  it("shows the memory-only notice when phrases cannot be saved, and not otherwise", () => {
    const rig = createPhrasesRig({ start: false, storage: null });
    mount(rig);
    expect(screen.getByTestId("memory-only").textContent).toBe(MEMORY_ONLY_TEXT);
    cleanup();
    mount(createPhrasesRig({ start: false }));
    expect(screen.queryByTestId("memory-only")).toBeNull();
    expect(screen.queryByTestId("speech-unavailable")).toBeNull();
  });

  it("labels the hold-meter zones Next, Choose and Back, and the key with the scan gestures", () => {
    const rig = createPhrasesRig({ start: false });
    const { container } = mount(rig);
    const zones = [...container.querySelectorAll("[data-zone-name]")].map((el) => el.textContent);
    expect(zones).toEqual(["Next", "Choose", "Back"]);
    expect(container.querySelector(".brass-key__hint")?.textContent).toBe(
      "Tap: next · Hold: choose · Hold longer: back",
    );
  });

  it("moves the key and the meter on down and up", () => {
    const rig = createPhrasesRig({ start: false });
    const { container } = mount(rig);
    const key = () => container.querySelector(".brass-key");
    act(() =>
      rig.hub.emit({
        type: "down",
        switchId: "primary",
        source: "keyboard",
        timestamp: rig.clock.now(),
      }),
    );
    expect(key()?.getAttribute("data-pressed")).toBe("true");
    expect(container.querySelector(".hold-meter")?.getAttribute("data-zone")).toBe("dot");
    act(() =>
      rig.hub.emit({
        type: "up",
        switchId: "primary",
        source: "keyboard",
        timestamp: rig.clock.now() + rig.ms.tap,
      }),
    );
    expect(key()?.getAttribute("data-pressed")).toBe("false");
    expect(container.querySelector(".hold-meter")?.getAttribute("data-zone")).toBe("none");
  });

  it("leaves Add current message out when the Message is empty, and keeps the reason for a screen reader", () => {
    const rig = createPhrasesRig({ start: false });
    mount(rig);
    expect(itemLabels()).not.toContain("Add current message");
    const note = screen.getByTestId("phrases-unavailable");
    expect(note.textContent).toBe(
      "Add current message is not available. Nothing to add. Write a message in Compose first.",
    );
    // Read by a screen reader, not drawn: the list shows only what can be chosen.
    expect(note.className).toContain("sr-only");
  });

  it("offers Add current message, and no note, when there is a Message to add", () => {
    const rig = createPhrasesRig({ start: false, message: "Hi" });
    mount(rig);
    expect(itemLabels()).toContain("Add current message");
    expect(screen.queryByTestId("phrases-unavailable")).toBeNull();
  });

  it("every item the highlight reaches in the list can be chosen", () => {
    const rig = createPhrasesRig({ start: false });
    mount(rig);
    for (let i = 0; i < itemLabels().length; i++) {
      const item = screen
        .getAllByTestId("scan-item")
        .find((el) => el.dataset["highlighted"] === "true");
      expect(item?.getAttribute("aria-disabled")).toBeNull();
      act3(rig, "tap");
    }
  });

  it("walks to a confirmation with Cancel first and calls onLeave from the top list", () => {
    const rig = createPhrasesRig({ start: false });
    let left = 0;
    mount(rig, () => left++);
    for (let i = 0; i < DEFAULT_PHRASES.length; i++) act3(rig, "tap");
    act3(rig, "hold");
    expect(screen.getByTestId("phrases-title").textContent).toBe("Edit phrases");
    // "Yes" is the first phrase, so its actions start at Delete (Move up is left out).
    act3(rig, "hold", "hold");
    expect(screen.getByTestId("phrases-title").textContent).toBe('Delete "Yes"?');
    expect(itemLabels()).toEqual(["Cancel", "Delete"]);
    expect(highlightedLabel()).toBe("Cancel");
    act3(rig, "longHold", "longHold", "longHold");
    expect(screen.getByTestId("phrases-title").textContent).toBe("Phrases");
    expect(left).toBe(0);
    act3(rig, "longHold");
    expect(left).toBe(1);
  });

  it("uses tokens only and gives the key at least a third of the viewport height", () => {
    const css = readFileSync(join(__dirname, "phrases.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\brgba?\(|\bhsla?\(/i);
    // Changed in final-polish: Phrases shares the key rule of the other scan-list screens.
    const shared = readFileSync(join(process.cwd(), "src/ui/shared/switch-screen.css"), "utf8");
    expect(shared).toMatch(
      /\.switch-screen \.brass-key\s*\{[^}]*min-height:\s*calc\(100dvh \/ 3\)/,
    );
  });
});
