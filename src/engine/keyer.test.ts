import { describe, it, expect } from "vitest";
import { reduce, initialKeyerState } from "./keyer.js";
import { resetAdaptive } from "./adaptive.js";
import { defaultTimingConfig } from "./config.js";

import type { TimingConfig, KeyerState, KeyerOutput, AdaptiveState } from "./types.js";

// ---------------------------------------------------------------------------
// Test configuration: unitMs=100 for easy arithmetic
// ---------------------------------------------------------------------------

const CONFIG: TimingConfig = {
  unitMs: 100,
  dotDashThresholdUnits: 2, // dot/dash threshold = 200 ms
  longHoldThresholdUnits: 7, // long-hold = 700 ms
  letterPauseUnits: 4, // letter pause = 400 ms
  wordPauseUnits: 9, // word pause = 900 ms
  minimumPressMs: 30,
};

function outputs(result: ReturnType<typeof reduce>): KeyerOutput[] {
  return [...result.outputs];
}

// Helper: run a sequence of events and collect all outputs
function runEvents(
  events: Array<{ type: "down" | "up" | "tick"; timestamp: number; switchId?: string }>,
  config = CONFIG,
  initialState?: KeyerState,
) {
  let s = initialState ?? initialKeyerState();
  const allOutputs: KeyerOutput[] = [];
  for (const e of events) {
    const r = reduce(s, e, config, null);
    s = r.state;
    allOutputs.push(...r.outputs);
  }
  return { finalState: s, outputs: allOutputs };
}

// ---------------------------------------------------------------------------
// Element output on up event
// ---------------------------------------------------------------------------

describe("element output", () => {
  it("a dot press emits an element output of kind 'dot' at the up event", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "up", timestamp: 80 }, CONFIG, null); // 80ms < 200ms → dot
    const elems = outputs(r2).filter((o) => o.type === "element");
    expect(elems).toHaveLength(1);
    expect(elems[0]).toMatchObject({ type: "element", value: "dot" });
  });

  it("a dash press emits an element output of kind 'dash' at the up event", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "up", timestamp: 300 }, CONFIG, null); // 300ms ≥ 200ms, < 700ms → dash
    const elems = outputs(r2).filter((o) => o.type === "element");
    expect(elems).toHaveLength(1);
    expect(elems[0]).toMatchObject({ type: "element", value: "dash" });
  });

  it("element output carries the full sequence after appending", () => {
    // Key dot then dash; second element output should carry ["dot","dash"]
    const { outputs: allOut } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 }, // dot
      { type: "down", timestamp: 200 },
      { type: "up", timestamp: 500 }, // dash
    ]);
    const elems = allOut.filter((o) => o.type === "element");
    expect(elems).toHaveLength(2);
    expect((elems[1] as Extract<KeyerOutput, { type: "element" }>).sequence).toEqual([
      "dot",
      "dash",
    ]);
  });
});

// ---------------------------------------------------------------------------
// Character emission after letter pause
// ---------------------------------------------------------------------------

