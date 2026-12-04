/**
 * Property tests for the vocabulary store as the app builds it: the persisted store from
 * src/state following the rules from src/compose.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildWordIndex,
  checkShorthandEntry,
  computeSuggestions,
  createShorthandExpander,
  mergeShorthand,
} from "../compose";
import {
  TEST_BLOCKLIST_SET,
  messageArb,
  phraseArb,
  spokenTextArb,
  tokenArb,
  wordArb,
  wordListArb,
} from "../compose/suggest/test-helpers";
import {
  EMPTY_VOCABULARY,
  addShorthandEntry,
  clearLearned,
  learnFromText,
  vocabularyCounts,
} from "../compose/vocabulary";
import type { VocabularyState } from "../compose/vocabulary";
import { VOCABULARY_KEY } from "../state";
import type { VocabularyStore } from "../state";
import { memoryStorage } from "../state/test-helpers";
import { createVocabulary } from "./vocabulary";

const RUNS = { numRuns: 300 };
const BUILT_IN: readonly (readonly [string, string])[] = [
  ["ty", "thank you"],
  ["wtr", "water"],
];

const shorthandEntriesArb = fc.array(fc.tuple(wordArb, phraseArb), { maxLength: 6 });

function stateFrom(
  texts: readonly string[],
  shorthand: readonly (readonly [string, string])[],
): VocabularyState {
  let state = EMPTY_VOCABULARY;
  for (const text of texts) state = learnFromText(state, text);
  for (const [key, expansion] of shorthand) {
    const result = addShorthandEntry(state, key, expansion);
    if (result.ok) state = result.state;
  }
  return state;
}

function storeWith(shorthand: readonly (readonly [string, string])[]): VocabularyStore {
  const store = createVocabulary(memoryStorage());
  for (const [key, expansion] of shorthand) store.addShorthand(key, expansion);
  return store;
}

/** What the store holds, without its revision counter. */
function countsOf(store: VocabularyStore) {
  const { learned, pairs, operatorShorthand } = store.getView();
  return { learned, pairs, operatorShorthand };
}

type Operation =
  | { readonly type: "learn"; readonly text: string }
  | { readonly type: "clear" }
  | { readonly type: "add"; readonly key: string; readonly expansion: string }
  | { readonly type: "remove"; readonly key: string };

const operationArb: fc.Arbitrary<Operation> = fc.oneof(
  spokenTextArb.map((text): Operation => ({ type: "learn", text })),
  fc.constant<Operation>({ type: "clear" }),
  fc
    .tuple(wordArb, phraseArb)
    .map(([key, expansion]): Operation => ({ type: "add", key, expansion })),
  wordArb.map((key): Operation => ({ type: "remove", key })),
);

function applyToStore(store: VocabularyStore, operation: Operation): void {
  if (operation.type === "learn") store.learnFromSpoken(operation.text);
  else if (operation.type === "clear") store.clearLearned();
  else if (operation.type === "add") store.addShorthand(operation.key, operation.expansion);
  else store.removeShorthand(operation.key);
}

function applyToState(state: VocabularyState, operation: Operation): VocabularyState {
  if (operation.type === "learn") return learnFromText(state, operation.text);
  if (operation.type === "clear") return clearLearned(state);
  if (operation.type === "add") {
    const result = addShorthandEntry(state, operation.key, operation.expansion);
    return result.ok ? result.state : state;
  }
  // The model forgets the shorthand key, whatever its case, as the operator would expect.
  const shorthand = new Map(state.shorthand);
  shorthand.delete(operation.key.toLowerCase());
  return { ...state, shorthand };
}

