// Feature: morse-engine, Property 3: Timing tolerance
// Feature: morse-engine, Property 6: Keyer totality
// Feature: morse-engine, Property 8: Two-switch equivalence
// Feature: morse-engine, Property 9: Single space
// Feature: morse-engine, Property 11: Adaptation end to end
// Feature: morse-engine, Property 12: Bounce immunity
// Feature: morse-engine, Property 13: Space follows character

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { reduce, initialKeyerState } from "./keyer.js";
import { encode, SUPPORTED_CHARS } from "./codec.js";
import { resetAdaptive } from "./adaptive.js";
import { keyText, makeCursor, noiseArb, operatorArb, warmUpEvents } from "./test-helpers.js";
import type { Operator } from "./test-helpers.js";
import type { AdaptiveState, Element } from "./types.js";
import type { TimingConfig, KeyerEvent, KeyerOutput, KeyerState } from "./types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SUPPORTED_CHARS_ARRAY = [...SUPPORTED_CHARS];

/** Arbitrary for a valid TimingConfig */
const validTimingConfig: fc.Arbitrary<TimingConfig> = fc.record({
  unitMs: fc.integer({ min: 60, max: 1200 }),
  dotDashThresholdUnits: fc.constant(2),
  longHoldThresholdUnits: fc.constant(7),
  letterPauseUnits: fc.constant(4),
  wordPauseUnits: fc.constant(9),
  minimumPressMs: fc.integer({ min: 0, max: 300 }),
});

/** Run a list of events through the keyer and collect all outputs. */
function runEvents(events: KeyerEvent[], config: TimingConfig, initial?: KeyerState) {
  let state = initial ?? initialKeyerState();
  const allOutputs: KeyerOutput[] = [];
  for (const e of events) {
    const r = reduce(state, e, config, null);
    state = r.state;
    allOutputs.push(...r.outputs);
  }
  return { finalState: state, outputs: allOutputs };
}

/**
 * Build a perfectly-timed event sequence for the given text.
 * Uses ideal press durations: 1 unit for dot, 3 units for dash.
 * Gaps: 1 unit between elements in a letter, 3 units between letters, 7 units between words.
 * We set letter/word pauses to 4/9 units so the gaps trigger them reliably.
 */
function buildIdealEvents(text: string, config: TimingConfig): KeyerEvent[] {
  const events: KeyerEvent[] = [];
  let t = 0;
  const u = config.unitMs;
  const letterGap = (config.letterPauseUnits + 1) * u; // 5 units — above letter pause
  const wordGap = ((config.wordPauseUnits ?? 9) + 1) * u;    // 10 units — above word pause

  for (let ci = 0; ci < text.length; ci++) {
    const ch = text[ci];
    if (ch === " ") {
      t += wordGap;
      continue;
    }
    const seqs = encode(ch);
    if (seqs.length === 0 || seqs[0] === undefined) continue;
    const elements = seqs[0];

    for (let ei = 0; ei < elements.length; ei++) {
      events.push({ type: "down", timestamp: t });
      const pressDuration = elements[ei] === "dot" ? u : 3 * u;
      t += pressDuration;
      events.push({ type: "up", timestamp: t });
      if (ei < elements.length - 1) {
        t += u; // 1-unit element gap (inter-element, within letter)
      }
    }
    t += letterGap; // gap after letter
  }

  // Tick to commit last character
  events.push({ type: "tick", timestamp: t });
  return events;
}

/**
 * Key `text` (normalised, single spaces) within the timing-tolerance bands of
 * Requirement 5.11, drawing every press and gap from the whole allowed band:
 *   press            75% to 125% of its ideal length
 *   inside a letter  0 to just under 75% of the letter pause
 *   between letters  125% of the letter pause to 75% of the word pause
 *   between words    at least 125% of the word pause
 * A final tick in the between-letters band commits the last letter.
 */
