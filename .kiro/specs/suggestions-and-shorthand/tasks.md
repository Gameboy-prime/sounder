# Implementation Plan: Suggestions and Shorthand

## Overview

This plan implements word completions, next-word suggestions and telegraph shorthand for the Compose screen, in TypeScript, following `design.md`. The order is:

1. Pure logic in `src/compose/suggest/` (tokens, ranking, prefix index, expanders, the Suggest_Engine, learning), each with its property tests.
2. The vocabulary store in `src/state/`.
3. Data and loading: licences, the word-list generator, generated data, built-in shorthand, the lazy chunk, precache and the bundle budget check.
4. Composer integration (`accept-suggestion`).
5. UI: the Suggestion_Service, announcements, strip fit, the Compose_Controller, the Menu_Item_Registry, components and App wiring.
6. End-to-end tests, performance tests, the README and the final run.

Rules that apply to every task:

- **No task is optional.** Every task and sub-task, including every property test, example test and end-to-end test, must be implemented.
- **Tick tasks as you finish them.** Mark each sub-task and each top-level task `[x]` in this file when it is done (Requirement 18.1).
- **Build log.** When a top-level task is finished, append one row to `docs/build-log.md` in the existing table format `| date | task | built | notes |`, using `fs_append`. Give the date, what changed, and anything surprising, including any property counter-example found (Requirement 18.2). The row is written in the last sub-task of that top-level task. Rows are append-only, so tasks that finish in the same wave do not conflict.
- **Never weaken a property or test to make it pass.** If a property test fails, keep the shrunk counter-example as a named example test next to the property, fix the code, and record the counter-example in the build log (Requirements 17.7 and 17.8). Do not delete or loosen an existing assertion. Where an existing test encodes the old menu contract, update it to the new contract with assertions at least as strict (task 18.2).
- **File tools only.** Create and edit every file with Kiro's file tools (`fs_write`, `fs_append`, `str_replace`). Never use shell redirection, heredocs, `echo >`, `tee` or `sed -i`. The one exception is the generator in task 9.3, which writes its two output files with Node's `fs` as the design specifies; run `npm run check` after it.
- **Do not commit.** Do not run `git add`, `git commit` or any command that changes git state. Leave all changes in the working tree.
- Ignore the `sounder-kickoff/` folder.
- Add no runtime dependency. Named exports only. No clock, timer or randomness in `src/compose/suggest/` or `src/state/vocabulary.ts`.
- The one-switch rule is unchanged: every new flow uses only tap, hold and long hold, and every end-to-end test drives the app with Space keydown and keyup only, on the Fake_Clock.

## Tasks

- [x] 1. Tokens and shared generators
  - [x] 1.1 Implement `src/compose/suggest/tokens.ts`
    - `WORD_CHARACTER`, `WORD_TOKEN`, `currentToken`, `previousWord`, `suggestMode`, `normaliseWord`, `endsSentence` (final ".", "?" or "!", optionally followed by closing quotes or brackets), `ShorthandFormatError` and `checkShorthandEntry` as in design Component 1
    - Imports nothing outside `src/compose/suggest/`
    - Add `src/compose/suggest/tokens.test.ts` with examples: empty message, trailing space, "I need u", `normaliseWord("Water,")`, `endsSentence('done."')`, `endsSentence("hi,")`, and each `checkShorthandEntry` error code
    - _Requirements: 1.1, 1.5, 1.6, 3.1, 4.8, 6.3, 6.6_

  - [x] 1.2 Add shared generators in `src/compose/suggest/test-helpers.ts`
    - `wordArb`, `tokenArb`, `messageArb` (built through `sentenceCase` so it satisfies the Composer invariants), `wordListArb`, `learnedArb` (includes words absent from the list and Blocklist words), `pairsArb`, `expanderArb`, `spokenTextArb` (words, ".?!,", digits, quotes)
    - Append the build-log row for task 1
    - _Requirements: 16.9_

- [x] 2. Ranking
  - [x] 2.1 Implement `src/compose/suggest/rank.ts`
    - `ABSENT_RANK = 20_000`, `COUNT_CAP = 100_000`, `Candidate`, `compareCandidates` using exact integer cross-multiplication of `(rank + 1)·(1 + c)²`, then rank, then plain code-unit order (no `localeCompare`)
    - _Requirements: 2.3, 2.4_

  - [x] 2.2 Write property test for the candidate order
    - **Property 8: The candidate order is total, and use only ever helps**
    - **Validates: Requirements 2.3, 2.4**
    - File `src/compose/suggest/rank.property.test.ts`, fast-check, `numRuns: 300`, comment `// Feature: suggestions-and-shorthand, Property 8: ...`
    - Append the build-log row for task 2

- [x] 3. Prefix index
  - [x] 3.1 Implement `src/compose/suggest/word-index.ts`
    - `WordIndex`, `WordIndexBuilder`, `createWordIndexBuilder(text, blocklist)` with `step(maxWords)` and `result()`, and `buildWordIndex`
    - One pass in frequency order: `words`, `rank` map, `byFirst` and `byFirstTwo` buckets already in rank order. Lookup picks the bucket, scans in order and stops at `limit`. `""` gives `[]`
    - Drop words failing `WORD_TOKEN` after lower-casing, repeats (keep first) and Blocklist words
    - _Requirements: 2.1, 9.5, 11.1, 11.2_

  - [x] 3.2 Write property test for the Word_Index
    - **Property 13: The Word_Index agrees with a linear filter**
    - **Validates: Requirements 2.1, 11.1, 16.5**
    - File `src/compose/suggest/word-index.property.test.ts`. Include arbitrary step sizes for the builder

  - [x] 3.3 Write example tests for the Word_Index
    - File `src/compose/suggest/word-index.test.ts`: empty token, a token with no match, a token that is a whole word (`lookup` includes it), mixed case "WaT", `result()` before finishing throws
    - Append the build-log row for task 3
    - _Requirements: 17.1_

- [x] 4. Expanders
  - [x] 4.1 Implement `src/compose/suggest/expander.ts`
    - `ExpanderContext`, `ExpansionCandidate`, `Expander`, `mergeShorthand(builtIn, operator)` (operator wins, keys lower-cased) and `createShorthandExpander(dictionary)` with id `"shorthand"`
    - _Requirements: 4.2, 4.3, 4.5, 4.6_

  - [x] 4.2 Write property test for shorthand merging
    - **Property 11: Operator shorthand overrides built-in shorthand**
    - **Validates: Requirements 4.3**
    - File `src/compose/suggest/expander.property.test.ts`

  - [x] 4.3 Write example tests for the shorthand expander
    - File `src/compose/suggest/expander.test.ts`: lookup is case-insensitive ("TY"), operator override of "ok", unknown token gives nothing, and rejection of malformed entries through `checkShorthandEntry` (`""`, `"a b"` as key, `"x1"`, an expansion with a double space, an expansion with punctuation)
    - Append the build-log row for task 4
    - _Requirements: 4.3, 4.8, 17.2_

