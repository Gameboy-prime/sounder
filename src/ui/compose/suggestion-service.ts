/**
 * Suggestion service: the one place where the vocabulary store, the bundled data and the pure
 * suggestion engine meet. Plain TypeScript, no React.
 *
 * - Shorthand and the blocklist are in the initial bundle, so expansions work at first render.
 * - The blocklist filters only the bundled word list (it is applied when the index is built).
 *   Words the operator has spoken, and their shorthand, are offered whatever they are.
 * - The word list loads lazily on `load()` (called after the Compose screen first renders) and
 *   the prefix index is built once, one step per animation frame, so no task runs long.
 * - `compute` is memoised on (message, vocabulary revision, index revision).
 *
 * No clock and no timers: frames come from the injected Scheduler.
 */

import {
  computeSuggestions,
  createShorthandExpander,
  createWordIndexBuilder,
  mergeShorthand,
} from "../../compose";
import type {
  Expander,
  ShorthandEntry,
  SuggestInput,
  Suggestion,
  WordIndex,
  WordIndexBuilder,
} from "../../compose";
import type { Scheduler } from "../../input";
import type { VocabularyStore } from "../../state";

export type WordListStatus = "idle" | "loading" | "ready" | "failed";

/** Words added to the index per animation frame. */
export const WORD_INDEX_STEP = 2000;

export interface SuggestionService {
  /** Starts the lazy load once (idempotent). */
  load(): void;
  status(): WordListStatus;
  /** Memoised on (message, vocabulary revision, index revision). */
  compute(message: string): readonly Suggestion[];
  learn(spokenText: string): void;
  clearLearned(): void;
  /** Called when the status or the vocabulary changes. */
  subscribe(listener: () => void): () => void;
}

export interface SuggestionServiceDeps {
  readonly vocabulary: VocabularyStore;
  readonly builtInShorthand: readonly ShorthandEntry[];
  readonly blocklist: readonly string[];
  readonly loadWordList: () => Promise<string>;
  readonly scheduler: Scheduler;
  /** For tests: the engine function to call. */
  readonly computeSuggestions?: (input: SuggestInput) => readonly Suggestion[];
}

interface Memo {
  readonly message: string;
  readonly revision: number;
  readonly indexRevision: number;
  readonly result: readonly Suggestion[];
}

export function createSuggestionService(deps: SuggestionServiceDeps): SuggestionService {
  const { vocabulary, scheduler } = deps;
  const engine = deps.computeSuggestions ?? computeSuggestions;
  const blocklist: ReadonlySet<string> = new Set(deps.blocklist);
  const listeners = new Set<() => void>();
  let status: WordListStatus = "idle";
  let index: WordIndex | null = null;
  let indexRevision = 0;
  let expanders: readonly Expander[] = [];
  let expanderRevision = -1;
  let memo: Memo | null = null;

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  vocabulary.subscribe(notify);

  function fail(): void {
    status = "failed";
    notify();
  }

  function build(builder: WordIndexBuilder): void {
    let done: boolean;
    try {
      done = builder.step(WORD_INDEX_STEP);
      if (done) index = builder.result();
    } catch {
      // A damaged word-list chunk ends in "failed": shorthand and learned words still work.
      fail();
      return;
    }
    if (!done) {
      scheduler.requestFrame(() => build(builder));
      return;
    }
    // Announce "ready" on its own frame, so the last build step and the re-render it causes
    // never share one main-thread task, which would add a long task on a cheap phone.
    scheduler.requestFrame(() => {
      indexRevision = 1;
      status = "ready";
      notify();
    });
  }

  return {
    load() {
      if (status !== "idle") return;
      status = "loading";
      notify();
      let pending: Promise<string>;
      try {
        pending = deps.loadWordList();
      } catch {
        // A loader that cannot start ends in "failed"; keying never depends on the word list.
        fail();
        return;
      }
      pending.then(
        (text) => {
          let builder: WordIndexBuilder;
          try {
            builder = createWordIndexBuilder(text, blocklist);
          } catch {
            // Text that cannot be indexed ends in "failed", as a damaged chunk does.
            fail();
            return;
          }
          scheduler.requestFrame(() => build(builder));
        },
        () => fail(),
      );
    },
    status: () => status,
    compute(message) {
      const view = vocabulary.getView();
      if (
        memo &&
        memo.message === message &&
        memo.revision === view.revision &&
        memo.indexRevision === indexRevision
      ) {
        return memo.result;
      }
      if (expanderRevision !== view.revision) {
        expanders = [
          createShorthandExpander(mergeShorthand(deps.builtInShorthand, view.operatorShorthand)),
        ];
        expanderRevision = view.revision;
      }
      const result = engine({
        message,
        index,
        learned: view.learned,
        pairs: view.pairs,
        expanders,
        blocklist,
      });
      memo = { message, revision: view.revision, indexRevision, result };
      return result;
    },
    learn(spokenText) {
      vocabulary.learnFromSpoken(spokenText);
    },
    clearLearned() {
      vocabulary.clearLearned();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
