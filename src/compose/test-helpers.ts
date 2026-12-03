/**
 * Shared arbitraries and helpers for composer tests.
 */

import * as fc from "fast-check";
import type { CommandCode, Element, KeyerOutput } from "../engine";
import { SUPPORTED_CHARS } from "../engine";
import { composerReduce, initialComposerState } from "./composer";
import type { ComposerEvent, ComposerInput, ComposerState } from "./types";

export const elementArb: fc.Arbitrary<Element> = fc.constantFrom("dot", "dash");

/** Every character the codec can produce, lower and upper case as the keyer would not vary. */
export const characterArb: fc.Arbitrary<string> = fc.constantFrom(...SUPPORTED_CHARS);

export const commandArb: fc.Arbitrary<CommandCode> = fc.constantFrom(
  "cmd:space",
  "cmd:delete-char",
  "cmd:delete-word",
  "cmd:speak",
  "cmd:alarm",
);

const timestampArb = fc.integer({ min: 0, max: 1_000_000 });

export const keyerOutputArb: fc.Arbitrary<KeyerOutput> = fc.oneof(
  fc
    .tuple(elementArb, fc.array(elementArb, { minLength: 1, maxLength: 6 }), timestampArb)
    .map(([value, sequence, timestamp]): KeyerOutput => ({
      type: "element",
      value,
      sequence,
      timestamp,
    })),
  fc
    .tuple(characterArb, timestampArb)
    .map(([value, timestamp]): KeyerOutput => ({ type: "character", value, timestamp })),
  timestampArb.map((timestamp): KeyerOutput => ({ type: "space", timestamp })),
  fc
    .tuple(commandArb, timestampArb)
    .map(([value, timestamp]): KeyerOutput => ({ type: "command", value, timestamp })),
  timestampArb.map((timestamp): KeyerOutput => ({ type: "long-hold", timestamp })),
  fc
    .tuple(fc.array(elementArb, { minLength: 1, maxLength: 9 }), timestampArb)
    .map(([sequence, timestamp]): KeyerOutput => ({ type: "rejected", sequence, timestamp })),
);

export const composerInputArb: fc.Arbitrary<ComposerInput> = fc.oneof(
  { weight: 6, arbitrary: keyerOutputArb },
  {
    weight: 1,
    arbitrary: fc
      .tuple(
        fc.constantFrom<CommandCode | "clear-confirmed">(
          "cmd:space",
          "cmd:delete-char",
          "cmd:delete-word",
          "cmd:speak",
          "cmd:alarm",
          "clear-confirmed",
        ),
        timestampArb,
      )
      .map(([command, timestamp]): ComposerInput => ({ type: "menu-command", command, timestamp })),
  },
);

export const inputsArb: fc.Arbitrary<ComposerInput[]> = fc.array(composerInputArb, {
  maxLength: 60,
});

/** Applies inputs in order, returning every intermediate state and every event. */
export function run(
  inputs: readonly ComposerInput[],
  from: ComposerState = initialComposerState(),
): { states: ComposerState[]; events: ComposerEvent[] } {
  const states: ComposerState[] = [from];
  const events: ComposerEvent[] = [];
  let state = from;
  for (const input of inputs) {
    const result = composerReduce(state, input);
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { states, events };
}

/** A reachable state: whatever the inputs produce from the initial state. */
export const stateArb: fc.Arbitrary<ComposerState> = inputsArb.map((inputs) => {
  const { states } = run(inputs);
  return states[states.length - 1] as ComposerState;
});

/** A character that is not a space, as the codec only produces. */
export const visibleCharacterArb = characterArb;

/** Pronoun_I as one regular expression (design.md, Property 3), independent of the implementation's loop. */
const ORACLE_PRONOUN_I = /(?<![\p{L}\p{N}])i(?=(?:'(?:m|ll?|ve?|d)?)?(?![\p{L}\p{N}']))/giu;

/**
 * Independent statement of Sentence_Case, used as an oracle for the implementation: split
 * the message at sentence ends, upper-case the first letter of each segment and lower-case
 * the rest, then upper-case every Pronoun_I (I, I', I'm, I'l, I'll, I'v, I've, I'd as whole
 * words) with one regular expression.
 */
export function oracleSentenceCase(message: string): string {
  const segments = message.split(/(?<=[.?!] )/);
  return segments
    .map((segment) => {
      const lower = segment.toLowerCase();
      const index = lower.search(/\p{L}/u);
      if (index === -1) return lower;
      return lower.slice(0, index) + lower.charAt(index).toUpperCase() + lower.slice(index + 1);
    })
    .join("")
    .replace(ORACLE_PRONOUN_I, "I");
}