describe("character emission", () => {
  it("tick after letter pause emits a character", () => {
    // Key 'A' (.-) then wait for letter pause
    const { outputs: allOut } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 }, // dot
      { type: "down", timestamp: 200 },
      { type: "up", timestamp: 500 }, // dash
      { type: "tick", timestamp: 1000 }, // 500ms gap ≥ 400ms letter pause
    ]);
    const chars = allOut.filter((o) => o.type === "character");
    expect(chars).toHaveLength(1);
    expect((chars[0] as Extract<KeyerOutput, { type: "character" }>).value).toBe("A");
  });

  it("SOS sequence emits a command output with cmd:alarm", () => {
    // ...---...  = S O S
    const events: Array<{ type: "down" | "up" | "tick"; timestamp: number }> = [];
    let t = 0;
    // S = ...
    for (let i = 0; i < 3; i++) {
      events.push({ type: "down", timestamp: t });
      t += 80; // dot
      events.push({ type: "up", timestamp: t });
      t += 100;
    }
    // O = ---
    for (let i = 0; i < 3; i++) {
      events.push({ type: "down", timestamp: t });
      t += 300; // dash
      events.push({ type: "up", timestamp: t });
      t += 100;
    }
    // S = ...
    for (let i = 0; i < 3; i++) {
      events.push({ type: "down", timestamp: t });
      t += 80;
      events.push({ type: "up", timestamp: t });
      t += 100;
    }
    // Letter pause tick
    events.push({ type: "tick", timestamp: t + 500 });

    const { outputs: allOut } = runEvents(events);
    const cmds = allOut.filter((o) => o.type === "command");
    expect(cmds).toHaveLength(1);
    expect((cmds[0] as Extract<KeyerOutput, { type: "command" }>).value).toBe("cmd:alarm");
  });

  it("unknown sequence emits a rejected output carrying the sequence", () => {
    // Five dashes (-----) = '0', so use 6 dashes which is not in the table
    const events: Array<{ type: "down" | "up" | "tick"; timestamp: number }> = [];
    let t = 0;
    for (let i = 0; i < 6; i++) {
      events.push({ type: "down", timestamp: t });
      t += 300;
      events.push({ type: "up", timestamp: t });
      t += 100;
    }
    events.push({ type: "tick", timestamp: t + 500 });

    const { outputs: allOut } = runEvents(events);
    const rejected = allOut.filter((o) => o.type === "rejected");
    expect(rejected).toHaveLength(1);
    const rejection = rejected[0] as Extract<KeyerOutput, { type: "rejected" }>;
    expect(rejection.sequence).toHaveLength(6);
    expect(rejection.sequence.every((e) => e === "dash")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Long hold
// ---------------------------------------------------------------------------

describe("long hold", () => {
  it("long hold emits long-hold output", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "up", timestamp: 800 }, CONFIG, null); // ≥ 700ms
    const lh = outputs(r2).filter((o) => o.type === "long-hold");
    expect(lh).toHaveLength(1);
  });

  it("long hold with pending sequence commits the sequence first, then emits long-hold", () => {
    // Key a dot, then long-hold
    const { outputs: allOut } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 }, // dot → E (single dot)
      { type: "down", timestamp: 200 },
      { type: "up", timestamp: 1000 }, // 800ms ≥ 700ms → long-hold
    ]);
    // Should see: element(dot), then either character or rejected, then long-hold
    const types = allOut.map((o) => o.type);
    expect(types).toContain("long-hold");
    // long-hold must come after any character/rejected
    const lhIdx = types.lastIndexOf("long-hold");
    const charIdx = types.lastIndexOf("character");
    const rejIdx = types.lastIndexOf("rejected");
    const commitIdx = Math.max(charIdx, rejIdx);
    if (commitIdx >= 0) {
      expect(lhIdx).toBeGreaterThan(commitIdx);
    }
  });

  it("long hold with empty sequence emits only long-hold", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "up", timestamp: 800 }, CONFIG, null);
    const out = outputs(r2);
    expect(out.map((o) => o.type)).toEqual(["long-hold"]);
  });
});

// ---------------------------------------------------------------------------
// Ignored presses
// ---------------------------------------------------------------------------

