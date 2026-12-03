import { describe, expect, it } from "vitest";
import { defaultTimingConfig } from "../../engine";
import { createComposeController } from "./compose-controller";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";
import {
  alarmMenuItems,
  coreMenuItems,
  phrasesMenuItems,
  updateMenuItems,
  vocabularyMenuItems,
} from "./menu-registry";
import type { MenuItem } from "./menu-registry";

const DOT = 100;
const DASH = 600; // above the 2-unit (480 ms) threshold, below the 7-unit (1680 ms) long hold
const LONG = 2000;
const LETTER_PAUSE = 4 * defaultTimingConfig("keyboard").unitMs + 50;

function key(rig: Rig, pattern: string): void {
  for (const ch of pattern) {
    rig.press(ch === "." ? DOT : DASH);
    rig.settle(100);
  }
}

function letter(rig: Rig, pattern: string): void {
  key(rig, pattern);
  rig.settle(LETTER_PAUSE);
}

describe("compose controller", () => {
  it("keys a letter into the message", () => {
    const rig = createRig();
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    expect(rig.controller.getSnapshot().announcement.text).toBe("Letter I");
  });

  it("starts and stops the hub with its own lifecycle", () => {
    const rig = createRig();
    expect(rig.hub.started).toBe(true);
    rig.controller.stop();
    expect(rig.hub.started).toBe(false);
    expect(rig.hub.stopCount).toBe(1);
  });

  it("requests no frame while idle, and at most one while pending", () => {
    const rig = createRig();
    expect(rig.scheduler.requested).toBe(0);
    rig.press(DOT);
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(LETTER_PAUSE); // commits E, space armed, then word pause
    rig.settle(10_000);
    expect(rig.scheduler.pending).toBe(0);
    const requested = rig.scheduler.requested;
    rig.settle(1000);
    expect(rig.scheduler.requested).toBe(requested);
  });

  it("keeps ticking while a word space is armed, then goes idle", () => {
    const rig = createRig();
    letter(rig, "."); // E
    expect(rig.scheduler.pending).toBe(1);
    rig.settle(9 * 240 + 100);
    expect(rig.scheduler.pending).toBe(0);
    expect(rig.controller.getSnapshot().composer.message).toBe("E ");
  });

  it("opens the menu on a long hold and does not key the hold", () => {
    const rig = createRig();
    rig.press(LONG);
    const menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Close",
    ]);
    expect(menu.index).toBe(0);
    expect(rig.sound.calls).toContain("menuOpened");
    expect(rig.controller.getSnapshot().sequence).toEqual([]);
  });

  it("scans with a tap, wraps, and closes with a long hold", () => {
    const rig = createRig();
    rig.press(LONG);
    rig.press(DOT);
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    for (let i = 0; i < 4; i++) rig.press(DOT);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    rig.press(LONG);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("ignores presses shorter than the minimum press in the menu", () => {
    const rig = createRig();
    rig.press(LONG);
    rig.press(5);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
  });

  it("Speak sends the message to the speaker and the log", () => {
    const rig = createRig();
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    rig.press(LONG);
    rig.press(DOT);
    rig.press(DOT); // Speak
    rig.press(DASH); // choose
    const snap = rig.controller.getSnapshot();
    expect(rig.speaker.spoken).toEqual(["Hi"]);
    expect(snap.composer.log.map((l) => l.text)).toEqual(["Hi"]);
    expect(snap.composer.log[0]?.spokenAt).toBe(rig.wallClock.now());
    expect(snap.composer.message).toBe("");
    expect(snap.menu.open).toBe(false);
    expect(snap.announcement.text).toBe("Spoken: Hi");
    expect(rig.sound.calls).toContain("itemChosen");
  });

  it("reports nothing to say until the next press", () => {
    const rig = createRig();
    rig.press(LONG);
    rig.press(DOT);
    rig.press(DOT);
    rig.press(DASH);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(true);
    expect(rig.speaker.spoken).toEqual([]);
    rig.press(DOT);
    expect(rig.controller.getSnapshot().nothingToSay).toBe(false);
  });

  it("Clear message asks first; long hold cancels, Clear clears", () => {
    const rig = createRig();
    letter(rig, ".-"); // A
    rig.press(LONG);
    for (let i = 0; i < 3; i++) rig.press(DOT);
    rig.press(DASH); // choose Clear message
    let menu = rig.controller.getSnapshot().menu;
    expect(menu.confirming).toBe(true);
    expect(menu.items.map((i) => i.label)).toEqual(["Cancel", "Clear message"]);
    expect(menu.index).toBe(0);
    rig.press(LONG); // cancel by long hold
    menu = rig.controller.getSnapshot().menu;
    expect(menu.open).toBe(true);
    expect(menu.confirming).toBe(false);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(DASH); // Clear message again
    rig.press(DASH); // choose Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    rig.press(DASH);
    rig.press(DOT);
    rig.press(DASH); // Clear
    expect(rig.controller.getSnapshot().composer.message).toBe("");
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("deletes with the keyed command code", () => {
    const rig = createRig();
    letter(rig, ".-"); // A
    letter(rig, ".-.-"); // delete
    expect(rig.controller.getSnapshot().composer.message).toBe("");
  });

  it("re-exposes the alarm request", () => {
    const rig = createRig();
    let count = 0;
    rig.controller.onAlarm(() => count++);
    letter(rig, "...---...");
    expect(count).toBe(1);
  });

  it("rejects an unknown sequence with a cue and a tape entry", () => {
    const rig = createRig();
    letter(rig, "......."); // seven dots matches nothing
    const snap = rig.controller.getSnapshot();
    expect(snap.composer.tape.some((e) => e.kind === "rejected")).toBe(true);
    expect(rig.sound.calls).toContain("rejected");
    expect(snap.composer.message).toBe("");
  });

  it("gives immediate sound feedback on down and up", () => {
    const rig = createRig();
    rig.press(DOT);
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:")).slice(0, 5)).toEqual([
      "ensureRunning",
      "startSidetone",
      "sounderDown",
      "stopSidetone",
      "sounderUp",
    ]);
  });

  it("ignores an up it never saw a down for (the press that left Welcome)", () => {
    const rig = createRig();
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1010 });
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:"))).toEqual([]);
    expect(rig.controller.getSnapshot().composer.tape).toEqual([]);
    expect(rig.scheduler.requested).toBe(0);
  });

  it("keeps adaptive state per source", () => {
    const rig = createRig();
    for (let i = 0; i < 6; i++) {
      rig.press(80, { source: "pointer" });
      rig.press(300, { source: "pointer" });
      rig.settle(2000);
    }
    const pointerTiming = rig.controller.getSnapshot().timing;
    rig.press(DOT, { source: "keyboard" });
    expect(rig.controller.getSnapshot().activeSource).toBe("keyboard");
    expect(rig.controller.getSnapshot().timing.unitMs).toBe(240);
    expect(pointerTiming.unitMs).not.toBe(240);
  });

  it("uses the dot and dash switches in two-switch mode, including in the menu", () => {
    const rig = createRig();
    rig.settings.setKeyingMode("two-switch");
    expect(rig.hub.modes).toContain("two-switch");
    rig.press(DOT, { switchId: "dot" });
    rig.settle(100);
    rig.press(DOT, { switchId: "dash" }); // a short press on the dash switch is still a dash
    rig.settle(100);
    expect(rig.controller.getSnapshot().sequence).toEqual(["dot", "dash"]);
    rig.settle(LETTER_PAUSE);
    expect(rig.controller.getSnapshot().composer.message).toBe("A");
    rig.press(LONG, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    rig.press(DOT, { switchId: "dot" });
    expect(rig.controller.getSnapshot().menu.index).toBe(1);
    rig.press(DOT, { switchId: "dash" }); // dash switch chooses, however briefly
    expect(rig.controller.getSnapshot().composer.message).toBe("");
  });

  it("flags unavailable speech", () => {
    const rig = createRig({ speechAvailable: false });
    expect(rig.controller.getSnapshot().speechUnavailable).toBe(true);
  });

  it("shows the hold start while the switch is down and the letter pause start while waiting", () => {
    const rig = createRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(rig.controller.getSnapshot().pressStartedAt).toBe(1000);
    rig.clock.set(1100);
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1100 });
    expect(rig.controller.getSnapshot().pressStartedAt).toBeNull();
    expect(rig.controller.getSnapshot().letterPauseStartedAt).toBe(1100);
  });
});

