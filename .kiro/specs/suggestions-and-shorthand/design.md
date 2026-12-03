# Design Document: Suggestions and Shorthand

## Overview

This feature adds word completions, next-word suggestions and telegraph shorthand to the Compose screen. With it, an operator can finish a word with one long hold and one hold instead of keying every letter. It builds on code that already exists:

- `src/compose/composer.ts` (`composerReduce`, `sentenceCase`) gains one new input, `accept-suggestion`.
- `src/ui/compose/menu-registry.ts` already lets later features add items by `order`. Suggestions and "Clear learned words" are added that way.
- `src/ui/compose/SuggestionStrip.tsx` already reserves a 40 px row. It is filled here.
- `src/state/settings-store.ts` sets the persistence pattern (Zustand `persist`, `sounder:v1:` key, `version`, `migrate` and `merge` through a sanitiser). The new vocabulary store copies it.

The new pure logic lives in `src/compose/suggest/`. It imports nothing outside its own folder, so the existing layering test (`src/compose/layering.test.ts`, which allows only `./` and `../engine` imports in `src/compose`) keeps passing unchanged. Data such as the word list, the blocklist and the built-in shorthand is passed in as arguments. It is never imported by the engine.

Settled decisions:

| Point | Decision |
|---|---|
| Word list | `1grams_english-fiction.csv` from `orgtre/google-books-ngram-frequency`, pinned at commit `e20471c15a758be3362b16d07870b34df4f7ccc3`, licensed CC BY 3.0. Lower-cased, filtered and de-duplicated, which leaves about 9,960 words |
| Blocklist | English list from `LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words` at commit `5faf2ba42d7b1c0977169ec3611df25a3c08eb13`, licensed CC BY 4.0. Single words only, minus a short allowlist of care and body words written for this repository |
| Lazy loading | `import("./word-list")` creates a separate JS chunk. The existing Workbox glob `**/*.js` precaches it. There is no `fetch` |
| Prefix index | Buckets by first letter and by first two letters, each in frequency order. Building takes one linear pass, split across animation frames. A lookup returns early once it has enough words |
| Ranking | Integer cross-multiplication on `(rank + 1) / (1 + count)²`, then Word_List rank, then code-unit order |
| Expanders | `Expander.expand({ message, token })`, given as an ordered list. The shorthand expander is the first one |
| Vocabulary store | `sounder:v1:vocabulary`, version 1, stored as canonical tuple arrays. Pure reducers handle learning, limits and clearing |
| New runtime dependencies | None |

### Follow-up after the hands-on review

Three changes came out of the operator's hands-on review. Each is described in the component it touches, marked "Follow-up".

| Item | Change | Where |
|---|---|---|
| 2. Shorthand after the word pause | In Next_Word_Mode, the Finished_Word gets its expansion first, then its completions when it is not a Known_Word, then next-word predictions fill the rest. Accepting replaces the Finished_Word and keeps exactly one space | Components 5, 7, 11, 12; Properties 5, 9, 24, 25 |
| 4. Care vocabulary | anus, rectum, vagina, vulva, genitals and sex join the seven approved Allowlist words; the data is regenerated | Component 9, NOTICE.md additions |
| 5. The operator's own words | The Blocklist filters only the bundled Word_List, which it already does when the Word_Index is built. Learned words, word pairs and shorthand are no longer filtered | Component 5; Properties 6, 7, 9, 10 |

Changing Property 6 (and the Blocklist filters in the reference models of Properties 7, 9 and 10) for item 5 is a change of behaviour that the user asked for. It is not a weakening of a test: the new properties are at least as strict, because they now state exactly which words must be offered as well as which must not.

### Research notes

**Word-list licence.** These candidates were checked by reading each licence directly:

- `first20hours/google-10000-english`. Its [LICENSE.md](https://github.com/first20hours/google-10000-english/blob/master/LICENSE.md) says the data comes from the Google Web Trillion Word Corpus distributed by the LDC. It allows educational, personal and research use, and advises against commercial use without an LDC licence. **Rejected**: the licence is not clearly compatible with MIT redistribution.
- Peter Norvig's `count_1w.txt` comes from the same LDC corpus. **Rejected** for the same reason.
- `hermitdave/FrequencyWords` and `rspeer/wordfreq` data. As far as I know, both have share-alike data licences (CC BY-SA). I did not re-verify them, because a clearly attribution-only source was available. **Not chosen.**
- The Google Books Ngram datasets. The [dataset page](https://storage.googleapis.com/books/ngrams/books/datasetsv3.html) says the compilation is licensed under Creative Commons Attribution 3.0 Unported.
- `orgtre/google-books-ngram-frequency` provides cleaned top-10,000 lists built from that corpus. Its [README](https://github.com/orgtre/google-books-ngram-frequency) says the repository content is licensed under CC BY 3.0 Unported. **Chosen.** CC BY 3.0 allows redistribution and modification, including commercial use, as long as attribution is given. That is compatible with bundling a data file in an MIT-licensed repository, provided NOTICE.md carries the attribution and the licence link. The MIT licence covers the code. The data file keeps its own CC BY licence, and NOTICE.md says so.

**Which list: English or English fiction.** Both files were downloaded at the pinned commit and compared. Each has exactly 10,000 rows. Fiction ranks conversational words much higher, which suits a speaking aid. Ranks are 1-based:

| Word | English | English fiction |
|---|---|---|
| please | 881 | 380 |
| okay | 1132 | 354 |
| thank | 1027 | 439 |
| tomorrow | 2164 | 714 |
| nurse | 2703 | 1567 |
| toilet | 7017 | 3719 |

After lower-casing, keeping `^[a-z']+$` and de-duplicating, 9,995 words remain. Proper nouns such as "English" become lower case. That is harmless because Sentence_Case already lower-cases non-initial letters.

**Blocklist.** The [LDNOOBW README](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) says the work is licensed under CC BY 4.0 (© 2012–2020 Shutterstock). The `en` file has 403 entries, 124 of them multi-word. I intersected the single-word entries with the cleaned fiction list. The 42 overlaps include slurs and profanity. They also include words an operator in care may genuinely need: `butt`, `nipple`, `nipples`, `penis`, `suck`, `sucks`, `escort`. The design therefore applies a small allowlist written for this repository (`tools/word-list/allowlist.txt`). The final Blocklist is the LDNOOBW single words minus that allowlist, and Requirement 9.5 is enforced against the final list. The allowlist is a product decision that a maintainer should review. With these seven words allowed, the shipped Word_List holds 9,995 − 35 = 9,960 words, inside the 8,000 to 12,000 range of Requirement 9.4.

**Zustand.** I checked the `persist` options against the installed `zustand/middleware/persist.d.ts` and the v5 docs through the docs server. `createJSONStorage(getStorage, { reviver?, replacer? })`, `version`, `migrate(persisted, version)`, `partialize` and `merge` all exist. The design does not need `replacer` or `reviver`, because the persisted state is already plain JSON.

**Vite and Workbox.** A dynamic `import()` of a local module is emitted as its own chunk. `vite.config.ts` already has `workbox.globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"]`, so the chunk lands in the precache manifest with no configuration change. The chunk is about 80 kB raw and about 30 kB gzipped, well under Workbox's default 2 MiB per-file limit.

## Architecture

```mermaid
graph TD
  subgraph data["src/data"]
    SH[shorthand.ts<br/>BUILT_IN_SHORTHAND]
    BL[blocklist.ts<br/>BLOCKLIST]
    WLL[load-word-list.ts<br/>loadWordListText]
    WL[word-list.ts<br/>WORD_LIST_TEXT<br/>lazy chunk]
    WLL -. "import()" .-> WL
  end
  subgraph suggest["src/compose/suggest (pure)"]
    TOK[tokens.ts]
    IDX[word-index.ts]
    RANK[rank.ts]
    EXP[expander.ts]
    SUG[suggest.ts<br/>computeSuggestions]
    LRN[learn.ts<br/>extractLearning]
  end
  COMP[src/compose/composer.ts<br/>accept-suggestion input]
  subgraph state["src/state"]
    VR[vocabulary.ts<br/>pure reducers + sanitise]
    VS[vocabulary-store.ts<br/>Zustand persist]
  end
  subgraph ui["src/ui/compose"]
    SVC[suggestion-service.ts]
    CTRL[compose-controller.ts]
    REG[menu-registry.ts]
    STRIP[SuggestionStrip.tsx]
    MENU[ActionMenu.tsx]
  end
  APP[src/app/services.ts, App.tsx]

  COMP --> TOK
  VR --> LRN
  VR --> TOK
  VS --> VR
  SVC --> SUG
  SVC --> IDX
  SVC --> VS
  SVC --> SH
  SVC --> BL
  SVC --> WLL
  CTRL --> SVC
  CTRL --> COMP
  CTRL --> REG
  STRIP --> CTRL
  MENU --> CTRL
  APP --> SVC
  APP --> VS
  APP --> CTRL
```

Layering, checked against `structure.md`:

- `src/compose/suggest/*` imports only sibling files (`./…`). It has no React, no DOM, no clock and no randomness. `composer.ts` imports `./suggest/tokens`. Both stay inside the existing rule, "src/compose imports only src/engine and itself".
- `src/state/vocabulary.ts` imports `../compose/suggest/learn` and `../compose/suggest/tokens`. Those are pure and have no dependencies of their own, so the word-cleaning and format rules have one definition. `src/state` still imports nothing from `src/ui` or React. Nothing in `src/compose` imports `src/state`, so there is no cycle.
- `src/data` imports nothing from `src/`.
- `src/ui/compose/suggestion-service.ts` is plain TypeScript in the UI layer, like `compose-controller.ts`. It is the one place where store, data and engine meet.
- `src/engine` and `src/input` do not change (Requirement 15.4). The existing public-export assertion in `layering.test.ts` keeps guarding that.

### Sequence: keying "wtr" and accepting "Water "

```mermaid
sequenceDiagram
  participant Op as Operator (Space key)
  participant Ctl as Compose_Controller
  participant Cmp as Composer
  participant Svc as Suggestion_Service
  participant UI as Strip / Menu / Status

  Op->>Ctl: presses for W, T, R
  Ctl->>Cmp: character "R" (frame tick after letter pause)
  Ctl->>Ctl: sound.playLetterCommitted() first
  Ctl->>Svc: compute("Wtr") (memoised)
  Svc-->>Ctl: [expansion "water" (trigger "wtr"), completions…]
  Ctl->>UI: snapshot: strip "wtr → Water", status "Letter R. Suggestions: wtr, shorthand for water, …"
  Op->>Ctl: long hold
  Ctl->>Ctl: openMenu(): freeze suggestion items, index 0
  Op->>Ctl: hold (choose)
  Ctl->>Svc: isCurrent(frozen suggestion, "Wtr")?
  Ctl->>Cmp: accept-suggestion "water"
  Cmp-->>Ctl: message "Water "
  Ctl->>UI: item-chosen cue, menu closed, new suggestions announced
```

### Sequence: speaking teaches the vocabulary

```mermaid
sequenceDiagram
  participant Cmp as Composer
  participant Ctl as Compose_Controller
  participant Svc as Suggestion_Service
  participant VS as Vocabulary_Store
  Cmp-->>Ctl: event spoken "I need water."
  Ctl->>Ctl: speaker.speak(text)
  Ctl->>Svc: learn(text)
  Svc->>VS: learnFromSpoken(text)
  VS->>VS: extractLearning → words {i, need, water}, pairs {(i,need),(need,water)}; enforce limits; persist
  VS-->>Svc: revision + 1 (memo invalidated)
```

## Components and Interfaces

### 1. Tokens (`src/compose/suggest/tokens.ts`)

```ts
/** A letter A to Z (either case) or an apostrophe. */
export const WORD_CHARACTER = /^[A-Za-z']$/;
export const WORD_TOKEN = /^[A-Za-z']+$/;

/** Characters after the last space; "" when the message is empty or ends with a space. */
export function currentToken(message: string): string;

/** Last run of non-space characters before the trailing space, lower-cased; null unless the message ends with a space. */
export function previousWord(message: string): string | null;

export type SuggestMode = "empty" | "completion" | "next-word";
export function suggestMode(message: string): SuggestMode;

/** Lower-cases and strips leading and trailing characters that are not Word_Characters. */
export function normaliseWord(raw: string): string;

/** True when `raw` ends a sentence: a final ".", "?" or "!", optionally followed by closing quotes or brackets. */
export function endsSentence(raw: string): boolean;

/** Shorthand format (Requirement 4.8): key of one or more Word_Characters, expansion of Word_Character runs joined by single spaces. */
export type ShorthandFormatError = "empty-key" | "key-not-word-characters" | "empty-expansion" | "expansion-not-words";
export function checkShorthandEntry(key: string, expansion: string): ShorthandFormatError | null;
```

### 2. Word index (`src/compose/suggest/word-index.ts`)

```ts
export interface WordIndex {
  readonly size: number;
  /** Words starting with `prefix` (case-insensitive), in Word_List order, at most `limit`. "" gives []. */
  lookup(prefix: string, limit: number): readonly string[];
  /** 0-based position in the filtered Word_List, or undefined. */
  rankOf(word: string): number | undefined;
}

export interface WordIndexBuilder {
  /** Processes up to `maxWords` more words. Returns true when finished. */
  step(maxWords: number): boolean;
  /** The finished index. Throws if called before `step` returned true. */
  result(): WordIndex;
}

/** `text` is newline-separated words in frequency order. Words not matching WORD_TOKEN, repeats and blocklisted words are dropped. */
export function createWordIndexBuilder(text: string, blocklist: ReadonlySet<string>): WordIndexBuilder;

/** Convenience for tests: runs the builder to the end. */
export function buildWordIndex(text: string, blocklist: ReadonlySet<string>): WordIndex;
```

**Data structure.** The builder makes one pass over the words in frequency order. It keeps:

- `words: string[]`: the filtered Word_List, where position = rank.
- `rank: Map<string, number>`.
- `byFirst: Map<string, number[]>`: first letter to ranks, ascending.
- `byFirstTwo: Map<string, number[]>`: first two characters to ranks, ascending. One-letter words appear only in `byFirst`.

Because words are pushed in rank order, every bucket is already sorted by rank. No sort runs at build time or at lookup time.

**Lookup.** `lookup(prefix, limit)` lower-cases the prefix. It picks `byFirstTwo` when the prefix has two or more characters and `byFirst` otherwise. It scans the bucket in order, keeps words that `startsWith(prefix)`, and stops after `limit` matches.

**Complexity.**

- Build is O(n) time and O(n) memory (about 2n bucket entries for n ≈ 10,000).
- Lookup is O(b) in the worst case, where b is the bucket size. In the cleaned list the largest single-letter bucket is about 1,100 words and the largest two-letter bucket is a few hundred. It usually ends much earlier, because frequent words come first.
- `rankOf` is O(1).

**Chunked build (Requirement 11.2).** The Suggestion_Service calls `builder.step(WORD_INDEX_STEP)` once per animation frame through the injected `Scheduler.requestFrame`, with `WORD_INDEX_STEP = 2000`. The first step also does the `split("\n")` of an 80 kB string, which takes about 1 ms. Each step does about 2,000 regex tests and map pushes, a few milliseconds even at 4x CPU throttling. That keeps every main-thread task well under 50 ms. Five frames build the whole index.

### 3. Ranking (`src/compose/suggest/rank.ts`)

```ts
export const ABSENT_RANK = 20_000;   // words not in the Word_List, or any word before the index loads
export const COUNT_CAP = 100_000;     // counts above this score as the cap (keeps products exact)

export interface Candidate { readonly text: string; readonly rank: number; readonly count: number }

/** Negative when `a` ranks before `b`. A total order: score, then rank, then code-unit order. */
export function compareCandidates(a: Candidate, b: Candidate): number;
```

The score is `2·ln(1 + count) − ln(rank + 1)`, where higher is better. It is compared without floating point. With `c = min(count, COUNT_CAP)`, `a` comes before `b` when `(rank_a + 1)·(1 + c_b)² < (rank_b + 1)·(1 + c_a)²`. The largest product is 20,001 × 100,001² ≈ 2·10¹⁴, below 2⁵³, so the comparison is exact.

Ties are broken by `rank` ascending, then by plain `<` on the strings. `localeCompare` is not used, because its result depends on the locale.

What the formula means:

- One spoken use multiplies a word's effective rank by ¼. A word spoken once at rank r beats every unspoken word ranked worse than (r + 1)/4 − 1. In particular it beats every unspoken word of equal or worse rank (Requirement 2.3).
- A learned word absent from the list (rank 20,000) spoken once ties with list rank 5,000. Spoken three times, it ties with rank 1,250. Spoken ten times, it ties with rank 165. Names and the operator's own terms rise quickly but do not push out "the" after one use.

### 4. Expanders (`src/compose/suggest/expander.ts`)

```ts
export interface ExpanderContext {
  readonly message: string;
  /** The Current_Token as typed (Completion_Mode only). */
  readonly token: string;
}

export interface ExpansionCandidate {
  /** Replacement text for the Current_Token. */
  readonly text: string;
}

export interface Expander {
  /** Stable id, carried on the Suggestion ("shorthand", later "sentence"). */
  readonly id: string;
  expand(context: ExpanderContext): readonly ExpansionCandidate[];
}

/** Operator entries win over built-in entries with the same key (Requirement 4.3). Keys are lower-cased. */
export function mergeShorthand(
  builtIn: readonly (readonly [string, string])[],
  operator: readonly (readonly [string, string])[],
): ReadonlyMap<string, string>;

/** Returns the expansion of the lower-cased token, or nothing. */
export function createShorthandExpander(dictionary: ReadonlyMap<string, string>): Expander;
```

The Suggest_Engine takes `readonly Expander[]`. It calls the expanders in order and puts their candidates first, in that order (Requirements 4.5 and 4.6). A later sentence-level expander is appended to the array by the Suggestion_Service. `computeSuggestions` does not change.

### 5. Suggest_Engine (`src/compose/suggest/suggest.ts`)

```ts
export type SuggestionKind = "completion" | "next-word" | "expansion";

export interface Suggestion {
  readonly kind: SuggestionKind;
  /** Text to insert. Lower case for completions and next words. */
  readonly text: string;
  /** For expansions: the token that was expanded ("wtr"). */
  readonly trigger?: string;
  /** For expansions: the Expander id. */
  readonly source?: string;
  /**
   * Follow-up (item 2): "finished-word" when the suggestion was computed for the Finished_Word
   * in Next_Word_Mode, so accepting it replaces that word. Absent: the Current_Token is replaced
   * (Completion_Mode) or the text is appended (next-word).
   */
  readonly replaces?: "finished-word";
}

export const MAX_SUGGESTIONS = 3;

export interface SuggestInput {
  readonly message: string;
  readonly index: WordIndex | null;              // null while loading or after a failure
  readonly learned: ReadonlyMap<string, number>; // Learned_Vocabulary
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>; // Word_Pairs
  readonly expanders: readonly Expander[];
  readonly blocklist: ReadonlySet<string>;
}

export function computeSuggestions(input: SuggestInput): readonly Suggestion[];

/** True when every word of `text` (split on spaces, normalised) is absent from the blocklist. */
export function isAllowed(text: string, blocklist: ReadonlySet<string>): boolean;
```

Algorithm:

1. `mode = suggestMode(message)`. In `empty` mode, return `[]` (Requirement 1.2).
2. **Completion mode** (Requirement 1.3), with `token = currentToken(message)` and `t = token.toLowerCase()`:
   1. Expansions: for each expander in order, take each candidate whose text is not empty, as `{ kind: "expansion", text, trigger: token, source: id }` (Requirement 4.2).
   2. Completions, only if `WORD_TOKEN.test(token)` (Requirement 1.5):
      - `learnedMatches`: the learned words `w` with `w.startsWith(t)` and `w.length > t.length` (Requirement 2.5), as candidates with `rank = index?.rankOf(w) ?? ABSENT_RANK`.
      - `listMatches`: `index ? index.lookup(t, MAX_SUGGESTIONS + learnedMatches.length + expansions.length + 1) : []` (Requirement 2.6), keeping words longer than `t` that are not already in `learnedMatches`. Each has `count = 0` and its list rank.
      - Sort `learnedMatches ∪ listMatches` with `compareCandidates`.
   3. Concatenate expansions, then completions. Drop texts that fail `isAllowed` (Requirement 9.5). Drop texts already present, compared case-insensitively, keeping the first; this keeps an expansion over an equal completion (Requirements 1.8 and 4.4). Take the first three (Requirement 1.7).
3. **Next-word mode** (Requirement 1.4), with `raw` the last non-space run before the trailing space:
   - If `endsSentence(raw)`, return `[]` (Requirement 1.6).
   - `first = normaliseWord(raw)`. This removes a trailing ",", as Requirement 3.1 asks, and any other edge punctuation, the same way learning does.
   - Look up `pairs.get(first)`. If it is missing or empty, return `[]` (Requirement 3.3).
   - Sort the second words by count descending, then by `index?.rankOf ?? ABSENT_RANK`, then by code-unit order (Requirement 3.2). Filter with `isAllowed`, de-duplicate and take three. No bundled pair data exists (Requirement 3.4).
4. All completion and next-word texts are lower case because they come from lower-cased sources (Requirement 2.7). Capitals are applied only by the Composer.

**Follow-up: Next_Word_Mode with a Finished_Word (Requirement 19).** Step 3 becomes:

1. `raw = previousRaw(message)`. If `endsSentence(raw)`, return `[]` (Requirement 1.6).
2. `finished = WORD_TOKEN.test(raw) ? raw : null` (the Finished_Word; Requirement 19.5). A new helper `finishedWord(message): string | null` in `tokens.ts` returns this.
3. If `finished` is not null:
   - Expansions: call each Expander with `{ message, token: finished }` and keep non-empty candidates as `{ kind: "expansion", text, trigger: finished, source: id, replaces: "finished-word" }` (Requirement 19.1).
   - `known = index?.rankOf(f) !== undefined || (learned.get(f) ?? 0) > 0`, with `f = finished.toLowerCase()`. If not `known`, run the existing `completions(input, finished, expansions.length)` and mark each result `replaces: "finished-word"` (Requirements 19.2 and 19.3). Ranking is unchanged.
4. Next words: as before, from `pairs.get(normaliseWord(raw))`, sorted by count, rank and code units (Requirement 19.4).
5. `finalise([...expansions, ...finishedCompletions, ...nextWords])`: de-duplicate case-insensitively keeping the first, take three (Requirement 19.8).

So "Wtr " gives `[{ expansion "water", trigger "Wtr", replaces "finished-word" }, …next words after "wtr"]`. "Nu " (not a Known_Word) gives the completions of "nu" first. "Need " (a Known_Word) gives next words only, exactly as before. Before the Word_Index loads, `known` uses learned words only, so an unlearned list word such as "nee" would offer completions; that matches Requirement 2.6.

**Follow-up: the Blocklist filters only the bundled Word_List (Requirement 9.5 and 9.8).** The Word_Index builder already drops Blocklist words, so no list word can reach the engine. `finalise` stops calling `isAllowed`, and expansions, learned completions and next words are not filtered. The `listMatches` loop keeps its `isAllowed` check as a guard on the index (it is a no-op on a correctly built index), so `SuggestInput.blocklist` and `isAllowed` stay in the API. Learned words are already stored whatever they are, so the change takes effect for words the operator has spoken before.

**Why the candidate pool is enough.** In the final top three, an unlearned list word competes only on rank. It can be displaced by learned words, by an expansion with the same text, or by the token itself. So the `limit` above always fetches at least the first three unlearned words that survive filtering. The model-based property (Property 5) and the determinism property (Property 3) both check this indirectly. Property 11 checks it directly against a brute-force ranker.

**Cost per call.** The function does one learned-map scan (at most 5,000 entries), one bucket scan and a sort of at most about 5,000 items in the worst case. In practice it sorts a few dozen. In Node this is well under the 2 ms median budget (Requirement 11.3), and the performance test proves it.

### 6. Learning (`src/compose/suggest/learn.ts`)

```ts
export interface Learning {
  /** Each kept word once per occurrence, in order. */
  readonly words: readonly string[];
  /** Adjacent kept words within one sentence, in order. */
  readonly pairs: readonly (readonly [string, string])[];
}

export function extractLearning(spokenText: string): Learning;
```

The text is split on whitespace. Each raw token becomes `w = normaliseWord(raw)`:

- If `w` has no letter, it is skipped and breaks the pair chain (Requirement 6.6).
- Otherwise `w` is pushed. If the previous kept word is in the same sentence, the pair (previous, w) is pushed (Requirement 6.2).
- After `w`, `endsSentence(raw)` closes the sentence (Requirement 6.3). A comma does not.

### 7. Accept (`src/compose/composer.ts`, `src/compose/types.ts`)

A new Composer input:

```ts
export type AcceptSuggestion = {
  readonly type: "accept-suggestion";
  readonly text: string;
  readonly timestamp: number;
};
export type ComposerInput = KeyerOutput | MenuCommand | AcceptSuggestion;
```

A pure helper in `composer.ts`:

```ts
/** Replaces the Current_Token with `text` plus one space, then applies Sentence_Case. */
export function acceptText(message: string, text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean === "") return message;
  const head = message.slice(0, message.length - currentToken(message).length);
  return sentenceCase(head + clean + " ");
}
```

`composerReduce` handles `accept-suggestion` with `withMessage(state, acceptText(state.message, input.text))`. It emits no events and does not touch the log or tape.

- In Next_Word_Mode, `currentToken` is `""`, so `head` is the whole message, which already ends with one space. Only the text and one space are appended (Requirement 5.4).
- `head` is unchanged by `sentenceCase`, because the message was already in Sentence_Case and `head` is empty or ends with a space. `sentenceCase` decides each letter from the characters before it, plus (for the pronoun I) the rest of the letter's own word, and never looks past a space. So every character before the token survives (Requirements 5.2 and 16.1). The compose-screen design states this as Property 21.
- `clean` has no leading space and no double spaces. `head` ends with a space or is empty. So the result keeps the no-leading-space and no-double-space invariants (Requirement 5.6).
- On an empty message, the result is `sentenceCase(text + " ")`. The reducer stays total, even though the engine never offers suggestions for an empty message.

Existing inputs are untouched (Requirement 15.3). A word pause or a `cmd:space` after "ty" still calls `appendSpace` and never expands it (Requirement 4.7).

**Follow-up: accepting a Finished_Word_Suggestion (Requirement 19.6).** The token ends with a space, so `currentToken` is `""` and the old rule would append. The input and the helper gain an optional target:

```ts
export type AcceptSuggestion = {
  readonly type: "accept-suggestion";
  readonly text: string;
  readonly timestamp: number;
  /** Absent: replace the Current_Token. "finished-word": replace the Finished_Word and its trailing space. */
  readonly replaces?: "finished-word";
};

export function acceptText(message: string, text: string, replaces?: "finished-word"): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean === "") return message;
  const finished = replaces === "finished-word" ? finishedWord(message) : null;
  const cut = finished === null ? currentToken(message).length : finished.length + 1; // word plus its space
  const head = message.slice(0, message.length - cut);
  return sentenceCase(head + clean + " ");
}
```

- "Wtr " with `("water", "finished-word")`: `head = ""`, result "Water ". "I need wtr ": `head = "I need "`, result "I need water ". Exactly one space, because the old trailing space is cut together with the word.
- If `replaces` is "finished-word" but the message has no Finished_Word (it was edited, or the reducer gets an arbitrary input), the rule falls back to the Current_Token rule. The reducer stays total, and the controller's stale check prevents this case in practice.
- The head argument of Component 7 still holds: `head` ends with a space or is empty and is a prefix of a Sentence_Case message, so every character before the Finished_Word survives and the invariants hold (Requirement 19.7).
- `composerReduce` passes `input.replaces` through. Calls without `replaces` behave exactly as before, so Properties 1 to 3 are unchanged.

### 8. Vocabulary store (`src/state/vocabulary.ts`, `src/state/vocabulary-store.ts`)

The pure part, `vocabulary.ts`:

```ts
export const VOCABULARY_KEY = "sounder:v1:vocabulary";
export const VOCABULARY_VERSION = 1;
export const MAX_LEARNED_WORDS = 5_000;
export const MAX_WORD_PAIRS = 20_000;

export interface CountEntry { readonly count: number; readonly tick: number }

export interface VocabularyState {
  readonly words: ReadonlyMap<string, CountEntry>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, CountEntry>>;
  readonly shorthand: ReadonlyMap<string, string>;
  /** Learning counter. Increments once per learn call; stands in for "time" in eviction. */
  readonly tick: number;
}

export const EMPTY_VOCABULARY: VocabularyState;

export function learnFromText(state: VocabularyState, spokenText: string): VocabularyState;
export function clearLearned(state: VocabularyState): VocabularyState;            // keeps shorthand
export function addShorthandEntry(state: VocabularyState, key: string, expansion: string):
  { ok: true; state: VocabularyState } | { ok: false; error: ShorthandFormatError };
export function removeShorthandEntry(state: VocabularyState, key: string): VocabularyState;
export function enforceLimits(state: VocabularyState): VocabularyState;

export function serialiseVocabulary(state: VocabularyState): VocabularyData;     // canonical, sorted
export function sanitiseVocabulary(value: unknown): VocabularyState;              // never throws
```

- `learnFromText` calls `extractLearning`. It uses `tick + 1` as the new tick, adds one to each word occurrence and each pair, stamps each touched entry with the new tick, then calls `enforceLimits` (Requirements 6.1, 6.2 and 6.5).
- `enforceLimits` removes words in the order (count ascending, tick ascending, word ascending) until at most 5,000 remain. It does the same for pairs, keyed by (first, second), until at most 20,000 remain, and drops any `first` whose inner map becomes empty. "Oldest" means the least recently learned, using the store's tick, so there is no clock (Requirement 6.5).
- `addShorthandEntry` lower-cases the key and validates the entry with `checkShorthandEntry` (Requirement 8.6).

The store part, `vocabulary-store.ts`, follows the `settings-store.ts` pattern:

```ts
export interface VocabularyView {
  readonly learned: ReadonlyMap<string, number>;
  readonly pairs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly operatorShorthand: readonly (readonly [string, string])[];
  /** Increments on every change; used as a memo key. */
  readonly revision: number;
}

export interface VocabularyStore {
  getView(): VocabularyView;
  learnFromSpoken(text: string): void;
  clearLearned(): void;
  addShorthand(key: string, expansion: string): { ok: true } | { ok: false; error: ShorthandFormatError };
  removeShorthand(key: string): void;
  listShorthand(): readonly (readonly [string, string])[];
  subscribe(listener: () => void): () => void;
}

export function createVocabularyStore(storage?: Storage | null): VocabularyStore;
```

- The Zustand state is `VocabularyData`, which is plain JSON. `persist` options: `name: VOCABULARY_KEY`, `version: 1`, `storage: createJSONStorage(() => resolved)`, `partialize: (s) => s` (data only), `migrate: (p) => serialiseVocabulary(sanitiseVocabulary(p))` (a later version adds its step here), and `merge: (p, current) => serialiseVocabulary(sanitiseVocabulary(p))`. The `revision` counter lives outside the persisted data.
- `getView()` builds the read-only Maps once per revision and caches them. Mutators go through the pure reducers, then `setState(serialiseVocabulary(next))`.
- The only mutators of words and pairs are `learnFromSpoken` and `clearLearned` (Requirement 6.4).
- There is no network, and nothing is imported from `src/ui` or React (Requirements 8.7 and 8.8).

### 9. Data (`src/data/`)

| File | Export | Notes |
|---|---|---|
| `shorthand.ts` | `BUILT_IN_SHORTHAND: readonly (readonly [string, string])[]` | The ten required entries: pls→please, ty→thank you, u→you, ur→your, wtr→water, msg→message, tmrw→tomorrow, abt→about, ok→okay, rn→right now. More can be added later; the format test guards them |
| `blocklist.ts` | `BLOCKLIST: readonly string[]` | Generated. About 272 lower-case single words (279 single-word LDNOOBW entries minus the 7 allowlisted). A header comment gives the source, commit, licence and allowlist |
| `word-list.ts` | `WORD_LIST_TEXT: string` | Generated. Newline-joined words in frequency order. **Imported only through `load-word-list.ts`** |
| `load-word-list.ts` | `loadWordListText(): Promise<string>` | `import("./word-list").then((m) => m.WORD_LIST_TEXT)` |
| `index.ts` | Re-exports `BUILT_IN_SHORTHAND`, `BLOCKLIST` and `loadWordListText` | Never re-exports `word-list.ts` statically |

A single string is used rather than a 10,000-element array literal. It is smaller in the chunk and faster to parse, and `split("\n")` is the first build step.

**Generator** (`tools/word-list/build-word-list.mjs`). This is a maintainer script with no network access. It reads:

- `tools/word-list/sources/1grams_english-fiction.csv` and `tools/word-list/sources/ldnoobw-en.txt`, both committed at the pinned commits with their licence text alongside;
- `tools/word-list/allowlist.txt`.

It writes `src/data/word-list.ts` and `src/data/blocklist.ts`. Processing steps:

1. Drop the header row and take the `ngram` column.
2. Lower-case.
3. Keep `^[a-z']+$`.
4. De-duplicate, keeping the first and so the best rank.
5. Blocklist = the LDNOOBW lines without a space, lower-cased, minus the allowlist.
6. Remove Blocklist words.
7. Join with `\n`.

`tools/` is never imported by `src/`. The generator writes files with Node's `fs` rather than shell redirection. After running it, the implementer runs `npm run check` so the save hooks' checks still happen.

**Follow-up: care vocabulary (Requirements 9.9 to 9.11).** `tools/word-list/allowlist.txt` gains anus, rectum, vagina, vulva, genitals and sex, so it holds thirteen words. As built (task 9.3), the generator never writes files: `--print word-list` and `--print blocklist` print the expected contents, and check mode compares them byte for byte with the committed files. Regenerating means:

- update the allowlist and the allowlist comment in `BLOCKLIST_HEADER` in `build-word-list.mjs`;
- write `src/data/blocklist.ts` and the changed lines of `src/data/word-list.ts` with the file tools from the `--print` output (the newly allowed words are inserted at their frequency positions; nothing else moves);
- run `npm run data:word-list` until it reports both files match, and `--stats` for the new counts.

The Word_List grows by the number of the six words present in the fiction list, and the Blocklist shrinks by the number present in LDNOOBW's single-word entries. Both counts are recorded in NOTICE.md, `tools/word-list/README.md` and the build log. The Word_List stays inside 8,000 to 12,000.

### 10. Suggestion_Service (`src/ui/compose/suggestion-service.ts`)

```ts
export type WordListStatus = "idle" | "loading" | "ready" | "failed";

export interface SuggestionService {
  /** Starts the lazy load once (idempotent). Called from controller.start(), i.e. after first render. */
  load(): void;
  status(): WordListStatus;
  /** Memoised on (message, vocabulary revision, index revision). */
  compute(message: string): readonly Suggestion[];
  learn(spokenText: string): void;
  clearLearned(): void;
  subscribe(listener: () => void): () => void;   // status or vocabulary changed
}

export interface SuggestionServiceDeps {
  readonly vocabulary: VocabularyStore;
  readonly builtInShorthand: readonly (readonly [string, string])[];
  readonly blocklist: readonly string[];
  readonly loadWordList: () => Promise<string>;
  readonly scheduler: Scheduler;
}

export function createSuggestionService(deps: SuggestionServiceDeps): SuggestionService;
```

- **Expanders.** `[createShorthandExpander(mergeShorthand(builtInShorthand, view.operatorShorthand))]`, rebuilt only when the vocabulary revision changes. Shorthand and the Blocklist are in the initial bundle, so they work at first render (Requirement 10.6).
- **Memo (Requirement 11.5).** The service keeps the last `(message, revision, indexRevision)` and its result. `indexRevision` goes from 0 to 1 when the index is ready.
- **Loading.** `load()` sets the status to `loading` and awaits `loadWordList()`. It then runs `createWordIndexBuilder(text, blocklistSet)` one step per frame and sets the status to `ready`. If the import rejects, or the builder throws, the status becomes `failed` (Requirement 10.5). Either way, subscribers are notified.
- The service reads no clock and sets no timer. Frames come from the injected `Scheduler`.

### 11. Compose_Controller changes (`src/ui/compose/compose-controller.ts`)

These are additions only. Existing behaviour without the new optional dependency is unchanged, so the current unit tests that build the rig without suggestions keep their expectations.

```ts
export interface ComposeControllerDeps {
  // …existing…
  /** Optional: absent means no suggestions (current tests). */
  suggestions?: SuggestionService;
}

export interface SuggestionView {
  readonly id: string;              // "suggestion-0" … "suggestion-2"
  readonly kind: SuggestionKind;
  readonly text: string;            // as stored ("water")
  readonly label: string;           // as it would be inserted: "Water", or "wtr → Water"
  readonly spokenLabel: string;     // "Water", or "wtr, shorthand for Water"
}

export interface ComposeSnapshot {
  // …existing…
  readonly suggestions: readonly SuggestionView[];
  readonly wordListStatus: WordListStatus | "off";
  /** "learned-cleared" until the next press (Requirement 7.5). */
  readonly notice: "learned-cleared" | null;
}
```

- **Labels.** `label` is the tail of `acceptText(message, text)` without its trailing space. The strip and the menu therefore show exactly what one long hold and one hold will add, capital included.
- **Computing.** `rebuild()` sets `suggestions = deps.suggestions?.compute(composer.message) ?? []`. The service memoises, so most rebuilds (every frame while a press is down) cost a comparison.
- A letter commit happens in a frame tick, not in a down or up handler. `handleOutputs` plays the sound cue before `emit()`, and therefore before `compute` runs. The compute is bounded by the Reference_Device_Budget, so the letter and its suggestions appear in the same frame (Requirement 11.4).
- **Learning.** In `handleComposerEvents`, the `spoken` case also calls `deps.suggestions?.learn(event.text)` (Requirement 6.1). Nothing else calls `learn`.
- **Announcements (Requirement 14).** The controller keeps `suggestionKey: string`, the joined spoken labels of the list last seen at a trigger. After a batch of outputs or a menu choice that changed `composer.message` (a letter, a space, a delete, or an accept), it calls `suggestionAnnouncement(previousKey, list)` from `suggestion-announce.ts`. If the result has text, the text is appended to this batch's announcement with ". ". The letter is then heard first, in one atomic live-region update (Requirement 14.5), and there is at most one suggestion announcement per batch, so at most one per committed letter (Requirement 14.2).
- **Accept.** `ComposeControllerActions` gains two methods:

  ```ts
  acceptSuggestion(suggestion: Suggestion): void;
  clearLearnedWords(): void;
  ```

  `acceptSuggestion` first checks that the suggestion is still in `compute(composer.message)`, comparing kind and text case-insensitively. If it is not, the message is left unchanged and "That suggestion no longer fits. Menu closed." is announced (Requirement 5.7). Otherwise it applies `{ type: "accept-suggestion", text, timestamp: clock.now() }`. `finishChoice` already plays "item chosen" and closes the menu (Requirement 5.5).
- **Clearing.** `clearLearnedWords` calls `deps.suggestions?.clearLearned()`, sets `notice = "learned-cleared"` and announces "Learned words cleared". The notice clears on the next `down`, as `nothingToSay` does (Requirement 7.5).
- **Menu with suggestions.** `items` becomes `let items`. `openMenu()` rebuilds it as `buildMenuItems([...deps.menuRegistry, ...suggestionMenuItems(snapshot.suggestions)])`. The list therefore stays frozen while the menu is open (Requirement 13.5), and `scan = { listLength: items.length, index: 0 }`. Because suggestion items have orders 1 to 3, index 0 is the first suggestion when there is one, and Space when there is none (Requirements 13.2 and 13.3). Wrap-around comes from `scanReduce` (Requirement 13.8). `closeMenu()` and `leaveConfirmation()` keep using the frozen `items`.
- **Load start.** `start()` calls `deps.suggestions?.load()` and subscribes to the service, emitting on change. `start()` runs from `useEffect`, after the Compose screen's first render (Requirement 10.1).
- **Follow-up: Finished_Word suggestions (Requirement 19.6 and 19.10).** The `replaces` field travels with the suggestion end to end:
  - `SuggestionView` (`src/ui/compose/suggestion-view.ts`) gains `replaces?: "finished-word"`. `suggestionViews` computes `after = acceptText(message, s.text, s.replaces)` and takes `display` from the part of `after` past the replaced head (for a finished word, the head is `message` minus the Finished_Word and its space). The label is then "wtr → Water" as for any expansion.
  - `suggestionMenuItems` passes `{ kind, text, replaces }` to `acceptSuggestion`, and the `ComposeControllerActions.acceptSuggestion` parameter type gains `replaces?`.
  - The stale check in `acceptSuggestion` also compares `replaces`, and the applied input is `{ type: "accept-suggestion", text, replaces, timestamp: clock.now() }`.
  - `ActionMenu.tsx` and `SuggestionStrip.tsx` are unchanged; they render the labels they are given.

### 12. Menu_Item_Registry (`src/ui/compose/menu-registry.ts`)

`coreMenuItems` stays unchanged. Its existing unit test still lists Space, Delete, Speak, Clear message and Close. These are added:

```ts
/** Items for the vocabulary feature. App appends them to the registry. */
export const vocabularyMenuItems: readonly MenuItem[] = [
  {
    id: "clear-learned",
    label: "Clear learned words",
    order: 45,                                    // after "Clear message" (40), before "Close" (1000)
    confirm: { confirmLabel: "Clear learned words", cancelLabel: "Cancel" },
    action: (c) => c.clearLearnedWords(),
  },
];

/** One item per suggestion, in rank order, before Space (order 10). */
export function suggestionMenuItems(suggestions: readonly SuggestionView[]): readonly MenuItem[] {
  return suggestions.map((s, i) => ({
    id: s.id,
    label: s.label,
    spokenLabel: s.spokenLabel,
    order: 1 + i,
    action: (c) => c.acceptSuggestion({ kind: s.kind, text: s.text }),
  }));
}
```

`MenuItem` and `MenuItemView` gain an optional, generic `spokenLabel?: string`. `ActionMenu.tsx` renders it as the option's `aria-label` for any item that has one, and the arrow "→" is inside the visible label only. The component does not branch on item ids or kinds (Requirement 13.6). The menu-open and scan announcements use `spokenLabel ?? label`.

The existing confirmation flow handles "Clear learned words": Cancel is item 0 and highlighted first, a tap moves to the confirm item, a hold confirms, and a long hold calls `leaveConfirmation()` (Requirements 7.2 and 7.4).

`App.tsx` passes `menuRegistry: [...coreMenuItems, ...vocabularyMenuItems]` and `suggestions: services.suggestions`.

### 13. Suggestion_Strip (`src/ui/compose/SuggestionStrip.tsx`, `compose.css`)

```ts
interface SuggestionStripProps {
  /** Strings are accepted as plain completions, so existing callers and tests keep working. */
  readonly suggestions?: readonly (string | SuggestionView)[];
}
```

- Each pill shows `label`. An expansion is drawn as `<span>wtr</span><span aria-hidden="true"> → </span><span>Water</span><span class="sr-only">, shorthand</span>`, so the marking does not rely on colour (Requirement 12.2).
- CSS changes to `.suggestions__pill`:
  - `font-size: 1.375rem` (22 px, Requirement 12.1).
  - `flex: 0 0 auto`, removing `max-width: 33%`, `overflow: hidden` and `text-overflow: ellipsis` (Requirement 12.3).
  - Colours come from tokens only, with no `--signal` (Requirement 12.7).

  The `.suggestions` row keeps `min-height: 40px`, which the existing test checks, and gets a fixed `height` equal to one pill row plus `flex-wrap: wrap; overflow: hidden`. Its position and height do not change (Requirement 12.5).
- **Fit (Requirement 12.4).** A `useLayoutEffect` measures the row and the pills with `getBoundingClientRect` and calls the pure `visiblePillCount(rowWidth, pillWidths, gap)` from `suggestion-fit.ts`. That function returns the largest k such that the first k pills, with gaps, fit in one row. Pills from index k onward get `hidden`. Measuring again on resize uses the existing `useElementWidth`. With flex-wrap, a pill that does not fit can never sit before one that does, so what is shown is always a rank-order prefix. The Action_Menu still lists every suggestion.
- The strip remains information only: no button, tabindex or handler (Requirement 12.6).

### 14. Action_Menu fit at 360 × 640 (Requirement 13.7)

**Measurement.** From the current build's 360 × 640 screenshot (`docs/screenshots/compose-menu-open-360x640.png`), the menu box runs from about y = 8 to y = 345 (337 px). The controls (meter row, status and key) take the rest. With the short-phone rule (`max-height: 720px`: items `min-height: 40px`, `1.25rem`, gap 8 px), five items use about 240 px.

**Constraint.** With three suggestions there are nine items: three suggestions, Space, Delete, Speak, Clear message, Clear learned words and Close. Nine items at the current density need about 430 px, which does not fit.

**Design.** A generic dense layout, `action-menu--dense`, applies when `menu.items.length > 6` inside the existing short-phone media query. It is keyed on count, not on ids, so Requirement 13.6 holds:

| Property | Normal | Dense |
|---|---|---|
| Title | visible | visually hidden (`sr-only`), still the listbox's label |
| Menu padding | 16 px | 8 px |
| Item font | 1.25rem | 1.125rem (18 px bold, the WCAG "large text" weight and size) |
| Item min-height | 40 px | none (content plus 4 px border each side ≈ 29 px) |
| List gap | 8 px | 2 px |
| Help line | visible | visible |

**Budget.** The inner height is 337 − 4 (border) − 16 (padding) = 317 px. The help line and its gap take about 25 px, leaving about 292 px. Nine items at about 29 px with eight 2 px gaps need about 277 px, which leaves about 15 px of margin. The highlight keeps its 4 px `--brass` border, scale-up and pointer mark (compose-design-pass 13.6). The scale-up is a transform, so it does not affect layout.

**Verification and fallback.** These numbers are estimates from a screenshot. The Playwright layout test (Testing Strategy) is the gate: it measures the last item's bottom against the controls' top and checks that the menu does not scroll. If that test fails on a real device profile, there is a fallback. It needs a requirements change, so it is not adopted here: move "Clear message" and "Clear learned words" into a "Clear…" sub-list, which brings the main list to eight items.

### 15. Announcements (`src/ui/compose/suggestion-announce.ts`)

```ts
export function suggestionKey(list: readonly SuggestionView[]): string;          // spoken labels joined by "\n"
export function suggestionAnnouncement(previousKey: string, list: readonly SuggestionView[]):
  { readonly key: string; readonly text: string | null };
```

- `text` is `null` when the list is empty (Requirement 14.4) or when `suggestionKey(list) === previousKey` (Requirement 14.3).
- Otherwise `text` is `"Suggestions: " + spokenLabels.join(", ")` (Requirement 14.1).
- `key` is always the new key, so an empty list followed by the same list announces again.

### 16. Word-list notice (`ConversationLog.tsx`)

When `wordListStatus === "failed"`, `ConversationLog` shows a second `log__note`: "Word suggestions are not available on this device". This follows the existing speech-unavailable note. The log is the region that shrinks first (compose-design-pass 12.7), and both notes describe a missing device capability. The note is persistent, with no timer (Requirement 10.5). The prop is optional (`wordListUnavailable?: boolean`), so existing tests are unaffected.

## Data Models

### Suggestion

| Field | Type | Notes |
|---|---|---|
| `kind` | `"completion" \| "next-word" \| "expansion"` | |
| `text` | `string` | Completions and next words: lower case, Word_Characters. Expansions: Word_Character runs joined by single spaces (operator entries are validated) |
| `trigger` | `string?` | Expansions only: the token as typed |
| `source` | `string?` | Expansions only: the Expander id |

### Persisted vocabulary (`localStorage["sounder:v1:vocabulary"]`)

```json
{
  "state": {
    "words":     [["need", 4, 12], ["water", 3, 12]],
    "pairs":     [["i", "need", 2, 12], ["need", "water", 2, 12]],
    "shorthand": [["pcd", "please call my daughter"]],
    "tick": 12
  },
  "version": 1
}
```

- `words` holds `[word, count, tick]` tuples, sorted by word. `pairs` holds `[first, second, count, tick]`, sorted by (first, second). `shorthand` holds `[key, expansion]`, sorted by key.
- Tuples are used instead of objects keyed by word, so a word such as "constructor" can never collide with an `Object.prototype` property. In memory everything is a `Map`.
- `serialiseVocabulary` is canonical: equal states give identical JSON. The round-trip property depends on this.

**Sanitising rules (Requirement 8.3).** `sanitiseVocabulary` accepts any value and never throws.

- A field that is not an array becomes empty.
- A tuple is dropped if it has the wrong length or types, a word that fails `normaliseWord(w) === w` or has no letter, a count that is not a positive safe integer, or a tick that is not a non-negative safe integer.
- A shorthand tuple is dropped if `checkShorthandEntry` rejects it.
- Duplicate keys keep the entry with the highest count, then the highest tick.
- `tick` becomes `max(stored tick if valid, every entry tick)`.
- `enforceLimits` is applied last, so oversized stored data is trimmed.

**Migration.** `VOCABULARY_VERSION = 1` is the first shape. `migrate(persisted, version)` currently returns `serialiseVocabulary(sanitiseVocabulary(persisted))`. A later shape change adds a `version === 1` step before that call. That matches the comment pattern in `settings-store.ts`.

### Word list (`src/data/word-list.ts`, generated)

```ts
/**
 * Generated by tools/word-list/build-word-list.mjs. Do not edit.
 * Source: orgtre/google-books-ngram-frequency @ e20471c, ngrams/1grams_english-fiction.csv
 * Licence: CC BY 3.0 Unported. See NOTICE.md.
 */
export const WORD_LIST_TEXT = "the\nand\nto\n…";
```

### NOTICE.md additions (Requirements 9.2 and 9.3)

The "Data files" section replaces its placeholder with two entries:

- **Word list.** Source URL `https://github.com/orgtre/google-books-ngram-frequency` (file `ngrams/1grams_english-fiction.csv`, commit `e20471c15a758be3362b16d07870b34df4f7ccc3`). Upstream: Google Books Ngram Corpus v3 (20200217). Licence CC BY 3.0 Unported (`https://creativecommons.org/licenses/by/3.0/`). Processing: lower-cased, restricted to `[a-z']`, de-duplicated, Blocklist words removed, frequency order kept.
- **Blocklist.** Source URL `https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words` (file `en`, commit `5faf2ba42d7b1c0977169ec3611df25a3c08eb13`). © 2012–2020 Shutterstock, Inc. Licence CC BY 4.0 (`https://creativecommons.org/licenses/by/4.0/`). Processing: single-word entries only, lower-cased, minus the repository's allowlist (`tools/word-list/allowlist.txt`: butt, escort, nipple, nipples, penis, suck, sucks). Used only to hide words from suggestions; the operator can still key and speak any word.
- **Allowlist and built-in shorthand.** Written for this repository, MIT.
- **Follow-up.** The Blocklist entry lists all thirteen Allowlist words and says why: they are care and body words an operator may need with a carer or clinician, and the original seven were approved by the maintainer while the six added (anus, genitals, rectum, sex, vagina, vulva) came from the hands-on review. It also says that the Blocklist filters only the bundled Word_List and never the operator's own spoken words. The word and entry counts are updated.

### Snapshot additions

| Field | Type | Meaning |
|---|---|---|
| `suggestions` | `readonly SuggestionView[]` | The current Suggestion_List with display labels |
| `wordListStatus` | `"off" \| "idle" \| "loading" \| "ready" \| "failed"` | `"off"` when no service is wired. Also exposed as `data-word-list` on the compose root for end-to-end tests |
| `notice` | `"learned-cleared" \| null` | Shown in the status block until the next press |
| `menu.items[].spokenLabel` | `string?` | Accessible name of a menu option |

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system. It is a formal statement about what the system should do. Properties connect the human-readable specification to guarantees a machine can check.*

Numbering continues from 1 within this spec. Tags use the form `Feature: suggestions-and-shorthand, Property N: …`.

### Property 1: Accepting a suggestion replaces only the Current_Token

For any Message `m` in Sentence_Case that satisfies the Composer invariants (no leading space, no double space), and any non-empty Suggestion text `s` of Word_Characters and single spaces, let `head = m` minus `currentToken(m)` and `r = acceptText(m, s)`. Then:

- `r` starts with `head`.
- `r` equals `sentenceCase(head + s + " ")`, so it ends with the Sentence_Case form of `s` in context, followed by exactly one space.
- `r` satisfies the Composer invariants.

This includes messages that end with a space (Next_Word_Mode), where `head = m`.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.6, 16.1, 2.7**

### Property 2: Accept keeps every Composer invariant inside arbitrary input streams

For any sequence of Composer inputs drawn from the existing generators plus `accept-suggestion` inputs with arbitrary text (including empty and whitespace-only text), every intermediate state satisfies the following, and `composerReduce` never throws:

- `message === sentenceCase(message)`;
- the message has no leading space and no double space;
- the log and tape are unchanged by `accept-suggestion` inputs.

**Validates: Requirements 5.6, 15.3**

### Property 3: Ending a shorthand token never expands it

For any Message whose Current_Token is a Shorthand_Dictionary key, applying a keyer `space` output or `cmd:space` gives exactly `message + " "`.

**Validates: Requirements 4.7**

### Property 4: Completions extend the token and are lower case

For any Message in Completion_Mode, any Word_Index (or none) and any Learned_Vocabulary, every Suggestion of kind `completion`:

- starts with the Current_Token, compared case-insensitively;
- is strictly longer than the Current_Token;
- equals its own lower case.

If the Current_Token contains a non-Word_Character, there are no completions.

**Validates: Requirements 1.5, 2.1, 2.2, 2.7, 16.2**

### Property 5: Mode gating

For any Message and any data:

- if the Message is empty, the list is empty;
- in Completion_Mode, every kind is `completion` or `expansion`;
- in Next_Word_Mode, every kind is `next-word`, or `expansion` or `completion` with `replaces: "finished-word"` (follow-up, Requirement 19);
- only Next_Word_Mode Suggestions carry `replaces`;
- if the Previous_Word ends with ".", "?" or "!" (optionally followed by closing quotes or brackets), the list is empty, even when Word_Pairs hold entries for the normalised word.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.6, 19.5**

### Property 6: List shape, and the Blocklist filters only the bundled list

*Amended in the follow-up (item 5), at the user's request.* The first version said that no Suggestion contains a Blocklist word. The new version says which words must be withheld and which must still be offered, so it is a change of behaviour, not a weakening.

For any Message, Word_Index, Learned_Vocabulary, Word_Pairs, Operator_Shorthand and Blocklist, the Suggestion_List:

- has at most three entries;
- has entries whose texts are pairwise distinct, compared case-insensitively;
- contains no `completion` that is a Blocklist word with no Learned_Vocabulary count;
- equals the list computed with the same input but a Word_Index built with that Blocklist and an empty `blocklist` field, so that learned words, pairs and expansions are offered whether or not they are on the Blocklist.

The generators deliberately put Blocklist words into the Word_List, the learned words, the pairs and the shorthand expansions.

**Validates: Requirements 1.7, 1.8, 9.5, 9.8, 16.6**

### Property 7: Completion ranking matches a brute-force model

For any filtered Word_List (generated, up to 300 words), any Learned_Vocabulary (including words absent from the list), any Completion_Mode token, and an index that is either present or `null`, the completions equal those of a reference implementation. The reference:

- collects every list word (only when the index is present) and every learned word that starts with the token and is longer;
- scores each with `rank = listPosition ?? ABSENT_RANK` and `count = learned ?? 0`;
- sorts by the stated score with exact rational comparison, then rank, then code units;
- removes texts equal to an expansion, de-duplicates and takes the first three minus the expansions already present.

When the index is `null`, every completion is a learned word. *Follow-up (item 5):* the reference no longer drops Blocklist words from learned words or expansions; list words are already absent from the index.

**Validates: Requirements 2.1, 2.3, 2.5, 2.6**

### Property 8: The candidate order is total, and use only ever helps

For any candidates `a`, `b` and `c`, `compareCandidates`:

- is antisymmetric (`sign(cmp(a,b)) = −sign(cmp(b,a))`);
- is transitive;
- returns 0 only when the texts are equal.

For any candidate, raising its count never moves it after a candidate it was before. For equal rank, a candidate with count ≥ 1 is ordered before one with count 0.

**Validates: Requirements 2.3, 2.4**

### Property 9: Next-word suggestions come from the operator's pairs, in order

For any Word_Pairs, any Word_Index or none, and any Next_Word_Mode Message whose Previous_Word does not end a sentence, the `next-word` Suggestions in the list, in order, equal the second words of `pairs.get(normaliseWord(previousWord))` sorted by count descending, then Word_List rank, then code units, minus texts already offered as Finished_Word_Suggestions, cut to the slots those leave. With no matching pair, which includes empty Word_Pairs over any index, there are no `next-word` Suggestions. *Follow-up:* the Blocklist no longer filters pairs (item 5), and the list may start with Finished_Word_Suggestions (item 2, Property 25).

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 9.8, 19.4**

### Property 10: Expansions come first, in Expander order

For any ordered list of Expanders (fakes with arbitrary outputs) and any Completion_Mode Message, the expansion Suggestions in the list:

- come before every completion;
- appear in the order of their Expanders, then in each Expander's own order.

When the token is a Shorthand_Dictionary key, the first Suggestion is that expansion, and no completion with the same text (case-insensitive) is present. *Follow-up (item 5):* expansion texts are no longer filtered by the Blocklist, so the expected order includes every non-empty, distinct expansion.

**Validates: Requirements 4.2, 4.4, 4.5, 4.6**

### Property 11: Operator shorthand overrides built-in shorthand

For any two lists of shorthand entries, `mergeShorthand(builtIn, operator)` maps every lower-cased key to the operator expansion when the operator list has that key, and to the built-in expansion otherwise. It has no other keys.

**Validates: Requirements 4.3**

### Property 12: Suggestions are deterministic and independent of insertion order

For any Message and data, computing the Suggestion_List twice gives equal lists. Building the Learned_Vocabulary, Word_Pairs and Operator_Shorthand from the same entries in any permutation of insertion order also gives an equal list (same Suggestions, same order).

**Validates: Requirements 2.4, 15.1, 16.3**

### Property 13: The Word_Index agrees with a linear filter

For any list of strings (including repeats, mixed case, non-word strings and Blocklist words), any non-empty prefix and any limit from 0 to 50, `buildWordIndex(text, blocklist).lookup(prefix, limit)` equals the reference:

1. lower-case each string;
2. keep `^[a-z']+$`;
3. drop repeats, keeping the first;
4. drop Blocklist words;
5. filter by `startsWith(prefix.toLowerCase())`;
6. take the first `limit`.

`rankOf(w)` equals `w`'s position in step 4's list. Building with any step size gives the same index.

**Validates: Requirements 2.1, 11.1, 16.5**

### Property 14: Learning counts exactly what was spoken

For any vocabulary state and any spoken text (generated from words, punctuation, digits and spacing), `learnFromText` changes counts as follows:

- each word's count rises by the number of tokens whose `normaliseWord` equals it and contains a letter;
- each pair's count rises by the number of adjacent kept tokens in the same sentence, where a sentence ends after a token for which `endsSentence` is true and a token without letters breaks adjacency;
- nothing else changes, until limits apply.

No stored word lacks a letter.

**Validates: Requirements 6.1, 6.2, 6.3, 6.6**

### Property 15: Only speaking and clearing change what is learned

For any sequence of switch presses and menu choices run through the Compose_Controller with fakes, the vocabulary revision changes exactly when:

- a `spoken` Composer event occurs, and the spoken text has at least one word containing a letter; or
- the "Clear learned words" confirm item is chosen.

Keyed, deleted and cleared message text never appears in the Learned_Vocabulary unless it was spoken.

**Validates: Requirements 6.4**

### Property 16: The vocabulary stays within its limits and evicts the least used first

For any sequence of spoken texts, after each `learnFromText`:

- the Learned_Vocabulary holds at most 5,000 words and the Word_Pairs at most 20,000 pairs;
- every evicted entry is no greater, in (count, tick, key) order, than every retained entry of the same kind.

The test runs with the caps lowered by a parameter so that eviction happens often.

**Validates: Requirements 6.5, 16.7**

### Property 17: Clearing forgets everything learned and keeps shorthand

For any vocabulary state and any sequence of spoken texts, after `clearLearned` the words and pairs are empty and the Operator_Shorthand is unchanged. For every Message, the Suggestion_List then equals the list computed with empty Learned_Vocabulary, empty Word_Pairs and the same Operator_Shorthand.

**Validates: Requirements 7.3, 7.6, 16.4**

### Property 18: Vocabulary serialisation round trip

For any valid VocabularyState, `sanitiseVocabulary(JSON.parse(JSON.stringify(serialiseVocabulary(state))))` equals the state. For any two equal states, `serialiseVocabulary` gives identical JSON.

**Validates: Requirements 8.1, 8.4, 16.8**

### Property 19: Malformed stored vocabulary sanitises safely

For any value, `sanitiseVocabulary` never throws. It returns a state in which:

- every word, pair and shorthand entry is well formed;
- counts are positive safe integers;
- the limits hold.

For a record that mixes valid and invalid tuples, every valid tuple survives (subject to duplicate and limit rules).

**Validates: Requirements 8.3**

### Property 20: Operator shorthand entries are validated, listed and removable

For any key and expansion strings, `addShorthand(key, expansion)` returns `{ ok: true }` exactly when `checkShorthandEntry(key, expansion)` is null. Otherwise it returns `{ ok: false, error }`, where `error` is that function's result, and the store is unchanged. After a successful add, `listShorthand()` contains `[key.toLowerCase(), expansion]`. After `removeShorthand(key)`, it does not.

**Validates: Requirements 8.5, 8.6, 4.8**

### Property 21: Suggestion menu items come first, in rank order

For any Suggestion_List of zero to three items and the App registry (`coreMenuItems` plus `vocabularyMenuItems`), `buildMenuItems([...registry, ...suggestionMenuItems(list)])` lists:

1. the suggestion items in list order;
2. then Space, Delete, Speak, Clear message, Clear learned words and Close.

The opening scan index 0 is therefore the first suggestion when the list is not empty, and Space when it is empty. `n` taps on `n` items return to index 0.

**Validates: Requirements 7.1, 13.1, 13.2, 13.3, 13.8**

### Property 22: Suggestion announcements happen only on change

For any previous key and any list, `suggestionAnnouncement(previousKey, list)` returns:

- `text: null` when the list is empty or its key equals `previousKey`;
- otherwise `"Suggestions: "` followed by the spoken labels joined by ", ".

The returned key is always `suggestionKey(list)`. Folding the function over any sequence of lists announces exactly the transitions to a different, non-empty list.

**Validates: Requirements 14.1, 14.3, 14.4**

### Property 23: The strip shows the longest rank-order prefix that fits

For any row width ≥ 0, gap ≥ 0 and list of pill widths (0 to 3, each > 0), `visiblePillCount` returns the largest `k` such that the sum of the first `k` widths plus `(k − 1)·gap` is at most the row width.

**Validates: Requirements 12.4**

### Property 24: Accepting a Finished_Word_Suggestion replaces only the Finished_Word (follow-up)

For any Message `m` in Sentence_Case that satisfies the Composer invariants and ends with a Finished_Word `f` and one space, and any non-empty Suggestion text `s` of Word_Characters and single spaces, let `head = m.slice(0, m.length − f.length − 1)` and `r = acceptText(m, s, "finished-word")`. Then:

- `r` starts with `head`;
- `r` equals `sentenceCase(head + s + " ")`, so it ends with exactly one space;
- `r` satisfies the Composer invariants;
- `composerReduce` with `{ type: "accept-suggestion", text: s, replaces: "finished-word" }` gives message `r`, no events, and the log and tape unchanged.

For a Message with no Finished_Word, `acceptText(m, s, "finished-word")` equals `acceptText(m, s)`.

**Validates: Requirements 19.6, 19.7, 16.10**

### Property 25: Next_Word_Mode order: expansions, unknown-word completions, then next words (follow-up)

For any Next_Word_Mode Message whose Previous_Word does not end a sentence, any Word_Index or none, Learned_Vocabulary, Word_Pairs and Expanders, `computeSuggestions` equals a reference that:

1. takes `f`, the Finished_Word, or none when the Previous_Word has a non-Word_Character;
2. if `f` exists, lists the expansions for token `f` in Expander order, then, when `f.toLowerCase()` is not a Known_Word, the completions that `computeSuggestions` gives for the Message `m.trimEnd()` (Completion_Mode on the same token), all marked `replaces: "finished-word"`;
3. appends the next words of Property 9's sort;
4. de-duplicates case-insensitively keeping the first and takes three.

In particular, when `f.toLowerCase()` is a Shorthand_Dictionary key, the first Suggestion is its expansion with `replaces: "finished-word"`; and when `f` is a Known_Word with no expansion, the list holds only `next-word` Suggestions.

**Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5, 19.8, 16.11**

## Error Handling

| Situation | Behaviour | Requirement |
|---|---|---|
| Word-list chunk fails to import (offline before the first full load, chunk missing, or the network aborts the request) | Status `failed`. Shorthand and learned suggestions keep working. The persistent log note says "Word suggestions are not available on this device". There is no retry loop. A reload tries again | 10.5 |
| Index builder throws (a corrupt chunk) | Caught in the service. Same as above | 10.5 |
| Stored vocabulary missing, malformed or the wrong version | `sanitiseVocabulary` drops bad entries field by field. `migrate` runs on a version mismatch. It never throws | 8.2, 8.3 |
| `localStorage` unavailable or full (private mode, quota) | The store runs in memory (`storage: undefined`, as the settings store does). Zustand's persist ignores write failures, so learning still works for the session | 8.1 |
| `addShorthand` gets a bad entry | Returns `{ ok: false, error }` naming the rule broken. The state is unchanged | 8.6 |
| Accepting a suggestion that is no longer current | The message is unchanged. The announcement says "That suggestion no longer fits. Menu closed." The menu closes | 5.7 |
| Accept with empty or whitespace text | `acceptText` returns the message unchanged | 5.6 |
| Blocklist word keyed by the operator | Keyed, displayed, spoken and logged as normal. It is learned and, once spoken, offered like any other learned word (follow-up, item 5). It is never offered from the bundled Word_List | 9.5, 9.6, 9.8 |
| Finished_Word suggestion accepted after the message changed | The stale check compares kind, text and `replaces`; a mismatch leaves the message unchanged with the stale announcement. In the reducer, a "finished-word" accept on a message with no Finished_Word falls back to the Current_Token rule | 5.7, 19.6 |
| Index still loading | Learned and shorthand suggestions only. The service reports `loading`, with no notice, because loading is quick and invisible | 2.6 |
| Very long operator expansion that does not fit in the strip | That pill and the ones after it are hidden in the strip. The menu still lists them in full | 12.4 |

## Testing Strategy

Property-based testing applies to the pure layers: tokens, index, ranking, expanders, engine, learning, the vocabulary reducers, `acceptText`, menu ordering, announcement and fit. Rendering, CSS and loading are covered by component tests, Playwright and build checks.

**Library and settings.**

- fast-check, which is already a dev dependency, with at least `numRuns: 100` per property. The existing suites use 300, which is preferred here.
- One `fc.assert` per design property.
- A comment above each test in the form `// Feature: suggestions-and-shorthand, Property N: <title>`.
- A shrunk counter-example from a failing run is kept as a named example test next to the property (Requirement 17.8) and logged in `docs/build-log.md`.

### Property tests (files next to the code)

| File | Properties |
|---|---|
| `src/compose/composer-accept.property.test.ts` | 1, 2, 3, 24 (follow-up) |
| `src/compose/suggest/suggest.property.test.ts` | 4, 5, 6, 7, 9, 10, 12, 25 (follow-up) |
| `src/compose/suggest/rank.property.test.ts` | 8 |
| `src/compose/suggest/expander.property.test.ts` | 11 |
| `src/compose/suggest/word-index.property.test.ts` | 13 |
| `src/state/vocabulary.property.test.ts` | 14, 16, 17 (store half), 18, 19, 20 |
| `src/ui/compose/suggestions-controller.property.test.ts` | 15 |
| `src/ui/compose/menu-registry.property.test.ts` (new `describe` block) | 21 |
| `src/ui/compose/suggestion-announce.property.test.ts` | 22 |
| `src/ui/compose/suggestion-fit.property.test.ts` | 23 |

Shared generators go in `src/compose/suggest/test-helpers.ts`:

- `wordArb` (Word_Characters, length 1 to 8);
- `tokenArb` (mixed case, sometimes with a non-word character);
- `messageArb` (Sentence_Case, built through `sentenceCase`);
- `wordListArb`;
- `learnedArb`, which includes words absent from the list and Blocklist words;
- `pairsArb`;
- `expanderArb`;
- `spokenTextArb`, which mixes words, ".?!,", digits and quotes.

### Example and component tests

- `word-index.test.ts`: empty token gives `[]`; a token with no match; a token that is a whole word ("water" does not return "water" itself as a completion through the engine, though `lookup` includes it); mixed case "WaT" (Requirement 17.1).
- `expander.test.ts` and `src/data/shorthand.test.ts`:
  - each of the ten built-in entries;
  - operator override of "ok";
  - rejection of `""`, `"a b"` as a key, `"x1"`, an expansion with a double space, and an expansion with punctuation;
  - each built-in key and expansion checked with `checkShorthandEntry` and against the Blocklist (Requirements 4.1, 4.8, 9.7 and 17.2).
- `composer.test.ts` additions:
  - "Wtr" accept "water" gives "Water ";
  - "I need u" accept "you" gives "I need you ";
  - "It is ok" accept "okay" gives "It is okay " (Requirement 17.3);
  - the Blocklist words keyed as characters appear in the message and the log (Requirement 9.6).
- `src/data/word-list.test.ts`, which imports `word-list.ts` directly (tests may). It checks:
  - 8,000 to 12,000 words;
  - every word matches `^[a-z']+$`;
  - all words unique;
  - none in the Blocklist (Requirement 9.4).
- `src/data/notice.test.ts`: NOTICE.md contains the word-list URL, "CC BY 3.0", the Blocklist URL and "CC BY 4.0" (Requirements 9.2 and 9.3).
- `vocabulary-store.test.ts`:
  - persists under `sounder:v1:vocabulary` with `version: 1`;
  - reloads from memory storage;
  - `migrate` runs on a version-0 value;
  - in-memory fallback when storage is null (Requirements 8.1 and 8.2).
- `suggestion-service.test.ts`, with a fake scheduler and a controllable loader:
  - expansions are available before load (Requirement 10.6);
  - learned words only while loading (Requirement 2.6);
  - a rejecting loader gives `failed` and keeps shorthand (Requirement 10.5);
  - the loader is called once across many `load()` calls (Requirement 11.1);
  - each frame processes at most `WORD_INDEX_STEP` words (Requirement 11.2);
  - memo hits do not call the engine (Requirement 11.5, using a spy).
- `compose-controller.test.ts` additions, using a rig with a suggestion service:
  - the sound cue is recorded before `compute` on a letter commit (Requirement 11.4);
  - announcement order "Letter R. Suggestions: …" (Requirement 14.5);
  - one suggestion announcement per committed letter (Requirement 14.2);
  - frozen menu items when the vocabulary changes while the menu is open (Requirement 13.5);
  - a stale accept (Requirement 5.7);
  - accept closes the menu and plays "item chosen" (Requirement 5.5);
  - the "Learned words cleared" notice until the next press (Requirement 7.5);
  - `learn` called only on `spoken`.
- `ActionMenu.test.tsx` additions (Requirement 17.4):
  - suggestion items first;
  - first suggestion highlighted on open;
  - Space highlighted when there are no suggestions;
  - "Clear learned words" confirmation lists `["Cancel", "Clear learned words"]` with Cancel highlighted;
  - the `aria-label` for a shorthand item is "wtr, shorthand for Water".
- `SuggestionStrip.test.tsx` additions: the arrow form and the "shorthand" text; `SuggestionView` objects accepted; existing string tests unchanged (Requirement 12.2).
- `layering.test.ts` additions. These are new assertions; the existing ones are not touched:
  - `src/compose/suggest` imports only `./` siblings;
  - only `src/data/load-word-list.ts` references `./word-list`, and only through `import(`;
  - no `import("http` anywhere in `src`;
  - `ActionMenu.tsx` contains no `suggestion` identifier (Requirements 10.7, 13.6 and 15.2).

### Performance tests

- `src/compose/suggest/suggest.perf.test.ts` (Vitest, Node). It loads the real `WORD_LIST_TEXT`, 5,000 learned words, 20,000 pairs and the built-in shorthand. It then runs `computeSuggestions` for 2,000 messages from the property generators plus every prefix of the 200 most common words, timing with `performance.now()` (allowed in tests). It asserts a median under 2 ms and a 99th percentile under 8 ms (Requirement 11.3). Timing tests can be noisy, so the test warms up for 200 calls first and runs with `retry: 2`.
- `tests/e2e/suggestions-perf.spec.ts` (Chromium only, real clock). It uses CDP `Emulation.setCPUThrottlingRate({ rate: 4 })` and a `PerformanceObserver` for `longtask` entries started after the wake press. It waits until `[data-word-list="ready"]` appears and asserts that no long task during the build exceeded 50 ms (Requirement 11.2).

### End-to-end tests (`tests/e2e/`, Space key and fake clock only)

**`compose-suggestions.spec.ts`** contains these tests:

- **WTR to "Water "** (Requirement 17.5). Run `installFakeSpeech`, `openApp`, `wake`, then `keyLetters(page, "WTR")` and `expect(message).toHaveText("Wtr")`. Then `longHold`, check that the highlighted label is "wtr → Water", `hold`, and check that `message-text` reads "Water ". The test then checks that the menu is closed. The assertion on the message text must allow for the trailing space: use `toHaveText("Water ", { useInnerText: false })` or compare `textContent`.
- **Accept another**: key "WA", long hold, tap, hold. The message ends with the second suggestion followed by one space.
- **Clear learned words**:
  1. Speak "Need nurse" through the menu.
  2. Key "NU". "nurse" is now offered first.
  3. Open the menu, scan to "Clear learned words" and hold. Cancel is highlighted.
  4. Long hold: nothing is cleared.
  5. Repeat the scan, tap and hold to confirm. The status reads "Learned words cleared".
  6. Key "NU" again. The first suggestion is no longer the learned order.
- **Word list failure**: `page.route("**/word-list*", (r) => r.abort())`. Then key "TY", and expect the strip to show "ty → Thank you" and the log note to show "Word suggestions are not available on this device" (Requirement 10.5).
- **Keying while loading**: delay the chunk route by a promise the test controls. Key "E" and expect "E" in the message while `[data-word-list="loading"]` is present (Requirement 10.4).
- **Layout at 360 × 640 with three suggestions**: key "TH". Then check that the strip's bounding box equals its box with an empty message (Requirement 12.5) and that visible pills have `scrollWidth <= clientWidth` with a computed font size ≥ 22 px (Requirements 12.1 and 12.3). Then long hold and check that:
  - nine items are present;
  - the last item's bottom ≤ the controls' top;
  - the menu's `scrollHeight <= clientHeight`;
  - the key height ≥ 640/3 − 1 (Requirement 13.7).
- **Follow-up: WTR, word pause, then "Water "** (Requirements 17.10 and 19). Key "WTR" with the default letter-pause wait, then let the controlled clock run with the switch up until at least the full configured word pause (9 units × 240 ms = 2,160 ms, plus a margin) has passed since the last release. The Farnsworth floor in the morse-engine follow-up guarantees that the effective word pause is never shorter than that, so no `SAFE_PAUSE` is needed. Check that `textContent` reads "Wtr ", the first pill is the shorthand form, then long hold, check the highlighted label "wtr → Water", hold, and check that `textContent` is exactly "Water " and the menu is closed.

**Follow-up example tests.**

- `composer.test.ts`: "Wtr " accept ("water", "finished-word") gives "Water "; "I need wtr " gives "I need water "; a "finished-word" accept on "Wtr" (no trailing space) behaves like a token accept.
- `src/compose/suggest/suggest.test.ts` (new example file): "Wtr " with the built-in shorthand offers the expansion first, marked `replaces: "finished-word"`; "Need " (a Known_Word) offers next words only; "Nu " with "nurse" learned offers "nurse" first; a learned Blocklist word is offered for its prefix, and a Blocklist word only in the Word_List is not.
- `suggestion-view.test.ts` (new): a finished-word expansion on "Wtr " is labelled "wtr → Water" and spoken "wtr, shorthand for Water".
- `compose-controller.test.ts`: accepting a finished-word suggestion through the menu gives "Water "; a stale finished-word accept (the message changed) leaves the message alone.
- `src/data/word-list.test.ts`: the Allowlist is exactly the thirteen words; none is in `BLOCKLIST`; each of the six new words that the source list contains appears in the Word_List.
- `src/data/notice.test.ts`: NOTICE.md names each Allowlist word and the reason ("carer" or "clinician").

**`compose-a11y.spec.ts`** gets an added test: axe with suggestions shown ("TH" keyed) and with the menu open over suggestion items (Requirement 17.6). The existing "menu closed" test already keys "HI", so it now also covers a strip with pills.

A helper is added to `tests/e2e/helpers/switch.ts`: `scanTo(page, label)` taps until the highlighted label equals `label`, failing after 12 taps. It uses only Space.

### Existing tests that must change because the requirements change the menu

Requirement 7.1 adds "Clear learned words" to the App's menu, and Requirement 13.1 puts suggestions first whenever the Message has a token. Some current end-to-end tests encode the old menu contract through the real App. They need updating to the new contract, with the same switch-only flows and assertions at least as strict. No assertion is dropped.

| Test | Today | Change |
|---|---|---|
| `compose-menu.spec.ts` "opens, scans, wraps and closes" | Expects five labels, wrapping through Close | Expects six labels, "Clear learned words" before "Close", and the wrap walks all six |
| `compose-menu.spec.ts` "the Close item closes it" | Four taps | Five taps, or `scanTo(page, "Close")` |
| `compose-menu.spec.ts` "Clear message asks first" | Keys "A", then three taps to Clear message | The "A" token now has suggestions. Use `scanTo(page, "Clear message")`. Assertions unchanged |
| `compose-menu.spec.ts` "the Space item adds a space" | Keys "A", then holds the first item, assumed to be Space | Assert the first item is a suggestion (new behaviour), then `scanTo(page, "Space")` and hold. The message still reads "A b" |

The unit tests that use `coreMenuItems` and a rig without a suggestion service are unchanged, because `coreMenuItems` and the controller's behaviour without `suggestions` are unchanged:

- `menu-registry.test.ts`
- `ActionMenu.test.tsx`
- `compose-controller.test.ts`
- `ComposeScreen.test.tsx`

`menu-registry.test.ts` builds a `ComposeControllerActions` fake from an object literal. That literal gains the two new methods as `vi.fn()`. This is a type update only.

This is recorded here as a deliberate, requirement-driven change, so the update is not mistaken for weakening a test (Requirement 17.7).

### Build checks

- `vite.config.ts` gains `build: { manifest: true }`.
- `tools/check-bundle-budget.mjs` runs after `vite build` (`"build": "tsc --noEmit && vite build && node tools/check-bundle-budget.mjs"`). It:
  - reads `dist/.vite/manifest.json`;
  - gzips the entry chunk and its static imports and asserts the total is under 200 kB (Requirement 10.2);
  - asserts the word-list chunk is not among the static imports (Requirement 10.2);
  - asserts its file name appears in `dist/sw.js`'s precache manifest (Requirement 10.3).

  README.md's command table is updated to match (Requirement 18.3).
- The work finishes with `npm run check` and `npm run test:e2e` passing (Requirement 17.9).

### Points for the requirements owner

- **Menu density at 360 × 640.** Nine items fit only with the dense layout in Component 14 (18 px bold labels, title visually hidden). If the Playwright fit test shows that this is still too tight, meeting Requirement 13.7 needs fewer items. The proposed requirements change is a "Clear…" sub-list.
- **Blocklist allowlist.** The thirteen allowlisted care and body words are a product choice. The original seven were approved in the hands-on review, which added six more. They make these words suggestible from the Word_List.
- **Learned Blocklist words.** Resolved in the follow-up (item 5): a word the operator has spoken is suggested even if it is on the Blocklist. The Blocklist filters only the bundled Word_List.