describe("ignored presses", () => {
  it("press shorter than minimumPressMs emits no output", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "up", timestamp: 10 }, CONFIG, null); // 10ms < 30ms
    expect(outputs(r2)).toHaveLength(0);
  });

  it("second down before up is ignored and does not change lastDownTime", () => {
    const r1 = reduce(initialKeyerState(), { type: "down", timestamp: 0 }, CONFIG, null);
    const r2 = reduce(r1.state, { type: "down", timestamp: 50 }, CONFIG, null);
    expect(r2.state.lastDownTime).toBe(0); // unchanged from first down
    expect(outputs(r2)).toHaveLength(0);
  });

  it("unmatched up (no preceding down) is ignored", () => {
    const r = reduce(initialKeyerState(), { type: "up", timestamp: 100 }, CONFIG, null);
    expect(outputs(r)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Space / word pause
// ---------------------------------------------------------------------------

describe("word pause", () => {
  it("tick after word pause emits a space output", () => {
    // Key 'E' (single dot), wait for letter pause, then wait for word pause
    const { outputs: allOut } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 },
      { type: "tick", timestamp: 500 }, // letter pause fires (≥400ms) and commits 'E'
      { type: "tick", timestamp: 1000 }, // word pause fires (≥900ms from last up)
    ]);
    const spaces = allOut.filter((o) => o.type === "space");
    expect(spaces).toHaveLength(1);
  });

  it("no space emitted before the first character", () => {
    // Start fresh, tick immediately at word pause interval
    const { outputs: allOut } = runEvents([{ type: "tick", timestamp: 2000 }]);
    const spaces = allOut.filter((o) => o.type === "space");
    expect(spaces).toHaveLength(0);
  });

  it("at most one space per inter-word gap", () => {
    // Key 'E', commit it, then send multiple ticks past word pause
    const { outputs: allOut } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 },
      { type: "tick", timestamp: 500 }, // commits 'E'
      { type: "tick", timestamp: 1000 }, // word pause fires → space
      { type: "tick", timestamp: 1500 }, // already emitted space; no second one
      { type: "tick", timestamp: 2000 },
    ]);
    const spaces = allOut.filter((o) => o.type === "space");
    expect(spaces).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Two-switch mode
// ---------------------------------------------------------------------------

describe("two-switch mode", () => {
  const twoSwitchState = initialKeyerState({ twoSwitch: true, dotSwitchId: "left" });

  it("dot switch always produces a dot element regardless of duration", () => {
    // Press dot switch for 400ms (longer than dash threshold) — should still be dot
    const r1 = reduce(
      twoSwitchState,
      { type: "down", timestamp: 0, switchId: "left" },
      CONFIG,
      null,
    );
    const r2 = reduce(r1.state, { type: "up", timestamp: 400, switchId: "left" }, CONFIG, null);
    const elems = outputs(r2).filter((o) => o.type === "element");
    expect(elems).toHaveLength(1);
    expect((elems[0] as Extract<KeyerOutput, { type: "element" }>).value).toBe("dot");
  });

  it("dash switch always produces a dash element regardless of duration", () => {
    // Press dash switch for 80ms (shorter than dot threshold) — should still be dash
    const r1 = reduce(
      twoSwitchState,
      { type: "down", timestamp: 0, switchId: "right" },
      CONFIG,
      null,
    );
    const r2 = reduce(r1.state, { type: "up", timestamp: 80, switchId: "right" }, CONFIG, null);
    const elems = outputs(r2).filter((o) => o.type === "element");
    expect(elems).toHaveLength(1);
    expect((elems[0] as Extract<KeyerOutput, { type: "element" }>).value).toBe("dash");
  });

  it("long-hold applies to dot switch when duration meets threshold", () => {
    // Press dot switch for 800ms ≥ 700ms long-hold threshold
    const r1 = reduce(
      twoSwitchState,
      { type: "down", timestamp: 0, switchId: "left" },
      CONFIG,
      null,
    );
    const r2 = reduce(r1.state, { type: "up", timestamp: 800, switchId: "left" }, CONFIG, null);
    const lh = outputs(r2).filter((o) => o.type === "long-hold");
    expect(lh).toHaveLength(1);
  });

  it("long-hold applies to dash switch when duration meets threshold", () => {
    const r1 = reduce(
      twoSwitchState,
      { type: "down", timestamp: 0, switchId: "right" },
      CONFIG,
      null,
    );
    const r2 = reduce(r1.state, { type: "up", timestamp: 800, switchId: "right" }, CONFIG, null);
    const lh = outputs(r2).filter((o) => o.type === "long-hold");
    expect(lh).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Regressions found in review
// ---------------------------------------------------------------------------

/** Key a sequence of elements at unit 100 starting at `t`; returns events and end time. */
function keySequence(seq: string, start: number) {
  const events: Array<{ type: "down" | "up"; timestamp: number }> = [];
  let t = start;
  [...seq].forEach((c, i) => {
    events.push({ type: "down", timestamp: t });
    t += c === "." ? 80 : 300;
    events.push({ type: "up", timestamp: t });
    if (i < seq.length - 1) t += 100;
  });
  return { events, end: t };
}

describe("regression: no timing space after a command", () => {
  it("a Delete command followed by a long pause adds no space", () => {
    const e = keySequence("..", 0); // I
    const del = keySequence(".-.-", e.end + 600); // delete-char, after a letter pause
    const { outputs: out } = runEvents([
      ...e.events,
      ...del.events,
      { type: "tick", timestamp: del.end + 3000 },
    ]);
    expect(out.filter((o) => o.type !== "element").map((o) => o.type)).toEqual([
      "character",
      "command",
    ]);
  });

  it("a Space command followed by a long pause gives exactly one space (the command)", () => {
    const e = keySequence(".", 0); // E
    const sp = keySequence("..--", e.end + 600); // space command, before the word pause
    const { outputs: out } = runEvents([
      ...e.events,
      ...sp.events,
      { type: "tick", timestamp: sp.end + 3000 },
    ]);
    expect(out.filter((o) => o.type === "space")).toHaveLength(0);
    expect(out.filter((o) => o.type === "command")).toHaveLength(1);
  });
});

describe("regression: an ignored press leaves timing alone", () => {
  it("a bounce during the letter pause does not delay the commit", () => {
    const { outputs: out } = runEvents([
      { type: "down", timestamp: 0 },
      { type: "up", timestamp: 80 }, // dot
      { type: "down", timestamp: 300 },
      { type: "up", timestamp: 310 }, // 10 ms bounce, ignored
      { type: "tick", timestamp: 500 }, // 420 ms after the dot: letter pause has passed
    ]);
    const chars = out.filter((o) => o.type === "character");
    expect(chars).toHaveLength(1);
    expect(chars[0]).toMatchObject({ value: "E", timestamp: 480 });
  });
});

describe("word pause off", () => {
  it("never adds a timing space, and re-enabling it adds no retroactive space", () => {
    const off: TimingConfig = { ...CONFIG, wordPauseUnits: null };
    let s = initialKeyerState();
    const all: KeyerOutput[] = [];
    const step = (e: { type: "down" | "up" | "tick"; timestamp: number }, config: TimingConfig) => {
      const r = reduce(s, e, config, null);
      s = r.state;
      all.push(...r.outputs);
    };
    step({ type: "down", timestamp: 0 }, off);
    step({ type: "up", timestamp: 80 }, off);
    step({ type: "tick", timestamp: 5000 }, off); // commits E, no space
    step({ type: "tick", timestamp: 6000 }, CONFIG); // word pause back on
    expect(all.filter((o) => o.type === "character")).toHaveLength(1);
    expect(all.filter((o) => o.type === "space")).toHaveLength(0);
  });
});

describe("two-switch boundaries", () => {
  const twoSwitch = initialKeyerState({ twoSwitch: true, dotSwitchId: "left" });

  it("a press measured at exactly the long hold is a long hold on either switch", () => {
    for (const switchId of ["left", "right"]) {
      const r1 = reduce(twoSwitch, { type: "down", timestamp: 1000, switchId }, CONFIG, null);
      const r2 = reduce(r1.state, { type: "up", timestamp: 1700, switchId }, CONFIG, null);
      expect(outputs(r2).map((o) => o.type)).toEqual(["long-hold"]);
    }
  });

  it("a press measured just under the minimum press is ignored on either switch", () => {
    for (const switchId of ["left", "right"]) {
      const r1 = reduce(twoSwitch, { type: "down", timestamp: 1000, switchId }, CONFIG, null);
      const r2 = reduce(r1.state, { type: "up", timestamp: 1029.999, switchId }, CONFIG, null);
      expect(outputs(r2)).toHaveLength(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Regression: Farnsworth spacing
//
// Reported in hands-on review: with quick 120 ms dots and about a second
// between letters, every letter got a space, because the word pause scaled
// down with the learned unit to 9 × 120 = 1080 ms. With the pause floor the
// word pause stays at its configured 9 × 240 = 2160 ms.
// ---------------------------------------------------------------------------

describe("regression: Farnsworth spacing", () => {
  const MORSE: Record<string, string> = {
    M: "--",
    O: "---",
    R: ".-.",
    S: "...",
    E: ".",
    H: "....",
    L: ".-..",
  };

  /**
   * Key letters with 120 ms dots, 360 ms dashes, 120 ms gaps inside a letter
   * and `letterGap` ms from the last up of one letter to the first down of the
   * next, with a tick every 100 ms during each letter gap (as the app sends).
   */
  function keyLetters(letters: string, start: number, letterGap: number) {
    const events: Array<{ type: "down" | "up" | "tick"; timestamp: number }> = [];
    let t = start;
    [...letters].forEach((letter, li) => {
      const code = MORSE[letter] ?? "";
      [...code].forEach((c, i) => {
        events.push({ type: "down", timestamp: t });
        t += c === "." ? 120 : 360;
        events.push({ type: "up", timestamp: t });
        if (i < code.length - 1) t += 120;
      });
      if (li < letters.length - 1) {
        for (let k = 100; k < letterGap; k += 100) events.push({ type: "tick", timestamp: t + k });
        t += letterGap;
      }
    });
    return { events, end: t };
  }

  it("letters 1100 ms apart get no space after a fast warm-up; a 2400 ms pause gives one space", () => {
    const config = defaultTimingConfig("keyboard"); // unit 240 ms
    let state = initialKeyerState();
    let adaptive: AdaptiveState | null = resetAdaptive(config); // adaptation on
    const out: KeyerOutput[] = [];
    const feed = (events: ReadonlyArray<{ type: "down" | "up" | "tick"; timestamp: number }>) => {
      for (const e of events) {
        const r = reduce(state, e, config, adaptive);
        state = r.state;
        adaptive = r.adaptive;
        out.push(...r.outputs);
      }
    };

    // Warm-up: MORSE is 12 presses, 6 dots and 6 dashes. Until calibration
    // the configured 480 ms threshold reads the 360 ms dashes as dots, so the
    // warm-up's own text is not checked.
    const warmUp = keyLetters("MORSE", 0, 1100);
    feed(warmUp.events);
    feed([{ type: "tick", timestamp: warmUp.end + 1000 }]); // commits the last warm-up letter
    expect(adaptive?.history).toHaveLength(12);
    expect(adaptive?.calibrated).toBe(true);
    expect(adaptive?.unitEstimate).toBe(120);
    out.length = 0;

    // Then several letters, each 1100 ms after the last up of the one before.
    const text = keyLetters("HELLO", warmUp.end + 1100, 1100);
    feed(text.events);
    feed([{ type: "tick", timestamp: text.end + 1100 }]);

    const written = out
      .map((o) => (o.type === "character" ? o.value : o.type === "space" ? " " : ""))
      .join("");
    expect(written).toBe("HELLO");
    expect(out.some((o) => o.type === "space")).toBe(false);
    expect(out.some((o) => o.type === "rejected")).toBe(false);

    // A 2400 ms pause after the last letter gives exactly one space.
    for (let k = 1200; k <= 2400; k += 100) feed([{ type: "tick", timestamp: text.end + k }]);
    expect(out.filter((o) => o.type === "space")).toHaveLength(1);
    expect(out[out.length - 1]).toEqual({ type: "space", timestamp: text.end + 2160 });
  });
});