describe("compose controller with suggestions", () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  // Ideal timing at the default unit (240 ms), so adaptation keeps the letter pause below the
  // word pause and `letter` never adds a space.
  const DOT = 240;
  const DASH = 720;
  const key = (rig: Rig, pattern: string) => {
    for (const ch of pattern) {
      rig.press(ch === "." ? DOT : DASH);
      rig.settle(240);
    }
  };
  const letter = (rig: Rig, pattern: string) => {
    key(rig, pattern);
    rig.settle(LETTER_PAUSE);
  };

  async function readyRig(options?: Parameters<typeof createRig>[0]): Promise<Rig> {
    const rig = createRig({ suggestions: true, ...options });
    await flush();
    for (let i = 0; i < 20 && rig.controller.getSnapshot().wordListStatus === "loading"; i++)
      rig.scheduler.runFrame();
    expect(rig.controller.getSnapshot().wordListStatus).toBe("ready");
    return rig;
  }

  const W = ".--";
  const T = "-";
  const R = ".-.";
  const A = ".-";
  const N = "-.";
  const AR = ".-.-."; // Speak

  function menuLabels(rig: Rig): string[] {
    return rig.controller.getSnapshot().menu.items.map((i) => i.label);
  }

  function scanTo(rig: Rig, label: string): void {
    for (
      let i = 0;
      i < 12 && menuLabels(rig)[rig.controller.getSnapshot().menu.index] !== label;
      i++
    )
      rig.press(DOT);
    expect(menuLabels(rig)[rig.controller.getSnapshot().menu.index]).toBe(label);
  }

  it("plays the letter cue before computing suggestions on a commit", async () => {
    const rig = await readyRig();
    const service = rig.suggestions as NonNullable<Rig["suggestions"]>;
    const original = service.compute.bind(service);
    const order: string[] = [];
    service.compute = (message) => {
      order.push("compute");
      return original(message);
    };
    key(rig, W);
    rig.sound.calls.length = 0;
    order.length = 0;
    const calls = rig.sound.calls;
    const realLetter = rig.sound.playLetterCommitted;
    rig.sound.playLetterCommitted = () => {
      order.push("letter");
      realLetter();
    };
    rig.settle(LETTER_PAUSE);
    expect(calls).toContain("letter");
    expect(order.indexOf("letter")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("letter")).toBeLessThan(order.indexOf("compute"));
  });

  it("announces the letter, then the suggestions, in one update", async () => {
    const rig = await readyRig();
    letter(rig, W);
    letter(rig, T);
    letter(rig, R);
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr");
    expect(rig.controller.getSnapshot().announcement.text).toBe(
      "Letter R. Suggestions: wtr, shorthand for Water",
    );
    expect(rig.controller.getSnapshot().suggestions.map((s) => s.label)).toEqual([
      "wtr \u2192 Water",
    ]);
  });

  it("announces suggestions at most once per committed letter, and only on change", async () => {
    const rig = await readyRig();
    const texts: string[] = [];
    let lastId = -1;
    rig.controller.subscribe(() => {
      const a = rig.controller.getSnapshot().announcement;
      if (a.id !== lastId) {
        lastId = a.id;
        texts.push(a.text);
      }
    });
    letter(rig, W);
    letter(rig, A);
    const withSuggestions = texts.filter((t) => t.includes("Suggestions:"));
    expect(withSuggestions).toEqual(["Letter W. Suggestions: Water, Want, Was"]);
    expect(texts.filter((t) => t.startsWith("Letter"))).toEqual([
      "Letter W. Suggestions: Water, Want, Was",
      "Letter A",
    ]);
  });

  it("opens the menu on the first suggestion and keeps the items frozen", async () => {
    const rig = await readyRig();
    letter(rig, N);
    rig.press(LONG);
    const before = menuLabels(rig);
    expect(before.slice(0, 3)).toEqual(["Need", "Nurse", "Now"]);
    expect(before.slice(3)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Clear message",
      "Clear learned words",
      "Close",
    ]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    expect(rig.controller.getSnapshot().announcement.text).toBe("Menu open. Need");
    rig.vocabulary?.learnFromSpoken("Nap nap nap nap");
    expect(menuLabels(rig)).toEqual(before);
  });

  it("a stale accept leaves the message alone and says so", async () => {
    const rig = await readyRig();
    letter(rig, W);
    rig.press(LONG);
    expect(menuLabels(rig)[0]).toBe("Water");
    // 120 spoken uses of an unlisted word outrank "water" (rank 1), so the frozen item is stale.
    for (let i = 0; i < 120; i++) rig.vocabulary?.learnFromSpoken("Wig wok wow");
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("W");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("accepting closes the menu, plays item chosen and adds one space", async () => {
    const rig = await readyRig();
    letter(rig, W);
    letter(rig, T);
    letter(rig, R);
    rig.press(LONG);
    expect(rig.controller.getSnapshot().menu.items[0]).toMatchObject({
      label: "wtr \u2192 Water",
      spokenLabel: "wtr, shorthand for Water",
    });
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Water ");
    expect(snapshot.menu.open).toBe(false);
    expect(rig.sound.calls.at(-1)).toBe("itemChosen");
    // "Water " has no next-word history, so no suggestion text is added.
    expect(snapshot.announcement.text).toBe("wtr, shorthand for Water. Menu closed.");
  });

  it("Clear learned words: Cancel and long hold keep, confirm clears and shows the notice until the next press", async () => {
    const rig = await readyRig();
    rig.vocabulary?.learnFromSpoken("Need nurse");
    const learned = () => rig.vocabulary?.getView().learned.size ?? 0;
    expect(learned()).toBe(2);

    rig.press(LONG);
    scanTo(rig, "Clear learned words");
    rig.press(DASH);
    expect(menuLabels(rig)).toEqual(["Cancel", "Clear learned words"]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);
    rig.press(DASH); // Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(menuLabels(rig)[rig.controller.getSnapshot().menu.index]).toBe("Clear learned words");
    expect(learned()).toBe(2);

    rig.press(DASH);
    rig.press(LONG); // long hold leaves the confirmation
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(learned()).toBe(2);

    rig.press(DASH);
    rig.press(DOT);
    rig.press(DASH); // confirm
    const snapshot = rig.controller.getSnapshot();
    expect(learned()).toBe(0);
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.notice).toBe("learned-cleared");
    expect(snapshot.announcement.text).toBe("Learned words cleared. Menu closed.");
    rig.settle(5000);
    expect(rig.controller.getSnapshot().notice).toBe("learned-cleared");
    rig.press(DOT);
    expect(rig.controller.getSnapshot().notice).toBeNull();
  });

  it("learns only from spoken messages", async () => {
    const rig = await readyRig();
    const service = rig.suggestions as NonNullable<Rig["suggestions"]>;
    const learnedTexts: string[] = [];
    const original = service.learn.bind(service);
    service.learn = (text) => {
      learnedTexts.push(text);
      original(text);
    };
    letter(rig, N);
    letter(rig, A);
    rig.press(LONG);
    scanTo(rig, "Delete");
    rig.press(DASH);
    expect(learnedTexts).toEqual([]);
    letter(rig, AR);
    expect(rig.speaker.spoken).toEqual(["N"]);
    expect(learnedTexts).toEqual(["N"]);
    expect(rig.vocabulary?.getView().learned.get("n")).toBe(1);
  });

  it("after an accept, announces the next-word suggestions with the choice", async () => {
    const rig = await readyRig();
    rig.vocabulary?.learnFromSpoken("Need nurse");
    letter(rig, N);
    rig.press(LONG);
    expect(menuLabels(rig)[0]).toBe("Need");
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Need ");
    expect(snapshot.suggestions.map((s) => s.label)).toEqual(["nurse"]);
    expect(snapshot.announcement.text).toBe("Need. Menu closed. Suggestions: nurse");
  });

  // Follow-up (item 2): a shorthand keyed before the word pause stays expandable after it.
  const WORD_PAUSE = 9 * defaultTimingConfig("keyboard").unitMs + 200;

  it("keys WTR, lets the word pause add the space, and accepts Water in place of wtr", async () => {
    const rig = await readyRig();
    letter(rig, W);
    letter(rig, T);
    letter(rig, R);
    rig.settle(WORD_PAUSE);
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr ");
    expect(rig.controller.getSnapshot().suggestions[0]).toMatchObject({
      label: "wtr \u2192 Water",
      replaces: "finished-word",
    });
    rig.press(LONG);
    expect(menuLabels(rig)[rig.controller.getSnapshot().menu.index]).toBe("wtr \u2192 Water");
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Water ");
    expect(snapshot.menu.open).toBe(false);
    expect(rig.sound.calls.at(-1)).toBe("itemChosen");
  });

  it("a stale finished-word accept leaves the message alone and says so", async () => {
    const rig = await readyRig();
    letter(rig, W);
    letter(rig, T);
    letter(rig, R);
    rig.settle(WORD_PAUSE);
    rig.press(LONG);
    expect(menuLabels(rig)[0]).toBe("wtr \u2192 Water");
    // The menu items are frozen. Redefining the shorthand under the open menu makes the frozen
    // "water" no longer fit "Wtr ".
    expect(rig.vocabulary?.addShorthand("wtr", "wait")).toEqual({ ok: true });
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Wtr ");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("the stale check compares replaces: a finished-word accept on a message with no Finished_Word is stale", async () => {
    // A registry item standing in for a finished-word suggestion frozen on "Wtr " when the
    // message is now "Wtr": kind and text match the current expansion, `replaces` does not.
    const staleItem: MenuItem = {
      id: "stale-finished",
      label: "Stale finished water",
      order: 5,
      action: (c) =>
        c.acceptSuggestion({ kind: "expansion", text: "water", replaces: "finished-word" }),
    };
    const rig = await readyRig({ menuRegistry: [...coreMenuItems, staleItem] });
    letter(rig, W);
    letter(rig, T);
    letter(rig, R);
    expect(rig.controller.getSnapshot().composer.message).toBe("Wtr");
    rig.press(LONG);
    scanTo(rig, "Stale finished water");
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("Wtr");
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("That suggestion no longer fits. Menu closed.");
  });

  it("keys normally while the word list is still loading", () => {
    const rig = createRig({ suggestions: { loadWordList: () => new Promise<string>(() => {}) } });
    letter(rig, ".");
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.composer.message).toBe("E");
    expect(snapshot.wordListStatus).toBe("loading");
  });

  it("without a suggestion service behaves as before", () => {
    const rig = createRig();
    letter(rig, W);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.suggestions).toEqual([]);
    expect(snapshot.wordListStatus).toBe("off");
    expect(snapshot.announcement.text).toBe("Letter W");
  });
});

