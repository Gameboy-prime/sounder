import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BUILT_IN_SHORTHAND } from "../data/shorthand";
import { acceptText, composerReduce, initialComposerState, sentenceCase } from "./composer";
import { messageArb, phraseArb, tokenArb } from "./suggest/test-helpers";
import { WORD_TOKEN, currentToken, finishedWord } from "./suggest/tokens";
import { composerInputArb, stateArb } from "./test-helpers";
import type { ComposerInput, ComposerState } from "./types";

const RUNS = { numRuns: 300 };

/** Suggestion text as an engine could produce it: word character runs, any case, single spaces. */
const suggestionTextArb = fc
  .tuple(phraseArb, fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }))
  .map(([phrase, flips]) =>
    [...phrase].map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch)).join(""),
  );

const messageInvariants = (message: string) => {
  expect(message).toBe(sentenceCase(message));
  expect(message.startsWith(" ")).toBe(false);
  expect(message.includes("  ")).toBe(false);
};

const anyMessageArb = fc.oneof(
  messageArb,
  stateArb.map((s) => s.message),
);

describe("accept-suggestion", () => {
  // Feature: suggestions-and-shorthand, Property 1: Accepting a suggestion replaces only the current token
  it("replaces only the current token and adds exactly one space", () => {
    fc.assert(
      fc.property(anyMessageArb, suggestionTextArb, (message, text) => {
        const head = message.slice(0, message.length - currentToken(message).length);
        const result = acceptText(message, text);
        expect(result.startsWith(head)).toBe(true);
        expect(result).toBe(sentenceCase(head + text + " "));
        expect(result.endsWith(" ")).toBe(true);
        expect(result.endsWith("  ")).toBe(false);
        // The inserted text, in sentence case, is exactly what follows the head.
        expect(result.slice(head.length, -1).toLowerCase()).toBe(text.toLowerCase());
        messageInvariants(result);
        if (message.endsWith(" ")) expect(head).toBe(message);

        const reduced = composerReduce(
          { ...initialComposerState(), message },
          { type: "accept-suggestion", text, timestamp: 0 },
        );
        expect(reduced.state.message).toBe(result);
        expect(reduced.events).toEqual([]);
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 2: Accept keeps every Composer invariant inside arbitrary input streams
  it("keeps every composer invariant inside arbitrary input streams", () => {
    const acceptArb: fc.Arbitrary<ComposerInput> = fc
      .tuple(
        fc.oneof(suggestionTextArb, fc.string(), fc.constantFrom("", " ", "   ", "\t\n", " a  b ")),
        fc.nat(),
      )
      .map(([text, timestamp]): ComposerInput => ({ type: "accept-suggestion", text, timestamp }));
    const streamArb = fc.array(
      fc.oneof({ weight: 3, arbitrary: composerInputArb }, { weight: 1, arbitrary: acceptArb }),
      {
        maxLength: 60,
      },
    );
    fc.assert(
      fc.property(streamArb, (inputs) => {
        let state: ComposerState = initialComposerState();
        for (const input of inputs) {
          const before = state;
          const result = composerReduce(state, input);
          state = result.state;
          messageInvariants(state.message);
          if (input.type === "accept-suggestion") {
            expect(state.log).toBe(before.log);
            expect(state.tape).toBe(before.tape);
            expect(result.events).toEqual([]);
          }
        }
      }),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 3: Ending a shorthand token never expands it
  it("never expands shorthand on a word pause or a Space command", () => {
    const keyArb = fc
      .tuple(
        fc.constantFrom(...BUILT_IN_SHORTHAND.map(([k]) => k)),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }),
      )
      .map(([key, flips]) =>
        [...key].map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch)).join(""),
      );
    fc.assert(
      fc.property(
        messageArb,
        keyArb,
        fc.constantFrom<"space" | "cmd" | "menu">("space", "cmd", "menu"),
        (head0, key, how) => {
          const head = head0 === "" || head0.endsWith(" ") ? head0 : `${head0} `;
          const message = sentenceCase(head + key);
          const state = { ...initialComposerState(), message };
          const input: ComposerInput =
            how === "space"
              ? { type: "space", timestamp: 1 }
              : how === "cmd"
                ? { type: "command", value: "cmd:space", timestamp: 1 }
                : { type: "menu-command", command: "cmd:space", timestamp: 1 };
          expect(composerReduce(state, input).state.message).toBe(message + " ");
        },
      ),
      RUNS,
    );
  });
});

describe("accept-suggestion with replaces: finished-word", () => {
  /** A sentence case message ending in a word character token plus one space. */
  const finishedMessageArb = fc
    .tuple(
      messageArb,
      tokenArb.filter((t) => WORD_TOKEN.test(t)),
    )
    .map(([head0, word]) => {
      const head = head0 === "" || head0.endsWith(" ") ? head0 : `${head0} `;
      return sentenceCase(`${head}${word} `);
    });

  // Feature: suggestions-and-shorthand, Property 24: Accepting a finished-word suggestion replaces only the finished word
  it("replaces only the finished word and keeps exactly one space", () => {
    fc.assert(
      fc.property(
        fc.oneof(finishedMessageArb, anyMessageArb),
        suggestionTextArb,
        (message, text) => {
          const finished = finishedWord(message);
          const result = acceptText(message, text, "finished-word");
          if (finished === null) {
            // No finished word: the current token rule applies.
            expect(result).toBe(acceptText(message, text));
            return;
          }
          const head = message.slice(0, message.length - finished.length - 1);
          expect(result.startsWith(head)).toBe(true);
          expect(result).toBe(sentenceCase(head + text + " "));
          expect(result.endsWith(" ")).toBe(true);
          expect(result.endsWith("  ")).toBe(false);
          expect(result.slice(head.length, -1).toLowerCase()).toBe(text.toLowerCase());
          messageInvariants(result);

          const start = { ...initialComposerState(), message };
          const reduced = composerReduce(start, {
            type: "accept-suggestion",
            text,
            replaces: "finished-word",
            timestamp: 0,
          });
          expect(reduced.state.message).toBe(result);
          expect(reduced.events).toEqual([]);
          expect(reduced.state.log).toBe(start.log);
          expect(reduced.state.tape).toBe(start.tape);
        },
      ),
      RUNS,
    );
  });

  it("generates messages with a finished word", () => {
    fc.assert(
      fc.property(finishedMessageArb, (m) => finishedWord(m) !== null),
      RUNS,
    );
  });
});