- [x] 5. Suggest_Engine
  - [x] 5.1 Implement `src/compose/suggest/suggest.ts`
    - `SuggestionKind`, `Suggestion`, `MAX_SUGGESTIONS = 3`, `SuggestInput`, `computeSuggestions`, `isAllowed`, following the algorithm in design Component 5: empty mode gives `[]`; completion mode puts expansions first in Expander order, then completions ranked by `compareCandidates` from learned words and `index.lookup` with the stated limit; next-word mode uses only Word_Pairs, sorted by count, rank and code units, and returns `[]` after a sentence end
    - Filter with `isAllowed`, de-duplicate case-insensitively keeping the first, take three
    - Add `src/compose/suggest/index.ts` re-exporting the public names
    - _Requirements: 1.1–1.8, 2.1–2.7, 3.1–3.4, 4.2, 4.4, 4.5, 4.6, 9.5, 15.1, 15.2_

  - [x] 5.2 Write property test for completions
    - **Property 4: Completions extend the token and are lower case**
    - **Validates: Requirements 1.5, 2.1, 2.2, 2.7, 16.2**
    - File `src/compose/suggest/suggest.property.test.ts`

  - [x] 5.3 Write property test for mode gating
    - **Property 5: Mode gating**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.6**
    - File `src/compose/suggest/suggest.property.test.ts`

  - [x] 5.4 Write property test for list shape and the Blocklist
    - **Property 6: List shape and the Blocklist**
    - **Validates: Requirements 1.7, 1.8, 9.5, 16.6**
    - File `src/compose/suggest/suggest.property.test.ts`. Generators put Blocklist words into learned words, pairs and shorthand expansions

  - [x] 5.5 Write model-based property test for completion ranking
    - **Property 7: Completion ranking matches a brute-force model**
    - **Validates: Requirements 2.1, 2.3, 2.5, 2.6**
    - File `src/compose/suggest/suggest.property.test.ts`. Reference ranker uses exact rational comparison (BigInt is fine in the test); index present or `null`

  - [x] 5.6 Write property test for next-word suggestions
    - **Property 9: Next-word suggestions come from the operator's pairs, in order**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
    - File `src/compose/suggest/suggest.property.test.ts`

  - [x] 5.7 Write property test for expansion order
    - **Property 10: Expansions come first, in Expander order**
    - **Validates: Requirements 4.2, 4.4, 4.5, 4.6**
    - File `src/compose/suggest/suggest.property.test.ts`. Uses fake Expanders with arbitrary outputs and the real shorthand expander

  - [x] 5.8 Write property test for determinism
    - **Property 12: Suggestions are deterministic and independent of insertion order**
    - **Validates: Requirements 2.4, 15.1, 16.3**
    - File `src/compose/suggest/suggest.property.test.ts`
    - Append the build-log row for task 5

- [x] 6. Learning and the suggest layering rule
  - [x] 6.1 Implement `src/compose/suggest/learn.ts`
    - `Learning` and `extractLearning(spokenText)`: split on whitespace, `normaliseWord` each token, skip tokens without a letter and break the pair chain, push pairs within one sentence, close the sentence after `endsSentence(raw)`; a comma does not close it
    - _Requirements: 6.1, 6.2, 6.3, 6.6_

  - [x] 6.2 Write example tests for learning
    - File `src/compose/suggest/learn.test.ts`: "I need water." gives words {i, need, water} and pairs (i,need), (need,water); "Yes. No" gives no pair across the full stop; "hi, there" keeps the pair; "call 911 now" breaks the chain at "911"
    - _Requirements: 6.1, 6.2, 6.3, 6.6_

  - [x] 6.3 Extend the layering test for `src/compose/suggest`
    - Add a new assertion to `src/compose/layering.test.ts` that every non-test file in `src/compose/suggest/` imports only `./` siblings and has no React import or DOM global. Do not change existing assertions
    - Append the build-log row for task 6
    - _Requirements: 15.1, 15.2_

- [x] 7. Checkpoint: pure suggestion logic
  - Run `npm run check`. Ensure all tests pass, ask the user if questions arise.

- [x] 8. Vocabulary store
  - [x] 8.1 Implement pure reducers in `src/state/vocabulary.ts`
    - Constants `VOCABULARY_KEY`, `VOCABULARY_VERSION = 1`, `MAX_LEARNED_WORDS`, `MAX_WORD_PAIRS`; `CountEntry`, `VocabularyState`, `EMPTY_VOCABULARY`; `learnFromText`, `clearLearned`, `addShorthandEntry`, `removeShorthandEntry`, `enforceLimits`, `serialiseVocabulary` (canonical sorted tuple arrays) and `sanitiseVocabulary` (never throws), as in design Component 8 and Data Models
    - `enforceLimits` and `learnFromText` take an optional limits parameter (default 5,000 and 20,000) so the property test can lower the caps
    - Eviction order: count ascending, tick ascending, key ascending. Ticks come from the store's counter, never a clock
    - Imports only `../compose/suggest/learn` and `../compose/suggest/tokens`
    - _Requirements: 6.1, 6.2, 6.5, 6.6, 7.3, 8.3, 8.4, 8.6_

  - [x] 8.2 Write property test for learning counts
    - **Property 14: Learning counts exactly what was spoken**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.6**
    - File `src/state/vocabulary.property.test.ts`

  - [x] 8.3 Write property test for the limits
    - **Property 16: The vocabulary stays within its limits and evicts the least used first**
    - **Validates: Requirements 6.5, 16.7**
    - File `src/state/vocabulary.property.test.ts`, with lowered caps so eviction happens often

  - [x] 8.4 Write property test for clearing
    - **Property 17: Clearing forgets everything learned and keeps shorthand**
    - **Validates: Requirements 7.3, 7.6, 16.4**
    - File `src/state/vocabulary.property.test.ts`. Covers both halves: the store half (words and pairs empty, shorthand unchanged) and the engine half (for every Message, `computeSuggestions` on the cleared state equals the result with empty learned words and pairs and the same Operator_Shorthand). The engine half lives here because `src/state` may import `src/compose/suggest`, while `src/compose/suggest` must not import `src/state`

  - [x] 8.5 Write property test for the serialisation round trip
    - **Property 18: Vocabulary serialisation round trip**
    - **Validates: Requirements 8.1, 8.4, 16.8**
    - File `src/state/vocabulary.property.test.ts`

  - [x] 8.6 Write property test for sanitising
    - **Property 19: Malformed stored vocabulary sanitises safely**
    - **Validates: Requirements 8.3**
    - File `src/state/vocabulary.property.test.ts`. Include `fc.anything()`, wrong tuple lengths, keys such as "constructor" and "__proto__", and mixed valid and invalid tuples

  - [x] 8.7 Implement `src/state/vocabulary-store.ts`
    - `VocabularyView`, `VocabularyStore`, `createVocabularyStore(storage?)` following `settings-store.ts`: Zustand `persist` with `name: VOCABULARY_KEY`, `version: 1`, `createJSONStorage`, `partialize`, `migrate` and `merge` through `sanitiseVocabulary`; in-memory fallback when storage is null or throws
    - `revision` counter outside the persisted data; `getView()` caches Maps per revision; only `learnFromSpoken` and `clearLearned` change words and pairs
    - Export from `src/state/index.ts` if that barrel exists. No import from `src/ui` or React, no network
    - _Requirements: 6.4, 8.1, 8.2, 8.5, 8.6, 8.7, 8.8_

  - [x] 8.8 Write property test for operator shorthand entries
    - **Property 20: Operator shorthand entries are validated, listed and removable**
    - **Validates: Requirements 8.5, 8.6, 4.8**
    - File `src/state/vocabulary.property.test.ts`, run against `createVocabularyStore` with in-memory storage

  - [x] 8.9 Write example tests for the vocabulary store
    - File `src/state/vocabulary-store.test.ts`: persists under `sounder:v1:vocabulary` with `version: 1`; a second store reloads the data from the same memory storage; `migrate` runs on a version-0 value; null storage works in memory; `revision` increments on every change; `learnFromSpoken` with text that has no letter leaves `revision` unchanged
    - Append the build-log row for task 8
    - _Requirements: 6.4, 8.1, 8.2, 8.3_