describe("compose controller on a shared session", () => {
  it("a second controller on the same session sees the same Message, log and adaptive state, with an initial Keyer", () => {
    const rig = createRig();
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    letter(rig, ".-.-."); // Speak: "Hi" goes to the log
    letter(rig, "...."); // H
    key(rig, "."); // a pending dot, not yet a letter
    const first = rig.controller.getSnapshot();
    expect(first.composer.message).toBe("H");
    expect(first.sequence).toEqual(["dot"]);
    const adaptive = rig.session.timing("keyboard").adaptive;
    expect(adaptive?.history.length).toBeGreaterThan(0);
    rig.controller.stop();

    const second = createComposeController(rig.deps);
    second.start();
    const snapshot = second.getSnapshot();
    expect(snapshot.composer).toBe(first.composer);
    expect(snapshot.composer.log.map((entry) => entry.text)).toEqual(["Hi"]);
    expect(rig.session.timing("keyboard").adaptive).toBe(adaptive);
    expect(snapshot.timing).toEqual(first.timing);
    // Initial Keyer: no pending sequence, no letter pause, no press, menu closed, nothing ticking.
    expect(snapshot.sequence).toEqual([]);
    expect(snapshot.letterPauseStartedAt).toBeNull();
    expect(snapshot.pressStartedAt).toBeNull();
    expect(snapshot.menu.open).toBe(false);
    expect(rig.scheduler.pending).toBe(0);

    // Keying goes on from the shared Message, and keeps teaching the shared adaptive state.
    letter(rig, ".."); // I
    expect(second.getSnapshot().composer.message).toBe("Hi");
    expect(rig.session.getComposer().message).toBe("Hi");
    expect(rig.session.timing("keyboard").adaptive).not.toBe(adaptive);
    // The stopped controller saw none of it.
    expect(rig.controller.getSnapshot().composer.message).toBe("H");
    second.stop();
  });

  it("does not carry an armed word space into a new controller", () => {
    const rig = createRig();
    letter(rig, "...."); // H, then a word space is armed
    expect(rig.scheduler.pending).toBe(1);
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    rig.settle(10_000);
    expect(second.getSnapshot().composer.message).toBe("H");
    expect(rig.session.getComposer().message).toBe("H");
    second.stop();
  });

  it("starts a new controller with the menu closed when the last one left it open", () => {
    const rig = createRig();
    rig.press(LONG);
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    expect(second.getSnapshot().menu.open).toBe(false);
    // A dot now keys Morse rather than moving through the menu.
    rig.press(DOT);
    expect(second.getSnapshot().sequence).toEqual(["dot"]);
    second.stop();
  });

  it("ignores an up with no matching down", () => {
    const rig = createRig();
    const before = rig.controller.getSnapshot();
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1500 });
    const after = rig.controller.getSnapshot();
    expect(after.composer).toBe(before.composer);
    expect(after.sequence).toEqual([]);
    expect(rig.sound.calls).not.toContain("sounderUp");
    expect(rig.sound.calls).not.toContain("stopSidetone");
    expect(rig.scheduler.pending).toBe(0);
  });

  it("ignores the up of a press that began under the previous controller", () => {
    const rig = createRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    rig.controller.stop();
    const second = createComposeController(rig.deps);
    second.start();
    rig.clock.set(1000 + DASH);
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1000 + DASH });
    rig.settle(LETTER_PAUSE);
    expect(second.getSnapshot().sequence).toEqual([]);
    expect(second.getSnapshot().composer.message).toBe("");
    expect(rig.session.getComposer().tape).toEqual([]);
    second.stop();
  });
});