function buildJitteredEvents(text: string, config: TimingConfig, seed: number): KeyerEvent[] {
  const u = config.unitMs;
  const letterPause = config.letterPauseUnits * u;
  const wordPause = (config.wordPauseUnits ?? 9) * u;
  let r = seed;
  const next = (): number => {
    r = (r * 1664525 + 1013904223) & 0xffffffff;
    return (r >>> 0) / 0x100000000; // [0, 1)
  };
  const press = (ideal: number) => ideal * (0.75 + 0.5 * next());
  const insideLetter = () => 0.7499 * letterPause * next();
  const betweenLetters = () => 1.25 * letterPause + (0.75 * wordPause - 1.25 * letterPause) * next();
  const betweenWords = () => 1.25 * wordPause + wordPause * next();

  const events: KeyerEvent[] = [];
  let t = 0;
  const words = text.split(" ");
  words.forEach((word, w) => {
    [...word].forEach((char, c) => {
      const elements = encode(char)[0] ?? [];
      elements.forEach((element, i) => {
        events.push({ type: "down", timestamp: t });
        t += press(element === "dot" ? u : 3 * u);
        events.push({ type: "up", timestamp: t });
        if (i < elements.length - 1) t += insideLetter();
      });
      if (c < word.length - 1) t += betweenLetters();
    });
    if (w < words.length - 1) t += betweenWords();
  });
  events.push({ type: "tick", timestamp: t + betweenLetters() });
  return events;
}

/** Normalised multi-word text over the supported alphabet. */
const multiWordText = fc
  .array(
    fc.array(fc.constantFrom(...SUPPORTED_CHARS_ARRAY), { minLength: 1, maxLength: 6 }),
    { minLength: 1, maxLength: 4 },
  )
  .map((words) => words.map((w) => w.join("")).join(" "));

/** The characters and spaces in an output stream, as text. */
function decodedText(outputs: readonly KeyerOutput[]): string {
  return outputs
    .map((o) => (o.type === "character" ? o.value : o.type === "space" ? " " : ""))
    .join("");
}

// ---------------------------------------------------------------------------
// Property 3: Timing tolerance
// ---------------------------------------------------------------------------

