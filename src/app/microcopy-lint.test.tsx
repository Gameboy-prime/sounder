import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { Screen } from "./App";
import { createServices } from "./services";
import { ALARM_LET_GO_TEXT, alarmSoundBlockedText } from "../ui/alarm/alarm-text";
import { DEFAULT_PRESS_CONTROL } from "../ui/shared/keyboard-detection";
import {
  ALARM_SOUND_UNAVAILABLE_TEXT,
  ALARM_SPEECH_UNAVAILABLE_TEXT,
} from "../ui/alarm/alarm-text";
import { NOTHING_TO_SAY } from "../ui/compose/composer-link";
import {
  EMPTY_LIST_TEXT,
  MEMORY_ONLY_TEXT,
  SPEECH_UNAVAILABLE_TEXT,
} from "../ui/phrases/phrases-text";
import { CANNOT_SAVE, NO_VOICES } from "../ui/settings/settings-text";

/**
 * The words of Sounder, read from the screens as an operator or a partner meets them. The
 * Screen_Set is rendered through the App, every text node and every accessible name is
 * collected, and each is held to one voice: plain sentences, no exclamation marks, the domain's
 * own words, and a next step in every empty or failed place.
 */

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

const TAP_MS = 150;
const HOLD_MS = 800;
const LONG_HOLD_MS = 2500;

function press(type: "keydown" | "keyup"): void {
  window.dispatchEvent(
    new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true }),
  );
}

/** A switch on a clock the test moves by hand, so a tap, a hold and a long hold are exact. */
function virtualSwitch() {
  const base = performance.now();
  let offset = 0;
  const spy = vi.spyOn(performance, "now").mockImplementation(() => base + offset);
  const pressFor = (ms: number) => {
    act(() => press("keydown"));
    offset += ms;
    act(() => press("keyup"));
    offset += 200;
  };
  const highlighted = () => document.querySelector('[data-highlighted="true"]')?.textContent ?? "";
  return {
    tap: () => pressFor(TAP_MS),
    hold: () => pressFor(HOLD_MS),
    longHold: () => pressFor(LONG_HOLD_MS),
    /** Taps until the highlighted item names `label`, as an operator scans. */
    scanTo(label: string) {
      for (let step = 0; step < 24 && !highlighted().includes(label); step++) pressFor(TAP_MS);
      expect(highlighted()).toContain(label);
    },
    restore: () => spy.mockRestore(),
  };
}

/** Every string a person sees, hears from a screen reader or has announced, on the page now. */
function visibleStrings(): string[] {
  const found: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.replace(/\s+/g, " ").trim();
    if (text) found.push(text);
  }
  for (const element of document.body.querySelectorAll("*")) {
    for (const name of ["aria-label", "aria-valuetext", "title", "alt"]) {
      const value = element.getAttribute(name)?.trim();
      if (value) found.push(value);
    }
  }
  return found;
}

// The Screen_Set, each reached the way an operator reaches it.
type Visit = (time: ReturnType<typeof virtualSwitch>) => void;
const VISITS: Readonly<Record<string, { screen?: Screen; visit?: Visit }>> = {
  Welcome: {},
  "the tour, first card": {
    visit: (time) => time.tap(),
  },
  "the tour, last card": {
    visit: (time) => {
      for (let tap = 0; tap < 4; tap++) time.tap();
    },
  },
  "the Welcome choices": {
    visit: (time) => {
      time.tap();
      time.hold();
    },
  },
  Compose: { screen: "compose" },
  "Compose with nothing to say": {
    screen: "compose",
    visit: (time) => {
      time.longHold();
      time.scanTo("Speak");
      time.hold();
    },
  },
  "the Compose menu": { screen: "compose", visit: (time) => time.longHold() },
  "the More list": {
    screen: "compose",
    visit: (time) => {
      time.longHold();
      time.scanTo("More");
      time.hold();
    },
  },
  "a confirmation": {
    screen: "compose",
    visit: (time) => {
      time.longHold();
      time.scanTo("Clear message");
      time.hold();
    },
  },
  Phrases: { screen: "phrases" },
  "editing phrases": {
    screen: "phrases",
    visit: (time) => {
      time.scanTo("Edit phrases");
      time.hold();
    },
  },
  Settings: { screen: "settings" },
  "a Settings group": { screen: "settings", visit: (time) => time.hold() },
  "the lesson list": { screen: "learn" },
  "a lesson": { screen: "learn", visit: (time) => time.hold() },
  About: { screen: "about" },
};

function collect(name: string): string[] {
  const entry = VISITS[name];
  const services = createServices();
  render(<App services={services} initialScreen={entry?.screen} />);
  const time = virtualSwitch();
  try {
    entry?.visit?.(time);
  } finally {
    time.restore();
  }
  return visibleStrings();
}