describe("compose controller interrupt (the Alarm takes the switch)", () => {
  /** A controller on the rig's fake hub plus an `onInterrupt` channel, as a ScreenHub gives. */
  function interruptibleRig() {
    const rig = createRig();
    rig.controller.stop();
    const interruptListeners = new Set<() => void>();
    const hub = {
      subscribe: rig.hub.subscribe,
      start: rig.hub.start,
      stop: rig.hub.stop,
      setSwitchingMode: rig.hub.setSwitchingMode,
      getFirstSource: rig.hub.getFirstSource,
      onInterrupt(listener: () => void) {
        interruptListeners.add(listener);
        return () => void interruptListeners.delete(listener);
      },
    };
    const controller = createComposeController({ ...rig.deps, hub });
    controller.start();
    const interrupt = () => {
      for (const listener of [...interruptListeners]) listener();
    };
    return { rig, controller, interrupt, interruptListeners };
  }

  it("drops the press in flight: its up keys nothing and the sidetone stops at once", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    rig.hub.emit({ type: "down", switchId: "primary", source: "keyboard", timestamp: 1000 });
    expect(controller.getSnapshot().pressStartedAt).toBe(1000);
    rig.sound.calls.length = 0;
    interrupt();
    expect(rig.sound.calls).toEqual(["stopSidetone"]);
    expect(controller.getSnapshot().pressStartedAt).toBeNull();
    rig.clock.set(1000 + DASH);
    rig.hub.emit({ type: "up", switchId: "primary", source: "keyboard", timestamp: 1000 + DASH });
    rig.settle(LETTER_PAUSE);
    expect(controller.getSnapshot().sequence).toEqual([]);
    expect(controller.getSnapshot().composer.message).toBe("");
    expect(controller.getSnapshot().composer.tape).toEqual([]);
    expect(rig.sound.calls).not.toContain("sounderUp");
  });

  it("clears the pending sequence, so no letter is committed afterwards", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    key(rig, "...."); // H, still pending
    expect(controller.getSnapshot().sequence).toHaveLength(4);
    interrupt();
    expect(controller.getSnapshot().sequence).toEqual([]);
    expect(controller.getSnapshot().letterPauseStartedAt).toBeNull();
    expect(rig.scheduler.pending).toBe(0);
    rig.settle(10_000);
    expect(controller.getSnapshot().composer.message).toBe("");
  });

  it("clears an armed word space", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    letter(rig, "."); // E, a word space is armed
    expect(rig.scheduler.pending).toBe(1);
    interrupt();
    expect(rig.scheduler.pending).toBe(0);
    rig.settle(10_000);
    expect(controller.getSnapshot().composer.message).toBe("E");
  });

  it("closes the menu (and a confirmation) without an announcement", () => {
    const { rig, controller, interrupt } = interruptibleRig();
    letter(rig, ".-"); // A
    rig.press(LONG);
    rig.press(DOT);
    rig.press(DOT);
    rig.press(DOT); // Clear message
    rig.press(DASH); // asks first
    expect(controller.getSnapshot().menu.confirming).toBe(true);
    const announcement = controller.getSnapshot().announcement;
    interrupt();
    const snapshot = controller.getSnapshot();
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.menu.confirming).toBe(false);
    expect(snapshot.announcement).toBe(announcement);
    expect(snapshot.composer.message).toBe("A");
    // The next press keys Morse again, not the menu.
    rig.press(DOT);
    expect(controller.getSnapshot().sequence).toEqual(["dot"]);
  });

  it("subscribes only while started", () => {
    const { controller, interruptListeners } = interruptibleRig();
    expect(interruptListeners.size).toBe(1);
    controller.stop();
    expect(interruptListeners.size).toBe(0);
  });

  it("still runs on the plain fake hub, which has no onInterrupt", () => {
    const rig = createRig();
    expect("onInterrupt" in rig.hub).toBe(false);
    letter(rig, "."); // E
    expect(rig.controller.getSnapshot().composer.message).toBe("E");
  });
});