describe("Property 3: Timing tolerance", () => {
  it("keyer decodes text exactly when presses and gaps are within tolerance", () => {
    // Feature: morse-engine, Property 3: Timing tolerance
    fc.assert(
      fc.property(
        multiWordText,
        fc.integer({ min: 60, max: 1200 }), // unitMs
        fc.integer({ min: 1, max: 2 ** 31 - 1 }), // seed for the timing draws
        (text, unitMs, seed) => {
          const config: TimingConfig = {
            unitMs,
            dotDashThresholdUnits: 2,
            longHoldThresholdUnits: 7,
            letterPauseUnits: 4,
            wordPauseUnits: 9,
            minimumPressMs: 30,
          };
          const { outputs } = runEvents(buildJitteredEvents(text, config, seed), config);
          expect(decodedText(outputs)).toBe(text);
          expect(outputs.some((o) => o.type === "rejected")).toBe(false);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 6: Keyer totality
// ---------------------------------------------------------------------------

/** Build a valid KeyerEvent arbitrary with non-decreasing timestamps. */
const keyerEventSequence: fc.Arbitrary<KeyerEvent[]> = fc
  .array(
    fc.record({
      type: fc.constantFrom("down", "up", "tick") as fc.Arbitrary<"down" | "up" | "tick">,
      delta: fc.integer({ min: 0, max: 500 }), // time increment
    }),
    { minLength: 0, maxLength: 30 },
  )
  .map(steps => {
    let t = 0;
    return steps.map(({ type, delta }) => {
      t += delta;
      return { type, timestamp: t };
    });
  });

describe("Property 6: Keyer totality", () => {
  it("reduce never throws for any non-decreasing event sequence", () => {
    // Feature: morse-engine, Property 6: Keyer totality
    fc.assert(
      fc.property(
        keyerEventSequence,
        validTimingConfig,
        (events, config) => {
          expect(() => {
            let state = initialKeyerState();
            for (const e of events) {
              const r = reduce(state, e, config, null);
              state = r.state;
              // outputs must not contain undefined
              for (const o of r.outputs) {
                expect(o).toBeDefined();
                expect(o.type).toBeDefined();
              }
            }
          }).not.toThrow();
          return true;
        },
      ),
      { numRuns: 500 },
    );
  });

  it("reduce never emits output for sub-minimum-press events", () => {
    // Feature: morse-engine, Property 6: Sub-minimum suppression
    fc.assert(
      fc.property(
        fc
          .integer({ min: 1, max: 500 })
          .chain((min) =>
            fc.tuple(fc.constant(min), fc.double({ min: 0, max: min, maxExcluded: true, noNaN: true })),
          ),
        fc.integer({ min: 1, max: 60 }), // unitMs base
        ([minimumPressMs, pressDuration], unitBase) => {
          const config: TimingConfig = {
            unitMs: Math.max(60, unitBase * 10),
            dotDashThresholdUnits: 2,
            longHoldThresholdUnits: 7,
            letterPauseUnits: 4,
            wordPauseUnits: 9,
            minimumPressMs,
          };

          const events: KeyerEvent[] = [
            { type: "down", timestamp: 0 },
            { type: "up", timestamp: pressDuration },
          ];

          const { outputs } = runEvents(events, config);
          expect(outputs).toHaveLength(0);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 8: Two-switch equivalence
// ---------------------------------------------------------------------------

describe("Property 8: Two-switch equivalence", () => {
  it("two-switch mode gives the same characters and spaces as one-switch with ideal timing", () => {
    // Feature: morse-engine, Property 8: Two-switch equivalence
    fc.assert(
      fc.property(
        multiWordText,
        fc.integer({ min: 60, max: 1200 }), // unitMs
        fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), {
          minLength: 1,
          maxLength: 60,
        }),
        (text, unitMs, lengths) => {
          const config: TimingConfig = {
            unitMs,
            dotDashThresholdUnits: 2,
            longHoldThresholdUnits: 7,
            letterPauseUnits: 4,
            wordPauseUnits: 9,
            minimumPressMs: 30,
          };
          const oneSwitch = runEvents(buildIdealEvents(text, config), config);

          // Same gaps; each press on its own switch, of any length from the
          // minimum press up to (not including) the long hold.
          let k = 0;
          const minPress = config.minimumPressMs;
          const longHold = config.longHoldThresholdUnits * unitMs;
          const ideal = buildIdealEvents(text, config);
          const twoSwitchEvents: KeyerEvent[] = [];
          let shiftBy = 0;
          for (let i = 0; i < ideal.length; i++) {
            const e = ideal[i];
            if (e.type === "down" && ideal[i + 1]?.type === "up") {
              const idealLength = ideal[i + 1].timestamp - e.timestamp;
              const switchId = idealLength < 2 * unitMs ? "dot-switch" : "dash-switch";
              // Keep 1 ms inside both limits: a press whose measured length
              // (up − down, after floating-point rounding) falls below the
              // minimum press is ignored, and one that reaches the long hold is
              // a long hold (Requirement 6.2).
              const length = minPress + 1 + (longHold - minPress - 2) * lengths[k++ % lengths.length];
              const down = e.timestamp + shiftBy;
              const up = down + length;
              expect(up - down).toBeGreaterThanOrEqual(minPress);
              expect(up - down).toBeLessThan(longHold);
              twoSwitchEvents.push({ type: "down", timestamp: down, switchId });
              twoSwitchEvents.push({ type: "up", timestamp: up, switchId });
              shiftBy += up - down - idealLength;
              i += 1;
            } else {
              twoSwitchEvents.push({ ...e, timestamp: e.timestamp + shiftBy });
            }
          }
          const twoSwitch = runEvents(
            twoSwitchEvents,
            config,
            initialKeyerState({ twoSwitch: true, dotSwitchId: "dot-switch" }),
          );

          expect(decodedText(twoSwitch.outputs)).toBe(decodedText(oneSwitch.outputs));
          expect(decodedText(oneSwitch.outputs)).toBe(text);
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 9: Single space
// ---------------------------------------------------------------------------

describe("Property 9: Single space", () => {
  it("no space precedes the first character and no two consecutive spaces", () => {
    // Feature: morse-engine, Property 9: Single space
    fc.assert(
      fc.property(
        keyerEventSequence,
        validTimingConfig,
        (events, config) => {
          const { outputs } = runEvents(events, config);
          const relevantOutputs = outputs.filter(
            o => o.type === "character" || o.type === "space",
          );

          // Find the first character output index
          const firstCharIdx = relevantOutputs.findIndex(o => o.type === "character");
          if (firstCharIdx < 0) {
            // No character at all, so there must be no space either.
            expect(relevantOutputs).toHaveLength(0);
          }

          // No space before the first character
          for (let i = 0; i < firstCharIdx; i++) {
            expect(relevantOutputs[i].type).not.toBe("space");
          }

          // No two consecutive spaces
          for (let i = 0; i < relevantOutputs.length - 1; i++) {
            if (relevantOutputs[i].type === "space") {
              expect(relevantOutputs[i + 1].type).not.toBe("space");
            }
          }

          return true;
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Shared helpers for Properties 11 to 13
// ---------------------------------------------------------------------------

const operatorConfig = (op: Operator): TimingConfig => ({
  unitMs: op.startUnit,
  dotDashThresholdUnits: 2,
  longHoldThresholdUnits: 7,
  letterPauseUnits: 4,
  wordPauseUnits: 9,
  minimumPressMs: 30,
});

/** Normalised multi-word text over the supported alphabet. */
const textArb = fc
  .array(
    fc.array(fc.constantFrom(...SUPPORTED_CHARS_ARRAY), { minLength: 1, maxLength: 6 }),
    { minLength: 1, maxLength: 4 },
  )
  .map((words) => words.map((w) => w.join("")).join(" "));

interface Run {
  state: KeyerState;
  adaptive: AdaptiveState | null;
  outputs: KeyerOutput[];
}

function run(
  events: readonly KeyerEvent[],
  config: TimingConfig,
  start: Run = { state: initialKeyerState(), adaptive: null, outputs: [] },
): Run {
  let { state, adaptive } = start;
  const outputs: KeyerOutput[] = [];
  for (const event of events) {
    const r = reduce(state, event, config, adaptive);
    state = r.state;
    adaptive = r.adaptive;
    outputs.push(...r.outputs);
  }
  return { state, adaptive, outputs };
}

const shift = (events: readonly KeyerEvent[], by: number): KeyerEvent[] =>
  events.map((e) => ({ ...e, timestamp: e.timestamp + by }));

const lastTimestamp = (events: readonly KeyerEvent[]): number =>
  events.length === 0 ? 0 : events[events.length - 1].timestamp;

const writtenText = (outputs: readonly KeyerOutput[]): string =>
  outputs
    .map((o) => (o.type === "character" ? o.value : o.type === "space" ? " " : ""))
    .join("");

// ---------------------------------------------------------------------------
// Property 11: Adaptation end to end (Requirement 4.13)
//
// With adaptation on, for any operator (dot d in [60, 600] ms, dash D in
// [2.2 d, 4.5 d], jitter up to 15 percent) and any starting unit in range such
// that 1.15 D is below the long hold in force at the start, after a warm-up of
// at least 12 presses with at least 3 dots and 3 dashes, any further text keyed
// in the operator's own rhythm decodes exactly.
// ---------------------------------------------------------------------------

describe("Property 11: Adaptation end to end", () => {
  it("text keyed in the operator's own rhythm decodes exactly after warm-up", () => {
    fc.assert(
      fc.property(
        operatorArb,
        fc
          .record({
            dots: fc.integer({ min: 3, max: 12 }),
            dashes: fc.integer({ min: 3, max: 12 }),
          })
          .filter(({ dots, dashes }) => dots + dashes >= 12),
        textArb,
        noiseArb(400),
        (op, { dots, dashes }, text, noise) => {
          const config = operatorConfig(op);
          const cursor = makeCursor(noise);

          // Warm-up in the operator's rhythm, then a pause long enough at any
          // unit in range to commit whatever the warm-up left pending.
          const warmUp = warmUpEvents(op, dots, dashes, cursor);
          const settle = lastTimestamp(warmUp) + 40 * 1200;
          const warm = run(
            [...warmUp, { type: "tick", timestamp: settle }],
            config,
            { state: initialKeyerState(), adaptive: resetAdaptive(config), outputs: [] },
          );
          expect(warm.adaptive?.calibrated).toBe(true);

          // The text, in the same rhythm, after the warm-up.
          const keyed = shift(keyText(text, op, cursor, config), settle + 40 * 1200);
          const after = run(keyed, config, { ...warm, outputs: [] });

          expect(writtenText(after.outputs)).toBe(text);
          expect(after.outputs.some((o) => o.type === "rejected")).toBe(false);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 12: Bounce immunity (Requirement 5.15)
//
// Inserting any number of sub-minimum presses into the gaps of a valid keying
// stream does not change the outputs. Checked with adaptation off and on.
// ---------------------------------------------------------------------------

interface Bounce {
  /** Which gap, as a fraction of the number of gaps. */
  where: number;
  /** Where in the gap the bounce starts, as a fraction of the gap. */
  offset: number;
  /** How long the switch stays down, as a fraction of the minimum press. */
  length: number;
}

const bounceArb: fc.Arbitrary<Bounce> = fc.record({
  where: fc.double({ min: 0, max: 0.9999, noNaN: true }),
  offset: fc.double({ min: 0, max: 1, noNaN: true }),
  length: fc.double({ min: 0, max: 0.999, noNaN: true }),
});

/**
 * Insert bounces into the gaps that follow "up" events. A bounce is a down/up
 * pair shorter than minimumPressMs that fits strictly inside its gap.
 */
function insertBounces(
  events: readonly KeyerEvent[],
  bounces: readonly Bounce[],
  minimumPressMs: number,
): KeyerEvent[] {
  const gaps: number[] = [];
  events.forEach((e, i) => {
    if (e.type === "up" && i + 1 < events.length) gaps.push(i);
  });
  const extra = new Map<number, KeyerEvent[]>();
  for (const b of bounces) {
    if (gaps.length === 0) break;
    const i = gaps[Math.floor(b.where * gaps.length)];
    const from = events[i].timestamp;
    const to = events[i + 1].timestamp;
    const length = b.length * minimumPressMs;
    const room = to - from - length;
    if (room <= 0) continue;
    const down = from + b.offset * room;
    const list = extra.get(i) ?? [];
    list.push({ type: "down", timestamp: down }, { type: "up", timestamp: down + length });
    extra.set(i, list);
  }
  const result: KeyerEvent[] = [];
  events.forEach((e, i) => {
    result.push(e);
    const list = extra.get(i);
    if (list === undefined) return;
    // Keep bounces in time order and never overlapping.
    const pairs: [KeyerEvent, KeyerEvent][] = [];
    for (let k = 0; k < list.length; k += 2) pairs.push([list[k], list[k + 1]]);
    pairs.sort((a, b) => a[0].timestamp - b[0].timestamp);
    let free = e.timestamp;
    for (const [down, up] of pairs) {
      if (down.timestamp < free) continue;
      result.push(down, up);
      free = up.timestamp;
    }
  });
  return result;
}

describe("Property 12: Bounce immunity", () => {
  it("sub-minimum presses in the gaps never change the outputs", () => {
    fc.assert(
      fc.property(
        operatorArb,
        textArb,
        noiseArb(200),
        fc.array(bounceArb, { maxLength: 25 }),
        fc.boolean(),
        fc.integer({ min: 1, max: 60 }),
        (op, text, noise, bounces, adaptOn, minimumPressMs) => {
          const config = { ...operatorConfig(op), minimumPressMs };
          const clean = keyText(text, op, makeCursor(noise), operatorConfig(op));
          const bouncy = insertBounces(clean, bounces, minimumPressMs);
          const start = (): Run => ({
            state: initialKeyerState(),
            adaptive: adaptOn ? resetAdaptive(config) : null,
            outputs: [],
          });
          const a = run(clean, config, start());
          const b = run(bouncy, config, start());
          expect(b.outputs).toEqual(a.outputs);
          expect(b.adaptive).toEqual(a.adaptive);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 13: Space follows character (Requirement 5.12)
//
// In any output stream, every space output is immediately preceded by a
// character output. Streams mix characters, command codes, unknown sequences,
// long holds and bounces, with gaps of every length.
// ---------------------------------------------------------------------------

type Token =
  | { kind: "sequence"; elements: Element[] }
  | { kind: "long-hold" }
  | { kind: "bounce" };

const COMMAND_SEQUENCES: Element[][] = ["..--", ".-.-", "---.", ".-.-.", "...---..."].map(
  (s) => [...s].map((c): Element => (c === "." ? "dot" : "dash")),
);

const tokenArb: fc.Arbitrary<Token> = fc.oneof(
  fc
    .constantFrom(...SUPPORTED_CHARS_ARRAY)
    .map((c): Token => ({ kind: "sequence", elements: encode(c)[0] ?? [] })),
  fc.constantFrom(...COMMAND_SEQUENCES).map((elements): Token => ({ kind: "sequence", elements })),
  fc
    .array(fc.constantFrom<Element>("dot", "dash"), { minLength: 1, maxLength: 7 })
    .map((elements): Token => ({ kind: "sequence", elements })),
  fc.constant<Token>({ kind: "long-hold" }),
  fc.constant<Token>({ kind: "bounce" }),
);

/** Gaps in units: inside the letter pause, between pauses, past the word pause. */
const gapUnitsArb = fc.oneof(
  fc.double({ min: 0, max: 3.9, noNaN: true }),
  fc.double({ min: 4, max: 8.9, noNaN: true }),
  fc.double({ min: 9, max: 40, noNaN: true }),
);

function keyTokens(
  tokens: readonly { token: Token; gap: number; tick: boolean }[],
  config: TimingConfig,
): KeyerEvent[] {
  const u = config.unitMs;
  const events: KeyerEvent[] = [];
  let t = 0;
  for (const { token, gap, tick } of tokens) {
    if (token.kind === "sequence") {
      token.elements.forEach((element, i) => {
        events.push({ type: "down", timestamp: t });
        t += element === "dot" ? u : 3 * u;
        events.push({ type: "up", timestamp: t });
        if (i < token.elements.length - 1) t += u;
      });
    } else if (token.kind === "long-hold") {
      events.push({ type: "down", timestamp: t });
      t += (config.longHoldThresholdUnits + 1) * u;
      events.push({ type: "up", timestamp: t });
    } else {
      events.push({ type: "down", timestamp: t });
      t += Math.max(0, config.minimumPressMs - 1);
      events.push({ type: "up", timestamp: t });
    }
    t += gap * u;
    if (tick) events.push({ type: "tick", timestamp: t });
  }
  events.push({ type: "tick", timestamp: t + 50 * u });
  return events;
}

function expectSpacesFollowCharacters(outputs: readonly KeyerOutput[]): void {
  outputs.forEach((o, i) => {
    if (o.type === "space") {
      expect(i).toBeGreaterThan(0);
      expect(outputs[i - 1].type).toBe("character");
    }
  });
}

describe("Property 13: Space follows character", () => {
  it("every space is immediately preceded by a character (structured streams)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ token: tokenArb, gap: gapUnitsArb, tick: fc.boolean() }), {
          maxLength: 25,
        }),
        fc.integer({ min: 60, max: 1200 }),
        fc.oneof(fc.constant<number | null>(null), fc.constant(9), fc.integer({ min: 6, max: 30 })),
        fc.boolean(),
        (tokens, unitMs, wordPauseUnits, adaptOn) => {
          const config: TimingConfig = {
            unitMs,
            dotDashThresholdUnits: 2,
            longHoldThresholdUnits: 7,
            letterPauseUnits: 4,
            wordPauseUnits,
            minimumPressMs: 30,
          };
          const { outputs } = run(keyTokens(tokens, config), config, {
            state: initialKeyerState(),
            adaptive: adaptOn ? resetAdaptive(config) : null,
            outputs: [],
          });
          expectSpacesFollowCharacters(outputs);
        },
      ),
      { numRuns: 500 },
    );
  });

  it("every space is immediately preceded by a character (arbitrary event streams)", () => {
    fc.assert(
      fc.property(keyerEventSequence, validTimingConfig, fc.boolean(), (events, config, adaptOn) => {
        const { outputs } = run(events, config, {
          state: initialKeyerState(),
          adaptive: adaptOn ? resetAdaptive(config) : null,
          outputs: [],
        });
        expectSpacesFollowCharacters(outputs);
      }),
      { numRuns: 500 },
    );
  });
});
