import { describe, expect, it } from "vitest";
import { defaultTimingConfig } from "../../engine";
import { createRig } from "./test-helpers";
import type { Rig } from "./test-helpers";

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
    expect(menu.items.map((i) => i.label)).toEqual(["Space", "Delete", "Speak", "Clear message", "Close"]);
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
    expect(rig.sound.calls.filter((c) => !c.startsWith("mode:")).slice(0, 5)).toEqual(["ensureRunning", "startSidetone", "sounderDown", "stopSidetone", "sounderUp"]);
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
    for (let i = 0; i < 20 && rig.controller.getSnapshot().wordListStatus === "loading"; i++) rig.scheduler.runFrame();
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
    for (let i = 0; i < 12 && menuLabels(rig)[rig.controller.getSnapshot().menu.index] !== label; i++) rig.press(DOT);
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
    expect(rig.controller.getSnapshot().announcement.text).toBe("Letter R. Suggestions: wtr, shorthand for Water");
    expect(rig.controller.getSnapshot().suggestions.map((s) => s.label)).toEqual(["wtr \u2192 Water"]);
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
    expect(texts.filter((t) => t.startsWith("Letter"))).toEqual(["Letter W. Suggestions: Water, Want, Was", "Letter A"]);
  });

  it("opens the menu on the first suggestion and keeps the items frozen", async () => {
    const rig = await readyRig();
    letter(rig, N);
    rig.press(LONG);
    const before = menuLabels(rig);
    expect(before.slice(0, 3)).toEqual(["Need", "Nurse", "Now"]);
    expect(before.slice(3)).toEqual(["Space", "Delete", "Speak", "Clear message", "Clear learned words", "Close"]);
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
    expect(rig.controller.getSnapshot().menu.items[0]).toMatchObject({ label: "wtr \u2192 Water", spokenLabel: "wtr, shorthand for Water" });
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