describe("compose controller: Phrases and Alarm in the menu", () => {
  const FULL_REGISTRY = [
    ...coreMenuItems,
    ...vocabularyMenuItems,
    ...phrasesMenuItems,
    ...alarmMenuItems,
  ];
  const labels = (rig: Rig) => rig.controller.getSnapshot().menu.items.map((i) => i.label);
  const highlightedLabel = (rig: Rig) => labels(rig)[rig.controller.getSnapshot().menu.index];
  function scanTo(rig: Rig, label: string): void {
    for (let i = 0; i < 12 && highlightedLabel(rig) !== label; i++) rig.press(DOT);
    expect(highlightedLabel(rig)).toBe(label);
  }

  it("with no suggestions lists Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm, Close", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    rig.press(LONG);
    expect(labels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Close",
    ]);
    expect(rig.controller.getSnapshot().menu.items.find((i) => i.id === "alarm")?.commandHint).toBe(
      "cmd:alarm",
    );
  });

  it('choosing Phrases plays item chosen, closes the menu, then fires onNavigate("phrases") once', () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    letter(rig, "...."); // H
    const seen: { target: string; menuOpen: boolean; cueBefore: boolean }[] = [];
    rig.controller.onNavigate((target) => {
      seen.push({
        target,
        menuOpen: rig.controller.getSnapshot().menu.open,
        cueBefore: rig.sound.calls.includes("itemChosen"),
      });
    });
    rig.press(LONG);
    scanTo(rig, "Phrases");
    rig.sound.calls.length = 0;
    rig.press(DASH);
    expect(seen).toEqual([{ target: "phrases", menuOpen: false, cueBefore: true }]);
    const snapshot = rig.controller.getSnapshot();
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.announcement.text).toBe("Phrases. Menu closed.");
    // The Message is untouched and nothing was spoken.
    expect(snapshot.composer.message).toBe("H");
    expect(rig.speaker.spoken).toEqual([]);
    // A later choice of another item does not navigate again.
    rig.press(LONG);
    rig.press(DASH); // Space
    expect(seen).toHaveLength(1);
  });

  it("an unsubscribed navigation listener is not called", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    let count = 0;
    const off = rig.controller.onNavigate(() => count++);
    off();
    rig.press(LONG);
    scanTo(rig, "Phrases");
    rig.press(DASH);
    expect(count).toBe(0);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("choosing Alarm closes the menu and fires the alarm listeners once, without navigating", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    letter(rig, "...."); // H
    let alarms = 0;
    let navigations = 0;
    rig.controller.onAlarm(() => alarms++);
    rig.controller.onNavigate(() => navigations++);
    rig.press(LONG);
    scanTo(rig, "Alarm");
    rig.press(DASH);
    const snapshot = rig.controller.getSnapshot();
    expect(alarms).toBe(1);
    expect(navigations).toBe(0);
    expect(snapshot.menu.open).toBe(false);
    expect(snapshot.composer.message).toBe("H");
    expect(rig.sound.calls).toContain("itemChosen");
  });

  it("keyed SOS fires the alarm and leaves the Message unchanged and the vocabulary untaught", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY, suggestions: true });
    const service = rig.suggestions as NonNullable<Rig["suggestions"]>;
    const learned: string[] = [];
    const original = service.learn.bind(service);
    service.learn = (text) => {
      learned.push(text);
      original(text);
    };
    let alarms = 0;
    rig.controller.onAlarm(() => alarms++);
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    letter(rig, "...---..."); // SOS
    const snapshot = rig.controller.getSnapshot();
    expect(alarms).toBe(1);
    expect(snapshot.composer.message).toBe("Hi");
    expect(snapshot.composer.log).toEqual([]);
    expect(rig.speaker.spoken).toEqual([]);
    expect(learned).toEqual([]);
    expect(rig.vocabulary?.getView().learned.size).toBe(0);
  });
});