- [x] 9. Data, licences, lazy loading and the bundle budget
  - [x] 9.1 Verify licences and commit the source files
    - _Done with a deviation: files may only be created with the file tools, so the 212 kB upstream CSV is not committed. The licences were read at the pinned commits; `tools/word-list/README.md` records each URL, commit, SHA-256 and licence, and the generator fetches the pinned files at development time and checks their hashes._
    - Read the licence statements directly, at the pinned commits, before committing any data: `orgtre/google-books-ngram-frequency` README (CC BY 3.0 Unported) at `e20471c15a758be3362b16d07870b34df4f7ccc3`, and `LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words` README and LICENSE (CC BY 4.0) at `5faf2ba42d7b1c0977169ec3611df25a3c08eb13`. If either licence differs from the design, stop and raise it
    - Fetch `ngrams/1grams_english-fiction.csv` and `en` from the raw URLs at those commits and save them with the file tools as `tools/word-list/sources/1grams_english-fiction.csv` and `tools/word-list/sources/ldnoobw-en.txt`, with a `tools/word-list/sources/README.md` giving each URL, commit, licence name and licence URL
    - Create `tools/word-list/allowlist.txt` with: butt, escort, nipple, nipples, penis, suck, sucks
    - _Requirements: 9.1, 9.3_

  - [x] 9.2 Record the data licences in `NOTICE.md`
    - Replace the "Data files" placeholder with the word-list entry (source URL, file, commit, upstream corpus, CC BY 3.0 Unported and its URL, processing steps), the Blocklist entry (source URL, file, commit, © 2012–2020 Shutterstock, CC BY 4.0 and its URL, processing, the allowlist, and that it only hides suggestions), and a line that the allowlist and built-in shorthand are written for this repository under MIT
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 9.3 Write the generator `tools/word-list/build-word-list.mjs`
    - _Done with a deviation: the generator never writes files. It prints the exact file contents (`--print`) and, by default, checks the committed files byte for byte. The data files were written with `fs_write` and `fs_append`._
    - No network. Reads the two source files and the allowlist; drops the CSV header and takes the `ngram` column; lower-cases; keeps `^[a-z']+$`; de-duplicates keeping the first; builds the Blocklist from LDNOOBW lines without a space, lower-cased, minus the allowlist; removes Blocklist words; writes `src/data/word-list.ts` (`WORD_LIST_TEXT`, newline-joined) and `src/data/blocklist.ts` (`BLOCKLIST`) with Node's `fs`, each with the generated-file header comment from design Data Models
    - Add an npm script `"data:word-list": "node tools/word-list/build-word-list.mjs"`
    - _Requirements: 9.4, 9.5_

  - [x] 9.4 Run the generator and test the generated data
    - Run `npm run data:word-list`, then `npm run check`
    - Add `src/data/word-list.test.ts` (imports `word-list.ts` directly): 8,000 to 12,000 words, every word matches `^[a-z']+$`, all unique, none in `BLOCKLIST`, no allowlisted word in `BLOCKLIST`
    - Record the actual word count and Blocklist size in the build-log row of task 9
    - _Requirements: 9.4, 9.5_

  - [x] 9.5 Add built-in shorthand in `src/data/shorthand.ts`
    - `BUILT_IN_SHORTHAND` with the ten required entries: pls→please, ty→thank you, u→you, ur→your, wtr→water, msg→message, tmrw→tomorrow, abt→about, ok→okay, rn→right now
    - Add `src/data/shorthand.test.ts`: each of the ten entries present with its expansion, each entry passes `checkShorthandEntry`, no key or expansion word is in `BLOCKLIST`, and each entry expands through `createShorthandExpander(mergeShorthand(BUILT_IN_SHORTHAND, []))`
    - _Requirements: 4.1, 4.8, 9.7, 10.6, 17.2_

  - [x] 9.6 Add the lazy loader and the data barrel
    - `src/data/load-word-list.ts`: `loadWordListText()` returns `import("./word-list").then((m) => m.WORD_LIST_TEXT)`
    - `src/data/index.ts` re-exports `BUILT_IN_SHORTHAND`, `BLOCKLIST` and `loadWordListText`, and never re-exports `word-list.ts`
    - _Requirements: 10.1, 10.2, 10.6, 10.7_

  - [x] 9.7 Test NOTICE.md content
    - Add `src/data/notice.test.ts`: NOTICE.md contains the word-list URL, "CC BY 3.0", the Blocklist URL and "CC BY 4.0"
    - _Requirements: 9.2, 9.3_

  - [x] 9.8 Add the bundle budget and precache check
    - `vite.config.ts`: add `build: { manifest: true }`. Leave the Workbox `globPatterns` as they are, since `**/*.js` already precaches the chunk
    - Write `tools/check-bundle-budget.mjs`: read `dist/.vite/manifest.json`; gzip the entry chunk plus its static imports and fail if the total is 200 kB or more; fail if the word-list chunk is among them; fail if the word-list chunk file name is absent from `dist/sw.js`. Print the measured sizes
    - Change `package.json` `"build"` to `tsc --noEmit && vite build && node tools/check-bundle-budget.mjs`, then run `npm run build`
    - _Requirements: 10.2, 10.3_

  - [x] 9.9 Extend the layering test for data loading
    - Add new assertions to `src/compose/layering.test.ts`: only `src/data/load-word-list.ts` references `./word-list` among non-test files in `src/`, and only through `import(`; no `import("http` or `fetch(` to another origin anywhere in `src`; `src/data` imports nothing from other `src/` folders
    - Append the build-log row for task 9
    - _Requirements: 10.7, 15.6_