function collectAlarm(): string[] {
  const services = createServices();
  render(<App services={services} initialScreen="compose" />);
  act(() => services.alarm.raise());
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  return visibleStrings();
}

const SCREENS: Readonly<Record<string, () => string[]>> = {
  ...Object.fromEntries(Object.keys(VISITS).map((name) => [name, () => collect(name)])),
  "the Alarm overlay": collectAlarm,
};

/** Interface names that start a sentence, so a verb before one is not a title-case phrase. */
const ITEM_NAMES = [
  "Speak",
  "Phrases",
  "Delete",
  "Space",
  "Close",
  "Back",
  "Cancel",
  "Settings",
  "Learn",
  "About",
  "More",
  "Menu",
  "Compose",
  "Stop alarm",
  "Add current message",
  "Edit phrases",
  "Restore defaults",
  "Start talking",
  "Clear message",
  "Sounder",
];

/** Proper names, in full, that may start with capitals. */
const PROPER_NAMES = [
  "Samuel Morse",
  "Atkinson Hyperlegible",
  "IBM Plex Mono",
  "Braille Institute",
  "Undercase Type",
  "Otherwise Bad Words",
  "America",
  "SIL Open Font Licence",
  "Open Font Licence",
  "Font Licence",
  "Face Landmarker",
  "God",
];

const TITLE_CASE = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g;
const BANNED = /\b(users?|patients?|sufferers?|clicks?|clicked|clicking|buttons?)\b/i;
/**
 * The one place "click" is right: a laptop's mouse on the brass key ("Space bar or click",
 * "click the brass key"). It is never the word for the switch, so no other use passes.
 */
const MOUSE_ON_THE_KEY = /\bor click\b|\bclick the brass key\b/gi;

function hasBannedWord(text: string): boolean {
  return BANNED.test(text.replace(MOUSE_ON_THE_KEY, " "));
}

function titleCaseIn(text: string): string[] {
  let cleaned = text;
  for (const name of [...PROPER_NAMES, ...ITEM_NAMES]) cleaned = cleaned.split(name).join(" ");
  return cleaned.match(TITLE_CASE) ?? [];
}

describe("microcopy: one voice on every screen", () => {
  for (const [name, read] of Object.entries(SCREENS)) {
    describe(name, () => {
      it("has no exclamation mark", () => {
        expect(read().filter((text) => text.includes("!"))).toEqual([]);
      });

      it("has no title-case phrase", () => {
        expect(read().flatMap(titleCaseIn)).toEqual([]);
      });

      it("never calls the operator a user or the switch a button", () => {
        expect(read().filter(hasBannedWord)).toEqual([]);
      });
    });
  }
});

/** The first words of a sentence that tells a person what to do. */
const ACTION_PHRASES = [
  "Tap ",
  "Press ",
  "Touch ",
  "Key ",
  "Choose ",
  "Hold ",
  "Long hold ",
  "Add ",
  "Allow ",
  "Show ",
  "Write ",
  "Delete ",
  "Reload",
  "Let go",
  "Turn ",
  "Use ",
];

function hasNextStep(text: string): boolean {
  return ACTION_PHRASES.some((phrase) => text.includes(phrase));
}

describe("microcopy: every empty or failed place says what to do next", () => {
  const rendered = (selector: string) => () => {
    collect("Compose");
    return [...document.querySelectorAll(selector)].map((element) => element.textContent ?? "");
  };

  const PLACES: Readonly<Record<string, () => readonly string[]>> = {
    "the empty tape": rendered(".tape__empty"),
    "the empty message line": rendered(".message__prompt"),
    "the empty log": rendered(".log__empty"),
    "nothing to say": () => [NOTHING_TO_SAY],
    "no phrases yet": () => [EMPTY_LIST_TEXT],
    "no speech voices": () => [NO_VOICES],
    "settings that cannot be saved": () => [CANNOT_SAVE],
    "phrases that cannot be saved": () => [MEMORY_ONLY_TEXT],
    "phrases that cannot be spoken": () => [SPEECH_UNAVAILABLE_TEXT],
    "an alarm sound that cannot play": () => [ALARM_SOUND_UNAVAILABLE_TEXT],
    "an alarm sound that is blocked": () => [alarmSoundBlockedText(DEFAULT_PRESS_CONTROL)],
    "an alarm that cannot speak": () => [ALARM_SPEECH_UNAVAILABLE_TEXT],
    "a press that began before the alarm": () => [ALARM_LET_GO_TEXT],
  };

  for (const [name, read] of Object.entries(PLACES)) {
    it(`${name}: names a next step and no banned word`, () => {
      const texts = read();
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(hasNextStep(text), text).toBe(true);
        expect(hasBannedWord(text), text).toBe(false);
      }
    });
  }
});