describe("vocabulary store", () => {
  // Feature: suggestions-and-shorthand, Property 17: Clearing forgets everything learned and keeps shorthand
  it("clearing forgets everything learned and keeps shorthand", () => {
    fc.assert(
      fc.property(
        fc.array(spokenTextArb, { maxLength: 6 }),
        shorthandEntriesArb,
        fc.array(messageArb, { minLength: 1, maxLength: 5 }),
        wordListArb,
        (texts, shorthand, messages, list) => {
          // Store half.
          const state = stateFrom(texts, shorthand);
          const cleared = clearLearned(state);
          expect(cleared.words.size).toBe(0);
          expect(cleared.pairs.size).toBe(0);
          expect(cleared.shorthand).toEqual(state.shorthand);

          // Engine half, through the store: speak, clear, compare with a store that never learned.
          const spoken = storeWith(shorthand);
          for (const text of texts) spoken.learnFromSpoken(text);
          spoken.clearLearned();
          const fresh = storeWith(shorthand);
          const index = buildWordIndex(list.join("\n"), TEST_BLOCKLIST_SET);
          const suggest = (store: VocabularyStore, message: string) => {
            const view = store.getView();
            return computeSuggestions({
              message,
              index,
              learned: view.learned,
              pairs: view.pairs,
              expanders: [
                createShorthandExpander(mergeShorthand(BUILT_IN, view.operatorShorthand)),
              ],
              blocklist: TEST_BLOCKLIST_SET,
            });
          };
          expect(spoken.getView().learned.size).toBe(0);
          expect(spoken.getView().pairs.size).toBe(0);
          expect(spoken.listShorthand()).toEqual(fresh.listShorthand());
          for (const message of messages)
            expect(suggest(spoken, message)).toEqual(suggest(fresh, message));
        },
      ),
      RUNS,
    );
  });

  // Feature: suggestions-and-shorthand, Property 20: Operator shorthand entries are validated, listed and removable
  it("validates, lists and removes operator shorthand", () => {
    const keyArb = fc.oneof(tokenArb, fc.string({ maxLength: 4 }), fc.constant(""));
    const expansionArb = fc.oneof(
      phraseArb,
      fc.string({ maxLength: 6 }),
      fc.constant(""),
      fc.constant("a  b"),
    );
    fc.assert(
      fc.property(
        fc.array(fc.tuple(keyArb, expansionArb), { minLength: 1, maxLength: 6 }),
        (entries) => {
          const store = createVocabulary(memoryStorage());
          for (const [key, expansion] of entries) {
            const before = store.listShorthand();
            const result = store.addShorthand(key, expansion);
            const error = checkShorthandEntry(key, expansion);
            if (error === null) {
              expect(result).toEqual({ ok: true });
              expect(store.listShorthand()).toContainEqual([key.toLowerCase(), expansion]);
            } else {
              expect(result).toEqual({ ok: false, error });
              expect(store.listShorthand()).toEqual(before);
            }
          }
          for (const [key, expansion] of entries) {
            if (checkShorthandEntry(key, expansion) !== null) continue;
            store.removeShorthand(key);
            expect(store.listShorthand().some(([stored]) => stored === key.toLowerCase())).toBe(
              false,
            );
          }
        },
      ),
      RUNS,
    );
  });

  it("Feature: code-health, Property 10: what one visit saves, the next visit reads back", () => {
    fc.assert(
      fc.property(fc.array(operationArb, { maxLength: 12 }), (operations) => {
        const storage = memoryStorage();
        const first = createVocabulary(storage);
        for (const operation of operations) applyToStore(first, operation);
        const second = createVocabulary(storage);
        expect(countsOf(second)).toEqual(countsOf(first));
      }),
      RUNS,
    );
  });

  it("Feature: code-health, Property 11: vocabulary from a newer version is never overwritten", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 1000 }),
        fc.jsonValue(),
        fc.array(operationArb, { maxLength: 8 }),
        (version, state, operations) => {
          const newer = JSON.stringify({ version, state });
          const storage = memoryStorage({ [VOCABULARY_KEY]: newer });
          const store = createVocabulary(storage);
          for (const operation of operations) applyToStore(store, operation);
          expect(storage.getItem(VOCABULARY_KEY)).toBe(newer);
          expect(store.persistence()).toBe("memory-only");
        },
      ),
      RUNS,
    );
  });

  it("Feature: code-health, Property 12: the store follows the vocabulary rules", () => {
    fc.assert(
      fc.property(fc.array(operationArb, { maxLength: 12 }), (operations) => {
        const store = createVocabulary(memoryStorage());
        let model = EMPTY_VOCABULARY;
        for (const operation of operations) {
          applyToStore(store, operation);
          model = applyToState(model, operation);
          expect(countsOf(store)).toEqual(vocabularyCounts(model));
        }
      }),
      RUNS,
    );
  });
});