- [x] 10. Checkpoint: store and data
  - Run `npm run check` and `npm run build`. Ensure all tests pass, ask the user if questions arise.

- [x] 11. Composer accept
  - [x] 11.1 Add the `accept-suggestion` input
    - `src/compose/types.ts`: `AcceptSuggestion` and `ComposerInput = KeyerOutput | MenuCommand | AcceptSuggestion`
    - `src/compose/composer.ts`: export `acceptText(message, text)` as in design Component 7 and handle `accept-suggestion` in `composerReduce` with `withMessage`, no events, log and tape unchanged. Existing inputs untouched; a word pause or `cmd:space` still never expands shorthand
    - Re-export from `src/compose/index.ts`
    - _Requirements: 4.7, 5.1, 5.2, 5.3, 5.4, 5.6, 15.3_

  - [x] 11.2 Write property test for accept
    - **Property 1: Accepting a suggestion replaces only the Current_Token**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.6, 16.1, 2.7**
    - File `src/compose/composer-accept.property.test.ts`

  - [x] 11.3 Write property test for accept inside input streams
    - **Property 2: Accept keeps every Composer invariant inside arbitrary input streams**
    - **Validates: Requirements 5.6, 15.3**
    - File `src/compose/composer-accept.property.test.ts`, reusing the existing generators in `src/compose/test-helpers.ts` plus `accept-suggestion` inputs with arbitrary text, including empty and whitespace-only

  - [x] 11.4 Write property test for no automatic expansion
    - **Property 3: Ending a shorthand token never expands it**
    - **Validates: Requirements 4.7**
    - File `src/compose/composer-accept.property.test.ts`

  - [x] 11.5 Add Composer example tests
    - In `src/compose/composer.test.ts`: "Wtr" accept "water" gives "Water "; "I need u" accept "you" gives "I need you "; "It is ok" accept "okay" gives "It is okay "; a Blocklist word keyed as characters appears in the message and, after Speak, in the log
    - Append the build-log row for task 11
    - _Requirements: 9.6, 17.3_

- [x] 12. Suggestion_Service
  - [x] 12.1 Implement `src/ui/compose/suggestion-service.ts`
    - `WordListStatus`, `SuggestionService`, `SuggestionServiceDeps`, `createSuggestionService(deps)` as in design Component 10
    - Expanders rebuilt only when the vocabulary revision changes; memo on `(message, revision, indexRevision)`; `load()` idempotent, awaits `loadWordList()`, then runs the builder one `WORD_INDEX_STEP = 2000` step per frame through the injected `Scheduler`; status `failed` on rejection or builder error; subscribers notified on status and vocabulary changes
    - No clock, no timers
    - _Requirements: 2.6, 10.1, 10.5, 10.6, 11.1, 11.2, 11.5_

  - [x] 12.2 Write example tests for the Suggestion_Service
    - File `src/ui/compose/suggestion-service.test.ts`, with a fake scheduler and a controllable loader: expansions before load; learned words only while loading; a rejecting loader gives `failed` and keeps shorthand; a throwing builder (corrupt text) gives `failed`; the loader is called once across many `load()` calls; each frame processes at most `WORD_INDEX_STEP` words; memo hits do not call the engine (spy); `learn` and `clearLearned` change the result
    - _Requirements: 2.6, 10.5, 10.6, 11.1, 11.2, 11.5_

  - [x] 12.3 Write the Node performance test
    - File `src/compose/suggest/suggest.perf.test.ts`: real `WORD_LIST_TEXT`, 5,000 learned words, 20,000 pairs and the built-in shorthand; 200 warm-up calls; 2,000 generated messages plus every prefix of the 200 most common words; assert median under 2 ms and 99th percentile under 8 ms; `retry: 2`. `performance.now()` is allowed in tests
    - Append the build-log row for task 12, with the measured median and 99th percentile
    - _Requirements: 11.3_

- [x] 13. Announcement and strip-fit helpers
  - [x] 13.1 Implement `src/ui/compose/suggestion-announce.ts`
    - `suggestionKey(list)` and `suggestionAnnouncement(previousKey, list)` as in design Component 15. Define the `SuggestionView` type here or in a small `suggestion-view.ts` so the controller, registry and strip share it
    - _Requirements: 14.1, 14.3, 14.4_

  - [x] 13.2 Write property test for announcements
    - **Property 22: Suggestion announcements happen only on change**
    - **Validates: Requirements 14.1, 14.3, 14.4**
    - File `src/ui/compose/suggestion-announce.property.test.ts`

  - [x] 13.3 Implement `src/ui/compose/suggestion-fit.ts`
    - Pure `visiblePillCount(rowWidth, pillWidths, gap)` returning the largest k whose first k widths plus `(k − 1)·gap` fit
    - _Requirements: 12.4_

  - [x] 13.4 Write property test for strip fit
    - **Property 23: The strip shows the longest rank-order prefix that fits**
    - **Validates: Requirements 12.4**
    - File `src/ui/compose/suggestion-fit.property.test.ts`
    - Append the build-log row for task 13