describe("compose controller: the Update_Item (offline-and-deploy)", () => {
  const FULL_REGISTRY = [
    ...coreMenuItems,
    ...vocabularyMenuItems,
    ...phrasesMenuItems,
    ...alarmMenuItems,
  ];
  const labels = (rig: Rig) => rig.controller.getSnapshot().menu.items.map((i) => i.label);
  const highlightedLabel = (rig: Rig) => labels(rig)[rig.controller.getSnapshot().menu.index];
  function scanTo(rig: Rig, label: string): void {
    for (let i = 0; i < 12 && highlightedLabel(rig) !== label; i++) rig.press(DOT);
    expect(highlightedLabel(rig)).toBe(label);
  }
  function updateRig() {
    let waiting = false;
    let reads = 0;
    let applied = 0;
    const rig = createRig({
      menuRegistry: FULL_REGISTRY,
      dynamicMenuItems: () => {
        reads++;
        return waiting ? updateMenuItems(() => applied++) : [];
      },
    });
    return {
      rig,
      setWaiting: (value: boolean) => (waiting = value),
      reads: () => reads,
      applied: () => applied,
    };
  }

  it("reads dynamicMenuItems at each menu open and not while the menu is open", () => {
    const { rig, setWaiting, reads } = updateRig();
    rig.press(LONG);
    expect(reads()).toBe(1);
    expect(labels(rig)).not.toContain("Update ready");
    setWaiting(true);
    rig.press(DOT);
    rig.press(DOT);
    expect(reads()).toBe(1);
    expect(labels(rig)).not.toContain("Update ready");
    expect(rig.controller.getSnapshot().menu.index).toBe(2);
    rig.press(LONG); // close
    rig.press(LONG); // open again
    expect(reads()).toBe(2);
    expect(labels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Update ready",
      "Close",
    ]);
  });

  it("confirms with Cancel first; Cancel and a long hold keep the item and the Message", () => {
    const { rig, setWaiting, applied } = updateRig();
    setWaiting(true);
    letter(rig, "...."); // H
    letter(rig, ".."); // I
    rig.press(LONG);
    scanTo(rig, "Update ready");
    rig.press(DASH);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(true);
    expect(labels(rig)).toEqual(["Cancel", "Update now"]);
    expect(rig.controller.getSnapshot().menu.index).toBe(0);

    rig.press(DASH); // Cancel
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(highlightedLabel(rig)).toBe("Update ready");
    expect(labels(rig)).toContain("Update ready");

    rig.press(DASH);
    rig.press(LONG); // a long hold leaves the confirmation
    expect(rig.controller.getSnapshot().menu.open).toBe(true);
    expect(rig.controller.getSnapshot().menu.confirming).toBe(false);
    expect(labels(rig)).toContain("Update ready");
    expect(rig.controller.getSnapshot().composer.message).toBe("Hi");
    expect(applied()).toBe(0);
  });

  it("Update now calls the action once", () => {
    const { rig, setWaiting, applied } = updateRig();
    setWaiting(true);
    rig.press(LONG);
    scanTo(rig, "Update ready");
    rig.press(DASH);
    rig.press(DOT); // to "Update now"
    expect(highlightedLabel(rig)).toBe("Update now");
    rig.press(DASH);
    expect(applied()).toBe(1);
    expect(rig.controller.getSnapshot().menu.open).toBe(false);
  });

  it("without dynamicMenuItems the menu is unchanged", () => {
    const rig = createRig({ menuRegistry: FULL_REGISTRY });
    rig.press(LONG);
    expect(labels(rig)).toEqual([
      "Space",
      "Delete",
      "Speak",
      "Phrases",
      "Clear message",
      "Clear learned words",
      "Alarm",
      "Close",
    ]);
  });
});