- [x] 14. Compose_Controller and Menu_Item_Registry
  - [x] 14.1 Wire suggestions into the controller and the registry
    - `src/ui/compose/menu-registry.ts`: optional `spokenLabel` on `MenuItem` and `MenuItemView`; `vocabularyMenuItems` ("Clear learned words", order 45, confirmation with Cancel first); `suggestionMenuItems(list)` with orders 1 to 3. `coreMenuItems` unchanged
    - `src/ui/compose/compose-controller.ts`: optional `suggestions` dependency; snapshot fields `suggestions`, `wordListStatus` (`"off"` when absent) and `notice`; `SuggestionView` labels from `acceptText`; `rebuild()` computes through the service; sound cue plays before `emit()` and before `compute` on a letter commit; `spoken` events call `learn`; announcements appended to the letter announcement with ". " via `suggestionAnnouncement`; `acceptSuggestion` with the stale check and "That suggestion no longer fits. Menu closed."; `clearLearnedWords` with the "Learned words cleared" notice until the next down; `openMenu()` freezes `items` from `[...registry, ...suggestionMenuItems(snapshot.suggestions)]` at index 0; menu announcements use `spokenLabel ?? label`; `start()` calls `load()` and subscribes
    - Behaviour without `suggestions` stays exactly as today
    - Update the `ComposeControllerActions` fake in `src/ui/compose/menu-registry.test.ts` with the two new methods as `vi.fn()` (type update only). Extend the rig in `src/ui/compose/test-helpers.ts` with an optional suggestion service built from fakes
    - _Requirements: 5.5, 5.7, 6.1, 7.1, 7.2, 7.4, 7.5, 10.1, 10.4, 11.4, 11.5, 13.1, 13.2, 13.3, 13.4, 13.5, 13.8, 14.1, 14.2, 14.5_

  - [x] 14.2 Write property test for menu ordering
    - **Property 21: Suggestion menu items come first, in rank order**
    - **Validates: Requirements 7.1, 13.1, 13.2, 13.3, 13.8**
    - New `describe` block in `src/ui/compose/menu-registry.property.test.ts`. Existing properties unchanged

  - [x] 14.3 Write property test for what changes the vocabulary
    - **Property 15: Only speaking and clearing change what is learned**
    - **Validates: Requirements 6.4**
    - File `src/ui/compose/suggestions-controller.property.test.ts`, driving the controller rig with arbitrary press and menu sequences on virtual time

  - [x] 14.4 Add controller example tests
    - In `src/ui/compose/compose-controller.test.ts`, with the suggestion rig: sound cue recorded before `compute` on a letter commit; announcement "Letter R. Suggestions: …" in one update; one suggestion announcement per committed letter; menu items stay frozen when the vocabulary changes while open; a stale accept leaves the message unchanged and announces the stale text; accept closes the menu and plays "item chosen"; "Clear learned words" confirm, Cancel and long hold paths; the notice stays until the next press; `learn` called only on `spoken`; keying works while the loader is pending
    - Existing tests without the suggestion service keep their expectations
    - Append the build-log row for task 14
    - _Requirements: 5.5, 5.7, 6.1, 7.2, 7.4, 7.5, 10.4, 11.4, 13.5, 14.2, 14.5_

- [x] 15. Compose components
  - [x] 15.1 Update `ActionMenu.tsx` and the dense layout
    - Render `spokenLabel` as the option's `aria-label` for any item that has one; no branching on item ids or kinds
    - In `src/ui/compose/compose.css`, add `action-menu--dense` for `items.length > 6` inside the existing `max-height: 720px` query, per the table in design Component 14 (title `sr-only`, 8 px padding, 1.125rem bold items, no min-height, 2 px gap). Highlight unchanged
    - _Requirements: 13.4, 13.6, 13.7_

  - [x] 15.2 Update `SuggestionStrip.tsx` and pill styles
    - Accept `readonly (string | SuggestionView)[]`; render expansions as "wtr → Water" with the arrow `aria-hidden` and an `sr-only` ", shorthand"; measure with `useLayoutEffect` and `useElementWidth`, call `visiblePillCount` and set `hidden` on pills that do not fit
    - In `compose.css`: pill `font-size: 1.375rem`, `flex: 0 0 auto`, no `max-width`, `overflow: hidden` or ellipsis on pills; row keeps `min-height: 40px`, gets a fixed one-row `height`, `flex-wrap: wrap; overflow: hidden`; colours from theme tokens only, no `--signal`
    - No button, tabindex or handler
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_

  - [x] 15.3 Wire the Compose screen, status and log note
    - `ComposeScreen.tsx`: pass `snapshot.suggestions` to the strip; add `data-word-list={snapshot.wordListStatus}` on the compose root; pass `wordListUnavailable` to `ConversationLog`
    - `StatusLine.tsx`: show "Learned words cleared" when `notice === "learned-cleared"`
    - `ConversationLog.tsx`: optional `wordListUnavailable` prop showing the persistent `log__note` "Word suggestions are not available on this device"
    - _Requirements: 7.5, 10.5, 12.1_

  - [x] 15.4 Add Action_Menu component tests
    - In `src/ui/compose/ActionMenu.test.tsx`: suggestion items first; first suggestion highlighted on open; Space highlighted with no suggestions; "Clear learned words" confirmation lists `["Cancel", "Clear learned words"]` with Cancel highlighted; `aria-label` "wtr, shorthand for Water" on a shorthand item; dense class applied with more than six items
    - _Requirements: 13.2, 13.3, 13.4, 13.6, 17.4_

  - [x] 15.5 Add Suggestion_Strip component tests
    - In `src/ui/compose/SuggestionStrip.test.tsx`: arrow form and "shorthand" text; `SuggestionView` objects accepted; pills beyond the fit are `hidden` (mock widths); no focusable element. Existing string tests unchanged
    - _Requirements: 12.2, 12.4, 12.6_

  - [x] 15.6 Add status, log and screen tests
    - `StatusLine.test.tsx`: the notice text; `ConversationLog.test.tsx`: the word-list note; `ComposeScreen.test.tsx`: `data-word-list` attribute and suggestions passed to the strip. Existing tests unchanged
    - _Requirements: 7.5, 10.5_

  - [x] 15.7 Extend the layering test for the menu component
    - Add a new assertion to `src/compose/layering.test.ts` that `src/ui/compose/ActionMenu.tsx` contains no `suggestion` identifier (case-insensitive)
    - Append the build-log row for task 15
    - _Requirements: 13.6_

- [x] 16. App wiring
  - [x] 16.1 Create and pass the services
    - `src/app/services.ts`: create the vocabulary store with `localStorage` (null when unavailable) and the Suggestion_Service with `BUILT_IN_SHORTHAND`, `BLOCKLIST`, `loadWordListText` and the existing frame `Scheduler`
    - `src/app/App.tsx`: `menuRegistry: [...coreMenuItems, ...vocabularyMenuItems]` and `suggestions: services.suggestions`
    - _Requirements: 7.1, 8.1, 10.1, 10.6_

  - [x] 16.2 Update the App test
    - In `src/app/App.test.tsx`, add checks that the Compose screen renders with `data-word-list` set and that the menu includes "Clear learned words" before "Close". Existing assertions unchanged
    - Append the build-log row for task 16
    - _Requirements: 7.1_

- [x] 17. Checkpoint: integration
  - Run `npm run check` and `npm run build`. Ensure all tests pass, ask the user if questions arise. `npm run test:e2e` is expected to fail in `compose-menu.spec.ts` until task 18.2 updates it to the new menu contract; any other end-to-end failure is a finding.

- [x] 18. End-to-end tests
  - [x] 18.1 Add the `scanTo` helper
    - In `tests/e2e/helpers/switch.ts`: `scanTo(page, label)` taps until the highlighted label equals `label`, failing after 12 taps. Space only
    - _Requirements: 17.5_

  - [x] 18.2 Update existing menu end-to-end tests to the new contract
    - In `tests/e2e/compose-menu.spec.ts`, per the table in design Testing Strategy: "opens, scans, wraps and closes" expects six labels with "Clear learned words" before "Close" and wraps through all six; "the Close item closes it" uses five taps or `scanTo`; "Clear message asks first" uses `scanTo(page, "Clear message")`; "the Space item adds a space" first asserts the first item is a suggestion, then `scanTo(page, "Space")`, and still checks "A b"
    - Drop no assertion. Record the change in the build log as requirement-driven
    - _Requirements: 7.1, 13.1, 17.7_

  - [x] 18.3 Write the WTR end-to-end test
    - New `tests/e2e/compose-suggestions.spec.ts`, Space keydown and keyup only, Fake_Clock: `installFakeSpeech`, `openApp`, `wake`, `keyLetters(page, "WTR")`, expect message "Wtr"; long hold; expect the highlighted label "wtr → Water"; hold; expect the message text to be exactly "Water " (compare `textContent` so the trailing space counts) and the menu closed
    - _Requirements: 4.2, 5.1, 5.3, 5.5, 13.2, 17.5_

  - [x] 18.4 Write the other suggestion flows
    - In `tests/e2e/compose-suggestions.spec.ts`: accept another ("WA", long hold, tap, hold, message ends with the second suggestion and one space); clear learned words (speak "Need nurse", "NU" offers "nurse" first, Cancel path and long-hold path keep it, confirm path shows "Learned words cleared" and "nurse" is no longer first from learning); word-list failure (`page.route("**/word-list*", (r) => r.abort())`, "TY" shows "ty → Thank you" and the log note); keying while loading (delayed chunk, "E" appears while `[data-word-list="loading"]`)
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 10.4, 10.5, 13.8_

  - [x] 18.5 Write the 360 × 640 layout test
    - In `tests/e2e/compose-suggestions.spec.ts`: key "TH"; strip bounding box equals its box with an empty message; visible pills have `scrollWidth <= clientWidth` and computed font size ≥ 22 px; long hold; nine items present; last item bottom ≤ controls top; menu `scrollHeight <= clientHeight`; key height ≥ 640/3 − 1
    - If the fit fails, do not loosen the assertion. Record it and raise the "Clear…" sub-list fallback from design Component 14 with the user
    - Append the build-log row for task 18 (this sub-task runs last in task 18's waves)
    - _Requirements: 12.1, 12.3, 12.5, 13.7_

  - [x] 18.6 Add accessibility checks with suggestions
    - In `tests/e2e/compose-a11y.spec.ts`: axe with suggestions shown ("TH" keyed) and with the Action_Menu open over suggestion items; no violations
    - _Requirements: 17.6_

  - [x] 18.7 Write the long-task end-to-end test
    - New `tests/e2e/suggestions-perf.spec.ts`, Chromium only, real clock: CDP `Emulation.setCPUThrottlingRate({ rate: 4 })`, a `PerformanceObserver` for `longtask` started after the wake press, wait for `[data-word-list="ready"]`, assert no long task over 50 ms during the build
    - _Requirements: 11.2_

- [x] 19. Update the README
  - Update `README.md`: the suggestions, shorthand and learned-words features with their switch path; the `build` command now runs the bundle budget check; the new `data:word-list` command; the new folders `src/compose/suggest/` and `tools/word-list/`; a pointer to NOTICE.md for the data licences
  - Append the build-log row for task 19
  - _Requirements: 18.3_

- [x] 20. Checkpoint: full suite
  - Run `npm run check` and `npm run test:e2e`. Ensure all tests pass, ask the user if questions arise.

- [x] 21. Final run and summary
  - Run `npm run check`, `npm run build` and `npm run test:e2e` until all are green, fixing code rather than tests
  - Write a short summary in the final message and as the build-log row for task 21: unit and property test counts, end-to-end counts (passed and skipped), initial JavaScript gzipped size, word-list chunk size, Word_List and Blocklist sizes, the Node perf median and 99th percentile, any counter-examples found, and open uncertainties (menu density at 360 × 640, the allowlist as a product decision, learned Blocklist words not being suggested)
  - Nothing is committed
  - _Requirements: 17.9, 18.1, 18.2_

## Follow-up

Changes from the operator's hands-on review (Part A, items 2, 4 and 5). Design: "Follow-up after the hands-on review" and the "Follow-up" notes in Components 5, 7, 9 and 11, Properties 5, 6, 7, 9, 10, 24 and 25. The rules at the top of this file apply. In addition:

- **One build-log line per task.** Each sub-task below, and the checkpoint, appends its own row to `docs/build-log.md` with `fs_append` when it is done, in the existing `| date | task | built | notes |` format.
- **Changing Property 6 and the Blocklist filters in the reference models of Properties 5, 7, 9 and 10 is requirement-driven** (item 5, and item 2 for Next_Word_Mode). Say so in a comment above each changed test and in its build-log row. The changed tests must be at least as strict as before: they state what must be offered as well as what must not.
- **Time in end-to-end tests.** The morse-engine follow-up makes the letter pause and word pause never shorter than configured (Farnsworth floor) and removes `SAFE_PAUSE` from `tests/e2e/helpers/switch.ts`. New end-to-end code must not use `SAFE_PAUSE`. Wait out pauses with the controlled clock (`wait(page, ms)`) for at least the full configured length.
- Item 5 runs before the Next_Word_Mode change of item 2 in the waves below, because both edit `src/compose/suggest/suggest.ts` and Property 25's reference assumes no Blocklist filter on pairs.

- [x] 22. Follow-up item 2: suggestions for the word just finished
  - [x] 22.1 Add `finishedWord` to `src/compose/suggest/tokens.ts`
    - `finishedWord(message): string | null`: `previousRaw(message)` when it matches `WORD_TOKEN`, otherwise `null`. Re-export it from `src/compose/suggest/index.ts`
    - Add examples to `src/compose/suggest/tokens.test.ts`: "Wtr " gives "Wtr"; "I need wtr " gives "wtr"; "wtr, " gives null; "Done. " gives null; "Wtr" (no trailing space) gives null; "" gives null
    - Append the build-log row for 22.1
    - _Requirements: 19.5_

  - [x] 22.2 Accept a Finished_Word_Suggestion in the Composer
    - `src/compose/types.ts`: `AcceptSuggestion` gains `readonly replaces?: "finished-word"`
    - `src/compose/composer.ts`: `acceptText(message, text, replaces?)` as in design Component 7 (follow-up): with "finished-word" and a Finished_Word, cut the word and its trailing space before appending `text + " "`; otherwise the existing Current_Token rule. `composerReduce` passes `input.replaces` through. Calls without `replaces` behave exactly as before
    - Add examples to `src/compose/composer.test.ts` in the "accepting a suggestion" block: "Wtr " with ("water", "finished-word") gives "Water "; "I need wtr " gives "I need water "; "Wtr" with "finished-word" behaves like a token accept ("Water ")
    - Append the build-log row for 22.2
    - _Requirements: 19.6, 19.7, 19.9_

  - [x] 22.3 Write property test for Finished_Word accept
    - **Property 24: Accepting a Finished_Word_Suggestion replaces only the Finished_Word**
    - **Validates: Requirements 19.6, 19.7, 16.10**
    - New `describe` block in `src/compose/composer-accept.property.test.ts`, fast-check, `numRuns: 300`, comment `// Feature: suggestions-and-shorthand, Property 24: ...`. Generate messages ending in a Word_Character token plus one space from `messageArb`, and include messages with no Finished_Word for the fallback clause. Existing Properties 1 to 3 unchanged
    - Append the build-log row for 22.3

  - [x] 22.4 Compute Finished_Word_Suggestions in `src/compose/suggest/suggest.ts`
    - `Suggestion` gains `readonly replaces?: "finished-word"`
    - Rewrite `nextWords` as design Component 5 (follow-up): return `[]` after a sentence end; with a Finished_Word `f`, expansions from every Expander with `token: f` (marked `replaces: "finished-word"`, `trigger: f`), then, when `f.toLowerCase()` is not a Known_Word (`index?.rankOf` defined or learned count ≥ 1), the existing `completions(input, f, expansions.length)` marked `replaces: "finished-word"`; then the sorted next words from the pairs; `finalise` over the concatenation
    - Update the module doc comment to describe Next_Word_Mode
    - New `src/compose/suggest/suggest.test.ts` with examples: "Wtr " with the built-in shorthand gives the "water" expansion first, `replaces: "finished-word"`; "Need " with pairs (need, water) gives only next words; "Nu " with "nurse" learned gives "nurse" first, then next words after "nu"; "Wtr, " gives only next words
    - Append the build-log row for 22.4
    - _Requirements: 1.4, 3.3, 19.1, 19.2, 19.3, 19.4, 19.5, 19.8_

  - [x] 22.5 Write property test for the Next_Word_Mode order, and amend Properties 5 and 9
    - **Property 25: Next_Word_Mode order: expansions, unknown-word completions, then next words**
    - **Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5, 19.8, 16.11**
    - New `it` in `src/compose/suggest/suggest.property.test.ts` with a reference as in the design, using the existing `indexArb`, `learnedArb`, `pairsArb` and `expandersArb`. Bias generated Finished_Words towards shorthand keys and prefixes of learned and list words
    - Amend the existing Property 5 test to the design's new statement (Next_Word_Mode kinds may be `expansion` or `completion` with `replaces: "finished-word"`; only Next_Word_Mode Suggestions carry `replaces`), and the Property 9 test so it checks the `next-word` Suggestions after the Finished_Word_Suggestions. Requirement-driven; comment and log it
    - Append the build-log row for 22.5

  - [x] 22.6 Carry `replaces` through the Compose UI
    - `src/ui/compose/suggestion-view.ts`: `SuggestionView.replaces?`; `suggestionViews` uses `acceptText(message, s.text, s.replaces)` and slices `display` from the replaced head (for a finished word: the message minus the Finished_Word and its space), so the label is "wtr → Water"
    - `src/ui/compose/menu-registry.ts`: the `acceptSuggestion` parameter type gains `replaces?`; `suggestionMenuItems` passes `{ kind, text, replaces }`
    - `src/ui/compose/compose-controller.ts`: the stale check in `acceptSuggestion` also compares `replaces`; the applied input carries `replaces`
    - New `src/ui/compose/suggestion-view.test.ts`: on "Wtr " the finished-word expansion has display "Water", label "wtr → Water" and spoken label "wtr, shorthand for Water"; on "I need wtr " the display is "water"; a Completion_Mode view is unchanged
    - Add to `src/ui/compose/compose-controller.test.ts` (suggestion rig): key "WTR", let the word pause add the space, long hold, hold: the message is "Water "; a stale finished-word accept (message changed while the menu was open) leaves the message unchanged and announces the stale text. Existing tests keep their expectations
    - Append the build-log row for 22.6
    - _Requirements: 5.7, 19.6, 19.10_

  - [x] 22.7 Write the end-to-end test: WTR, full word pause, accept "Water"
    - New test in `tests/e2e/compose-suggestions.spec.ts`, Space keydown and keyup only, controlled clock: `installFakeSpeech`, `openApp`, `wake`, `keyLetters(page, "WTR")` with the default letter-pause wait (not `SAFE_PAUSE`), then `wait` so that at least the full configured word pause (9 units × 240 ms = 2,160 ms, plus a margin) has passed since the last release. Use the word-pause constant in `tests/e2e/helpers/switch.ts` if the morse-engine follow-up has added one; otherwise add `PRESS.wordPause` there with a comment giving the default it covers
    - Assert `textContent` of `message-text` is exactly "Wtr "; the first visible pill shows the shorthand form; long hold; the highlighted label is "wtr → Water"; hold; `textContent` is exactly "Water "; the menu is closed
    - Append the build-log row for 22.7
    - _Requirements: 17.10, 19.1, 19.6, 19.10_

- [x] 23. Follow-up item 4: care vocabulary
  - [x] 23.1 Extend the allowlist
    - `tools/word-list/allowlist.txt`: add anus, rectum, vagina, vulva, genitals and sex to the existing seven; keep the comment and add the reason (care and body words an operator may need with a carer or clinician)
    - `tools/word-list/build-word-list.mjs`: update the allowlist named in the `BLOCKLIST_HEADER` comment to all thirteen words
    - `tools/word-list/README.md`: list the thirteen words and the reason
    - Append the build-log row for 23.1
    - _Requirements: 9.9, 9.11_

  - [x] 23.2 Regenerate the data
    - Use `node tools/word-list/build-word-list.mjs --print blocklist` and `--print word-list --from N --to M` to get the exact expected contents; write `src/data/blocklist.ts` with `fs_write` and insert the newly allowed words into `src/data/word-list.ts` with `str_replace` at their positions (the generator never writes files)
    - Run `npm run data:word-list` until both files match, and `--stats` for the counts. Record the new Word_List and Blocklist sizes, and which of the six words the source list contains, in the build-log row for 23.2
    - _Requirements: 9.4, 9.9, 9.10_

  - [x] 23.3 Update the allowlist test
    - In `src/data/word-list.test.ts`, replace `expect(allowlist.length).toBe(7)` with an exact comparison to the thirteen words (stricter, not weaker); keep "no allowlisted word is blocked"; add a check that each of the six new words that the source contains (listed explicitly from 23.2) is in the Word_List
    - Append the build-log row for 23.3
    - _Requirements: 9.9, 9.10_

  - [x] 23.4 Record the reason and counts in NOTICE.md
    - In the Blocklist entry: the thirteen Allowlist words, the reason (care and body words an operator may need with a carer or clinician; seven approved by the maintainer, six added after the hands-on review), the new entry count, and that the Blocklist filters only the bundled Word_List, never the operator's spoken words. Update the Word_List count
    - Extend `src/data/notice.test.ts`: NOTICE.md names each Allowlist word and contains "carer" or "clinician"
    - Append the build-log row for 23.4
    - _Requirements: 9.2, 9.3, 9.11_

- [x] 24. Follow-up item 5: the operator's own words
  - [x] 24.1 Apply the Blocklist only to the bundled Word_List
    - `src/compose/suggest/suggest.ts`: `finalise` no longer calls `isAllowed`; expansions, learned completions and next words are not filtered; the `listMatches` loop keeps its `isAllowed` guard. Keep `isAllowed` and `SuggestInput.blocklist`. Update the doc comments here and in `src/ui/compose/suggestion-service.ts`
    - Append the build-log row for 24.1
    - _Requirements: 9.5, 9.8_

  - [x] 24.2 Amend the property tests for the Blocklist
    - **Property 6: List shape, and the Blocklist filters only the bundled list**
    - **Validates: Requirements 1.7, 1.8, 9.5, 9.8, 16.6**
    - In `src/compose/suggest/suggest.property.test.ts`, rewrite the Property 6 test to the design's amended statement, including the clause that the result equals the one with an empty `blocklist` field over the same index. Remove the `allowed` filter from learned words, pairs and expansions in the reference models of Properties 7, 9 and 10 (list words are already absent from the index). User-requested change of behaviour, not a weakening; comment and log it. Keep any shrunk counter-example as a named example
    - Append the build-log row for 24.2

  - [x] 24.3 Add example tests for learned Blocklist words
    - In `src/ui/compose/suggestion-service.test.ts`, with the real `BLOCKLIST`: pick a Blocklist entry that matches `^[a-z']+$`, `learn` a spoken text containing it, and check that its prefix offers it; check that the same word is not offered from a word-list text that contains it but has not been spoken
    - Append the build-log row for 24.3
    - _Requirements: 9.5, 9.8_

- [x] 25. Checkpoint: follow-up
  - Run `npm run check`, then the affected end-to-end specs: `npx playwright test tests/e2e/compose-suggestions.spec.ts tests/e2e/compose-keying.spec.ts tests/e2e/compose-speak.spec.ts tests/e2e/compose-menu.spec.ts tests/e2e/compose-a11y.spec.ts`
  - Fix code, not tests. Where an existing test encodes next-word-only suggestions after a space or Blocklist filtering of learned words, update it to the new contract with assertions at least as strict and record it as requirement-driven
  - Ensure all tests pass, ask the user if questions arise. Append the build-log row for 25. Nothing is committed

## Notes

- Every task is required. No sub-task is marked optional, at the user's request.
- Each property test sub-task names its property from design.md and the requirements it validates. Property test files sit next to the code and are named `*.property.test.ts`.
- Property 17 is placed entirely in `src/state/vocabulary.property.test.ts`, rather than split with `suggest.property.test.ts` as the design table suggests, so that `src/compose/suggest` never imports `src/state`.
- Checkpoints 7, 10 and 17 run `npm run check`. Checkpoint 20 and task 21 run `npm run check` and `npm run test:e2e`.
- Follow-up tasks 22 to 25 are unticked and run after task 21. Checkpoint 25 runs `npm run check` and the affected end-to-end specs.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "3.1", "4.1", "6.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.2", "5.1", "6.2"] },
    { "id": 3, "tasks": ["3.3", "4.3", "5.2", "6.3"] },
    { "id": 4, "tasks": ["5.3"] },
    { "id": 5, "tasks": ["5.4"] },
    { "id": 6, "tasks": ["5.5"] },
    { "id": 7, "tasks": ["5.6"] },
    { "id": 8, "tasks": ["5.7"] },
    { "id": 9, "tasks": ["5.8"] },
    { "id": 10, "tasks": ["7"] },
    { "id": 11, "tasks": ["8.1", "9.1", "9.3"] },
    { "id": 12, "tasks": ["8.2", "8.7", "9.2", "9.4"] },
    { "id": 13, "tasks": ["8.3", "8.9", "9.5", "9.6"] },
    { "id": 14, "tasks": ["8.4", "9.7", "9.8"] },
    { "id": 15, "tasks": ["8.5", "9.9"] },
    { "id": 16, "tasks": ["8.6"] },
    { "id": 17, "tasks": ["8.8"] },
    { "id": 18, "tasks": ["10"] },
    { "id": 19, "tasks": ["11.1", "12.1", "13.1", "13.3"] },
    { "id": 20, "tasks": ["11.2", "12.2", "13.2", "13.4"] },
    { "id": 21, "tasks": ["11.3", "12.3"] },
    { "id": 22, "tasks": ["11.4"] },
    { "id": 23, "tasks": ["11.5"] },
    { "id": 24, "tasks": ["14.1"] },
    { "id": 25, "tasks": ["14.2", "14.3", "15.1"] },
    { "id": 26, "tasks": ["14.4", "15.2"] },
    { "id": 27, "tasks": ["15.3", "15.4"] },
    { "id": 28, "tasks": ["15.5", "15.6", "15.7"] },
    { "id": 29, "tasks": ["16.1"] },
    { "id": 30, "tasks": ["16.2"] },
    { "id": 31, "tasks": ["17"] },
    { "id": 32, "tasks": ["18.1", "18.7"] },
    { "id": 33, "tasks": ["18.2", "18.3", "18.6"] },
    { "id": 34, "tasks": ["18.4"] },
    { "id": 35, "tasks": ["18.5"] },
    { "id": 36, "tasks": ["19"] },
    { "id": 37, "tasks": ["20"] },
    { "id": 38, "tasks": ["21"] },
    { "id": 39, "tasks": ["22.1", "23.1", "24.1"] },
    { "id": 40, "tasks": ["22.2", "23.2", "24.2", "24.3"] },
    { "id": 41, "tasks": ["22.3", "22.4", "23.3", "23.4"] },
    { "id": 42, "tasks": ["22.5", "22.6"] },
    { "id": 43, "tasks": ["22.7"] },
    { "id": 44, "tasks": ["25"] }
  ]
}
```
