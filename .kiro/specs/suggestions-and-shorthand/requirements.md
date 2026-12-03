# Requirements Document

## Introduction

Fewer presses per message is Sounder's main metric (`product.md`, principle 4). This feature adds word completion, next-word suggestions and telegraph-style shorthand to the Compose screen, so that an operator can finish a word with one long hold and one hold instead of keying every letter.

The feature has four parts:

- **Suggestion logic** in `src/compose/suggest/`: a prefix index over a bundled English word-frequency list, the operator's learned vocabulary and word pairs, a shorthand expander behind an Expander interface, and a pure function that ranks suggestions for the current message. No React, no clock, no randomness.
- **Data** in `src/data/`: the word list (loaded lazily, precached for offline use), a blocklist of offensive words, and the built-in shorthand dictionary.
- **Persistence** in `src/state/`: a vocabulary store under `sounder:v1:` holding learned words, word pairs and operator shorthand entries, with a version and a migration path.
- **UI wiring** in `src/ui/compose/`: the existing `SuggestionStrip.tsx` shows the suggestions, and the existing Menu_Item_Registry lists them first in the Action_Menu.

### Scope

In scope:

- Completions, next-word suggestions and shorthand expansions in the Compose screen.
- Learning from spoken messages, and a switch-selectable way to clear what has been learned.
- Store and API support for operator shorthand entries (add, remove, list), with tests.

Deferred to a later spec (Settings):

- A screen for the operator or helper to add, edit and remove shorthand entries. Composing a new shorthand entry needs a text-entry flow driven by the switch, which belongs with the Settings screens. This spec provides only the store API and the rule that operator entries take part in suggestions.
- Moving "Clear learned words" from the Action_Menu into Settings, if the Settings spec chooses to.
- Sentence-level expansion. This spec defines the Expander interface so that it can be added without changing the suggestion logic.

### Resolved points

- **Capitals.** The Composer applies Sentence_Case to every message (compose-screen Requirement 1). Accepting a suggestion does not bypass it. "wtr" accepted at the start of a message becomes "Water ". "u" accepted mid-sentence becomes "you ", and "ok" becomes "okay ". Sentence_Case also lower-cases every non-initial letter except the pronoun I: since the compose-screen pronoun-I follow-up (compose-screen Requirements 1.9 to 1.11), "i", "i'm", "i'll", "i've" and "i'd" are always written with a capital I, so a suggestion such as "i" accepted mid-sentence is inserted as "I ".
- **Completions versus expansions.** A Completion is a word from the Word_List or the Learned_Vocabulary that starts with the Current_Token and is longer than it. A Shorthand_Expansion is the replacement text for a Current_Token that is a known shorthand. An expansion need not start with the token ("u" to "you"), so the rule "every completion starts with the token and is longer than it" applies to Completions only.
- **No automatic expansion.** Shorthand is expanded only when the operator accepts the suggestion. A word pause or a Space command after "ty" leaves "ty" in the message.
- **Offensive words.** The Blocklist filters only the bundled Word_List. A word the operator has spoken belongs to the operator, so a Learned_Vocabulary word or a Word_Pairs word is suggested even when it is on the Blocklist. The operator can still key, speak and log any word. (Changed after the hands-on review: the first version filtered every source.)
- **Care vocabulary.** The Blocklist must not hide words an operator may need with a carer or clinician. The Allowlist holds butt, escort, nipple, nipples, penis, suck and sucks (approved) and anus, rectum, vagina, vulva, genitals and sex (added after the hands-on review).
- **Shorthand after a word pause.** A word pause adds a space after the token, which moves the Suggest_Engine to Next_Word_Mode. So that a shorthand keyed before the pause can still be expanded, Next_Word_Mode first offers suggestions for the Finished_Word (its Shorthand_Expansion, then its Completions when it is not a Known_Word), and fills the remaining slots with Next_Word_Suggestions. Shorthand is still never expanded automatically.
- **Word list licence.** The licence of the word-list source must be checked, not assumed. One common candidate, `first20hours/google-10000-english`, states in its LICENSE.md that its data derives from the Google Web Trillion Word Corpus distributed by the Linguistic Data Consortium. That is not plainly compatible with MIT, so the design must either verify its terms or pick a source with a clear permissive or public-domain licence.

### Switch path

- **Reach**: suggestions appear in the Suggestion_Strip as the operator keys. No press is needed to see them.
- **Accept**: a long hold opens the Action_Menu with the first suggestion highlighted. A hold chooses it. Accepting the top suggestion takes one long hold and one hold.
- **Accept another**: taps move the highlight to the second or third suggestion; a hold chooses it.
- **Clear learned words**: taps move to "Clear learned words"; a hold opens a Confirmation_Step with Cancel highlighted first; a tap moves to the confirm item and a hold confirms. A long hold leaves the Confirmation_Step without clearing.
- **Leave**: a long hold or the Close item closes the Action_Menu with no change.
- The Suggestion_Strip is information only and is not a scan target.

## Glossary

- **Composer**: the pure reducer in `src/compose/composer.ts` that applies Keyer outputs and menu commands to the Composer_State (defined in the compose-screen spec).
- **Message**: the text being composed and not yet spoken.
- **Sentence_Case**: the Composer rule that the first letter of the Message, the first letter after ". ", "? " or "! ", and the pronoun I (with I'm, I'll, I've and I'd) are upper case and every other letter is lower case. The compose-screen spec defines it in full (Sentence_Case and Pronoun_I).
- **Current_Token**: the characters of the Message after its last space. The Current_Token is empty when the Message is empty or ends with a space.
- **Previous_Word**: when the Message ends with a space, the last run of non-space characters before that space, in lower case.
- **Finished_Word**: in Next_Word_Mode, the Previous_Word as typed, when it consists of Word_Characters only. A Previous_Word that contains any other character (for example "wtr," or "done.") has no Finished_Word.
- **Known_Word**: a lower-case word that is in the Word_Index or has a Learned_Vocabulary count of at least one.
- **Finished_Word_Suggestion**: a Shorthand_Expansion or Completion computed for the Finished_Word in Next_Word_Mode. Accepting it replaces the Finished_Word.
- **Allowlist**: the list of care and body words in `tools/word-list/allowlist.txt` that are removed from the Blocklist source so they stay suggestible.
- **Word_Character**: a letter A to Z (either case) or an apostrophe.
- **Completion_Mode**: the state in which the Current_Token is not empty.
- **Next_Word_Mode**: the state in which the Message is not empty and ends with a space.
- **Suggest_Engine**: the pure module in `src/compose/suggest/` that computes the Suggestion_List from the Message, the Word_Index, the Learned_Vocabulary, the Word_Pairs, the Shorthand_Dictionary and the Expanders.
- **Suggestion**: one entry offered to the operator, with its text and its kind: `completion`, `next-word` or `expansion`.
- **Suggestion_List**: the ordered list of zero to three Suggestions for the current Message.
- **Completion**: a Suggestion of kind `completion`: a word that starts with the Current_Token, compared case-insensitively, and is longer than the Current_Token.
- **Next_Word_Suggestion**: a Suggestion of kind `next-word`: a word that the operator has spoken directly after the Previous_Word.
- **Shorthand_Expansion**: a Suggestion of kind `expansion`: the expansion text of the Current_Token taken from the Shorthand_Dictionary.
- **Word_List**: the bundled list of about 10,000 English words ordered by frequency, in `src/data/`.
- **Blocklist**: the bundled list of offensive words that are excluded from the Word_Index, and so from every Suggestion drawn from the bundled Word_List. It does not filter the Learned_Vocabulary, the Word_Pairs or the Shorthand_Dictionary.
- **Word_Index**: the prefix index built once from the Word_List after the Blocklist is applied.
- **Word_List_Loader**: the module that loads the Word_List as a separate chunk after the app shell has rendered and builds the Word_Index.
- **Learned_Vocabulary**: the map from lower-case word to the number of times the operator has spoken that word.
- **Word_Pairs**: the map from a pair of lower-case words (first, second) to the number of times the operator has spoken the second directly after the first in the same sentence.
- **Shorthand_Dictionary**: the merged map from lower-case shorthand to expansion text, made of the Built_In_Shorthand and the Operator_Shorthand.
- **Built_In_Shorthand**: the shorthand entries bundled in `src/data/`.
- **Operator_Shorthand**: shorthand entries added by the operator or helper and stored in the Vocabulary_Store.
- **Expander**: the interface that, given the Message and the Current_Token, returns zero or more expansion Suggestions. The shorthand expander is the first implementation.
- **Vocabulary_Store**: the persisted Zustand store in `src/state/` holding the Learned_Vocabulary, the Word_Pairs and the Operator_Shorthand under the `sounder:v1:` namespace.
- **Accept**: the Composer input that replaces the Current_Token with a Suggestion's text followed by one space.
- **Suggestion_Strip**: the existing component `src/ui/compose/SuggestionStrip.tsx`.
- **Action_Menu**: the scan list opened by a long hold in Compose (`src/ui/compose/ActionMenu.tsx`).
- **Menu_Item_Registry**: the ordered collection of Action_Menu items in `src/ui/compose/menu-registry.ts`.
- **Confirmation_Step**: a second Action_Menu list with a confirm item and a Cancel item, Cancel highlighted first.
- **Compose_Controller**: the module in `src/ui/compose/compose-controller.ts` that wires the Switch_Hub, Keyer, Scan reducer, Composer, Speaker and Sound_Service.
- **Live_Region**: a polite `aria-live` region.
- **Fake_Clock**: the test clock that supplies timestamps and frames in end-to-end tests.
- **Reference_Device_Budget**: the per-lookup time limit used in the performance tests: 2 ms median and 8 ms at the 99th percentile in the Vitest Node environment, which the design maps to a mid-range Android phone at 4x CPU throttling in Playwright.

## Requirements

### Requirement 1: Current token and mode

**User Story:** As an operator, I want suggestions that fit what I am keying right now, so that the top choice is usually the word I want.

#### Acceptance Criteria

1. THE Suggest_Engine SHALL take the Current_Token as the characters of the Message after the last space in the Message.
2. WHILE the Message is empty, THE Suggest_Engine SHALL return an empty Suggestion_List.
3. WHILE in Completion_Mode, THE Suggest_Engine SHALL return Shorthand_Expansions and Completions only.
4. WHILE in Next_Word_Mode, THE Suggest_Engine SHALL return Finished_Word_Suggestions and Next_Word_Suggestions only, as Requirement 19 orders them.
5. IF the Current_Token contains a character that is not a Word_Character, THEN THE Suggest_Engine SHALL return no Completions for that Current_Token.
6. IF the Previous_Word ends with ".", "?" or "!", THEN THE Suggest_Engine SHALL return no Next_Word_Suggestions.
7. THE Suggest_Engine SHALL return at most three Suggestions.
8. THE Suggest_Engine SHALL return Suggestions whose texts are distinct from one another when compared case-insensitively.

### Requirement 2: Word completion

**User Story:** As an operator, I want the word I am keying completed from common words and my own words, so that I key fewer letters.

#### Acceptance Criteria

1. WHILE in Completion_Mode, THE Suggest_Engine SHALL offer as Completions the words from the Word_Index and the Learned_Vocabulary that start with the Current_Token, compared case-insensitively.
2. THE Suggest_Engine SHALL offer only Completions that are longer than the Current_Token, so that no Completion equals the word already typed.
3. THE Suggest_Engine SHALL rank Completions by a score that combines the Word_List frequency rank of the word and the Learned_Vocabulary count of the word, so that a word the operator has spoken ranks above an unspoken word of equal or nearby Word_List rank.
4. WHEN two Completions have equal scores, THE Suggest_Engine SHALL order them by Word_List rank and then alphabetically, so that the order is fully determined.
5. THE Suggest_Engine SHALL offer a Learned_Vocabulary word that is absent from the Word_List as a Completion.
6. WHILE the Word_Index is not yet loaded, THE Suggest_Engine SHALL offer Completions from the Learned_Vocabulary only.
7. THE Suggest_Engine SHALL return each Completion in lower case, and the Composer SHALL apply Sentence_Case when the Completion is accepted.

### Requirement 3: Next-word suggestions

**User Story:** As an operator, I want the words I usually say next offered after a space, so that common phrases of mine take fewer presses.

#### Acceptance Criteria

1. WHILE in Next_Word_Mode, THE Suggest_Engine SHALL offer as Next_Word_Suggestions the second words of the Word_Pairs whose first word equals the Previous_Word with trailing "," removed.
2. THE Suggest_Engine SHALL rank Next_Word_Suggestions by Word_Pairs count, highest first, then by Word_List rank, then alphabetically.
3. IF the Word_Pairs hold no pair whose first word equals the Previous_Word, THEN THE Suggest_Engine SHALL return no Next_Word_Suggestions, so that the Suggestion_List holds only the Finished_Word_Suggestions of Requirement 19, if any.
4. THE Suggest_Engine SHALL derive Next_Word_Suggestions from the Word_Pairs only and SHALL use no bundled word-pair data.

### Requirement 4: Shorthand

**User Story:** As an operator, I want telegraph-style abbreviations expanded, so that I can key "ty" and say "thank you".

#### Acceptance Criteria

1. THE Built_In_Shorthand SHALL contain at least these entries: pls to please, ty to thank you, u to you, ur to your, wtr to water, msg to message, tmrw to tomorrow, abt to about, ok to okay, rn to right now.
2. WHILE in Completion_Mode, WHEN the lower-case Current_Token is a key of the Shorthand_Dictionary, THE Suggest_Engine SHALL place the Shorthand_Expansion first in the Suggestion_List.
3. WHEN an Operator_Shorthand entry and a Built_In_Shorthand entry have the same key, THE Shorthand_Dictionary SHALL use the Operator_Shorthand expansion.
4. WHEN a Completion has the same text as the Shorthand_Expansion, compared case-insensitively, THE Suggest_Engine SHALL keep only the Shorthand_Expansion.
5. THE Suggest_Engine SHALL obtain Shorthand_Expansions through the Expander interface.
6. THE Suggest_Engine SHALL accept an ordered list of Expanders and SHALL place expansion Suggestions from earlier Expanders before those from later Expanders, so that a sentence-level Expander can be added without changing the Suggest_Engine.
7. WHEN a word pause or a Space command ends a Current_Token that is a shorthand key, THE Composer SHALL leave the shorthand text in the Message unexpanded.
8. THE Built_In_Shorthand SHALL contain only keys of one or more Word_Characters and expansions of Word_Characters separated by single spaces.

### Requirement 5: Accepting a suggestion

**User Story:** As an operator, I want an accepted suggestion to replace what I was keying cleanly, so that I never have to repair the message.

#### Acceptance Criteria

1. WHEN a Suggestion is accepted, THE Composer SHALL replace the Current_Token with the Suggestion text followed by exactly one space, except for a Finished_Word_Suggestion, which Requirement 19 criterion 6 covers.
2. WHEN a Suggestion is accepted, THE Composer SHALL leave every character of the Message before the Current_Token unchanged.
3. WHEN a Suggestion is accepted, THE Composer SHALL apply Sentence_Case to the inserted text, so that a Suggestion accepted at the start of a sentence starts with a capital and a Suggestion accepted mid-sentence is in lower case apart from the pronoun I.
4. WHEN a Next_Word_Suggestion is accepted, THE Composer SHALL append the Suggestion text and one space after the existing trailing space without adding a second space.
5. WHEN a Suggestion is accepted, THE Compose_Controller SHALL close the Action_Menu and play the "item chosen" Cue.
6. WHEN a Suggestion is accepted, THE Composer SHALL keep the Composer invariants of the compose-screen spec: no leading space, no two consecutive spaces and Sentence_Case.
7. IF the accepted Suggestion no longer matches the current Suggestion_List, THEN THE Compose_Controller SHALL leave the Message unchanged.

### Requirement 6: Learning from spoken messages

**User Story:** As an operator, I want Sounder to learn the words I actually say, so that my own words come up first.

#### Acceptance Criteria

1. WHEN the Composer reports a `spoken` event, THE Compose_Controller SHALL add each word of the spoken text to the Learned_Vocabulary, lower-cased and with leading and trailing characters that are not Word_Characters removed, incrementing the count by one per occurrence.
2. WHEN the Composer reports a `spoken` event, THE Compose_Controller SHALL increment the Word_Pairs count for each pair of adjacent words of the spoken text that are in the same sentence.
3. THE Compose_Controller SHALL treat ".", "?" and "!" at the end of a word as a sentence boundary that ends a word pair.
4. THE Vocabulary_Store SHALL change the Learned_Vocabulary and the Word_Pairs only in response to spoken messages and the clear action, so that keyed, deleted and cleared text is never learned.
5. THE Vocabulary_Store SHALL hold at most 5,000 Learned_Vocabulary words and at most 20,000 Word_Pairs, and WHEN a limit is exceeded, THE Vocabulary_Store SHALL remove the entries with the lowest count, oldest first, until the limit is met.
6. THE Vocabulary_Store SHALL ignore words that contain no letter.

### Requirement 7: Clearing learned words

**User Story:** As an operator, I want to clear what Sounder has learned, so that I control what my device remembers.

#### Acceptance Criteria

1. THE Menu_Item_Registry SHALL contain a "Clear learned words" item placed after "Clear message" and before "Close".
2. WHEN "Clear learned words" is chosen, THE Action_Menu SHALL show a Confirmation_Step with the items "Clear learned words" and "Cancel", with "Cancel" highlighted first.
3. WHEN the confirm item of that Confirmation_Step is chosen, THE Vocabulary_Store SHALL empty the Learned_Vocabulary and the Word_Pairs and SHALL keep the Operator_Shorthand.
4. WHEN "Cancel" is chosen or a long hold occurs during that Confirmation_Step, THE Action_Menu SHALL return to the main list and THE Vocabulary_Store SHALL keep its contents.
5. WHEN the Learned_Vocabulary and the Word_Pairs are cleared, THE Compose_Screen SHALL show the persistent text "Learned words cleared" in the status line until the next switch press and SHALL announce the text through a Live_Region.
6. WHEN the Learned_Vocabulary and the Word_Pairs are cleared, THE Suggest_Engine SHALL return the same Suggestion_List as for an empty Learned_Vocabulary and empty Word_Pairs on the next computation.

### Requirement 8: Persistence

**User Story:** As a helper, I want the learned words and shorthand kept on the device, so that they survive a reload without any account.

#### Acceptance Criteria

1. THE Vocabulary_Store SHALL persist the Learned_Vocabulary, the Word_Pairs and the Operator_Shorthand to localStorage under a key that starts with `sounder:v1:`.
2. THE Vocabulary_Store SHALL carry a version number and a migration function so that a later change of shape can migrate stored values.
3. IF stored vocabulary values are missing, malformed or of the wrong type, THEN THE Vocabulary_Store SHALL drop the affected entries and use empty defaults for the affected fields.
4. FOR ALL valid Vocabulary_Store states, serialising and then loading SHALL produce an equal state (round-trip property).
5. THE Vocabulary_Store SHALL expose `addShorthand(key, expansion)`, `removeShorthand(key)` and `listShorthand()` for the Operator_Shorthand.
6. IF `addShorthand` receives a key or expansion that breaks the format of Requirement 4 criterion 8, THEN THE Vocabulary_Store SHALL reject the entry and return an error value that names the problem.
7. THE Vocabulary_Store SHALL keep all vocabulary on the device and SHALL make no network request.
8. THE Vocabulary_Store SHALL import no code from `src/ui` and SHALL be used by other code through its interface.

### Requirement 9: Word list source, licence and filtering

**User Story:** As a maintainer, I want the bundled word list to be licensed and clean, so that Sounder stays open source and dignified.

#### Acceptance Criteria

1. THE Word_List SHALL come from a source whose licence has been read and confirmed compatible with this repository's MIT licence before the list is committed.
2. THE NOTICE.md file SHALL record the Word_List source URL, the licence name, the licence URL and any processing applied.
3. THE NOTICE.md file SHALL record the Blocklist source and licence in the same way, unless the Blocklist is written for this repository.
4. THE Word_List SHALL hold between 8,000 and 12,000 lower-case words of Word_Characters, each listed once, in frequency order.
5. THE Word_Index SHALL exclude every Blocklist word, so that no Suggestion drawn only from the bundled Word_List contains a Blocklist word.
6. THE Composer SHALL accept, display, speak and log any keyed word, including Blocklist words.
7. THE Built_In_Shorthand SHALL contain no Blocklist word as a key or within an expansion.
8. THE Suggest_Engine SHALL offer a Learned_Vocabulary word or a Word_Pairs word as a Suggestion under the same rules as any other learned word, even when that word is on the Blocklist.
9. THE Allowlist SHALL contain exactly these words: anus, butt, escort, genitals, nipple, nipples, penis, rectum, sex, suck, sucks, vagina, vulva.
10. THE Blocklist SHALL contain no Allowlist word, and THE Word_List SHALL contain every Allowlist word that the source Word_List contains.
11. THE NOTICE.md file SHALL list the Allowlist words and state the reason for the Allowlist: these are care and body words an operator may need with a carer or clinician.

### Requirement 10: Lazy loading, offline and budget

**User Story:** As an operator on a cheap phone, I want the app to start fast and work offline, so that the word list never delays my first press.

#### Acceptance Criteria

1. THE Word_List_Loader SHALL load the Word_List as a separate build chunk after the Compose_Screen has first rendered.
2. THE build SHALL keep the Word_List out of the initial JavaScript, and the initial JavaScript SHALL stay under 200 kB gzipped.
3. THE service worker SHALL precache the Word_List chunk so that the Word_List loads with no connection after the first visit.
4. WHILE the Word_List is loading, THE Compose_Controller SHALL accept and key presses with unchanged feedback latency.
5. IF the Word_List fails to load, THEN THE Compose_Screen SHALL keep working with shorthand and Learned_Vocabulary suggestions and SHALL show the persistent status text "Word suggestions are not available on this device".
6. THE Built_In_Shorthand and the Blocklist SHALL be available at first render without waiting for the Word_List.
7. THE Word_List_Loader SHALL load from the app's own origin only.

### Requirement 11: Performance

**User Story:** As an operator on a mid-range phone, I want suggestions to update on every letter without lag, so that my presses always feel instant.

#### Acceptance Criteria

1. THE Word_List_Loader SHALL build the Word_Index once per page load and SHALL reuse the Word_Index for every lookup.
2. THE Word_List_Loader SHALL build the Word_Index without any single main-thread task longer than 50 ms.
3. WHEN a letter is committed, THE Suggest_Engine SHALL compute the Suggestion_List within the Reference_Device_Budget.
4. THE Compose_Controller SHALL compute the Suggestion_List after the visual and audible feedback of the press, so that the feedback stays within one animation frame.
5. THE Compose_Controller SHALL compute the Suggestion_List only when the Message, the Learned_Vocabulary, the Word_Pairs, the Shorthand_Dictionary or the Word_Index changes.

### Requirement 12: Suggestion strip

**User Story:** As a partner and as an operator, I want to see the suggestions in large type, so that both of us know what one long hold and one hold will add.

#### Acceptance Criteria

1. THE Suggestion_Strip SHALL show the Suggestion_List in rank order, at a text size of at least 22 px on a phone viewport.
2. THE Suggestion_Strip SHALL mark a Shorthand_Expansion with both the shorthand and the expansion, in the form "wtr → water", plus a text label "shorthand" for assistive technology, so that the marking does not rely on colour alone.
3. THE Suggestion_Strip SHALL show each word whole, without truncation or ellipsis.
4. IF the Suggestions do not all fit in one row at the minimum text size, THEN THE Suggestion_Strip SHALL show the Suggestions that fit, in rank order, and THE Action_Menu SHALL still list all of them.
5. THE Suggestion_Strip SHALL keep the row height and position defined in compose-design-pass Requirement 11, so that other elements do not move when Suggestions change.
6. THE Suggestion_Strip SHALL be information only, with no scan target and no pointer-only control.
7. THE Suggestion_Strip SHALL use colour tokens from `src/ui/theme.css` only, and SHALL use `--signal` for no Suggestion, since a Suggestion is not a live signal.

### Requirement 13: Suggestions in the action menu

**User Story:** As an operator, I want the top suggestion highlighted when I open the menu, so that accepting it takes one long hold and one hold.

#### Acceptance Criteria

1. WHEN the Action_Menu opens, THE Menu_Item_Registry SHALL provide one item for each Suggestion in the Suggestion_List, in rank order, before the Space item.
2. WHEN the Action_Menu opens and the Suggestion_List has at least one Suggestion, THE Action_Menu SHALL highlight the first Suggestion item.
3. WHEN the Action_Menu opens and the Suggestion_List is empty, THE Action_Menu SHALL highlight the Space item, as before this feature.
4. THE Action_Menu SHALL label a Shorthand_Expansion item in the form "wtr → water" with a text equivalent that names the item as shorthand.
5. THE Action_Menu SHALL keep the Suggestion items fixed while the Action_Menu is open, using the Suggestion_List from the moment the Action_Menu opened.
6. THE Action_Menu SHALL render the Suggestion items with the same highlight, label size and scan behaviour as the other items, through the Menu_Item_Registry and without special-casing the items in the Action_Menu component.
7. WHILE the Action_Menu is open on a 360 by 640 pixel viewport with three Suggestions, THE Action_Menu SHALL fit every item above the Brass_Key without its own scrolling, as compose-design-pass Requirement 13 criterion 4 requires.
8. WHEN the highlight moves past the last item, THE Action_Menu SHALL wrap to the first item, which is the first Suggestion item when Suggestions are present.

### Requirement 14: Announcements

**User Story:** As a screen-reader user or a partner following along, I want suggestion changes announced briefly, so that I hear them without being flooded.

#### Acceptance Criteria

1. WHEN the Suggestion_List changes after a letter is committed, a space is added, a delete is applied or a Suggestion is accepted, THE Compose_Screen SHALL announce the new Suggestion_List once through a Live_Region, in the form "Suggestions: water, want, was".
2. THE Compose_Screen SHALL announce the Suggestion_List at most once per committed letter.
3. IF the new Suggestion_List equals the previous Suggestion_List, THEN THE Compose_Screen SHALL make no suggestion announcement.
4. WHEN the Suggestion_List becomes empty, THE Compose_Screen SHALL make no suggestion announcement.
5. THE Compose_Screen SHALL announce a suggestion change after the announcement of the committed letter, so that the letter is heard first.

### Requirement 15: Layering and dependencies

**User Story:** As a maintainer, I want the suggestion logic kept pure and in its layer, so that it stays testable.

#### Acceptance Criteria

1. THE Suggest_Engine SHALL be pure: the same Message, Word_Index, Learned_Vocabulary, Word_Pairs, Shorthand_Dictionary and Expanders SHALL give the same Suggestion_List, with no clock and no randomness.
2. THE Suggest_Engine SHALL import only from `src/engine`, `src/compose` and `src/data`, and SHALL contain no React import and no DOM access.
3. THE Composer SHALL implement Accept as a new Composer input and SHALL keep its existing inputs and behaviour unchanged.
4. THE implementation SHALL leave the behaviour and the public API of `src/engine` and `src/input` unchanged.
5. THE implementation SHALL use named exports and SHALL add no runtime dependency without a one-line justification in design.md.
6. THE implementation SHALL make no network request at runtime.

### Requirement 16: Property-based tests

**User Story:** As a maintainer, I want the suggestion rules proved over arbitrary input, so that suggestions never corrupt the operator's message.

#### Acceptance Criteria

1. FOR ALL Messages in Sentence_Case and all Suggestion texts of Word_Characters and single spaces, accepting the Suggestion SHALL leave the Message ending in the Sentence_Case form of the Suggestion text followed by exactly one space, and SHALL leave the text before the Current_Token unchanged.
2. FOR ALL Current_Tokens and vocabularies, every Completion SHALL start with the Current_Token when compared case-insensitively and SHALL be longer than the Current_Token.
3. FOR ALL Messages and vocabularies, computing the Suggestion_List twice, and computing the Suggestion_List from a vocabulary built in a different insertion order, SHALL give the same Suggestions in the same order.
4. FOR ALL spoken messages, speaking the message and then clearing the learned words SHALL give, for every Message, the same Suggestion_List as an empty Learned_Vocabulary and empty Word_Pairs with the same Operator_Shorthand.
5. FOR ALL Word_Lists and Current_Tokens, the Word_Index lookup SHALL return the same words in the same order as a linear filter of the Word_List by prefix (model-based property).
6. FOR ALL Messages and vocabularies, the Suggestion_List SHALL hold at most three Suggestions, distinct case-insensitively; no Suggestion that comes only from the Word_Index SHALL contain a Blocklist word; and a Learned_Vocabulary or Word_Pairs word SHALL be offered or withheld exactly as it would be if the Blocklist were empty.
7. FOR ALL sequences of spoken messages, the Learned_Vocabulary and Word_Pairs SHALL stay within the limits of Requirement 6 criterion 5.
8. FOR ALL valid Vocabulary_Store states, the round trip of Requirement 8 criterion 4 SHALL hold.
9. THE property tests SHALL live next to the code in files named `*.property.test.ts` and SHALL use fast-check.
10. FOR ALL Messages in Sentence_Case that end with a Finished_Word and one space, and all Suggestion texts of Word_Characters and single spaces, accepting a Finished_Word_Suggestion SHALL leave the text before the Finished_Word unchanged and the Message ending in the Sentence_Case form of the Suggestion text followed by exactly one space.
11. FOR ALL Next_Word_Mode Messages and vocabularies, the Suggestion_List SHALL equal the Finished_Word expansions, then the Finished_Word Completions when the Finished_Word is not a Known_Word, then the Next_Word_Suggestions, de-duplicated case-insensitively and cut to three.

### Requirement 17: Example and end-to-end tests

**User Story:** As a maintainer, I want examples and a switch-only browser test, so that a regression of the press-saving flow fails the build.

#### Acceptance Criteria

1. THE test suite SHALL include example tests for the Word_Index covering an empty token, a token with no match, a token that is a whole word, and mixed-case tokens.
2. THE test suite SHALL include example tests for the Shorthand_Dictionary covering each Built_In_Shorthand entry, operator override of a built-in entry, and rejection of malformed operator entries.
3. THE test suite SHALL include example tests showing "wtr" at message start accepted as "Water ", "u" mid-sentence accepted as "you ", and "ok" mid-sentence accepted as "okay ".
4. THE test suite SHALL include a component test of the Action_Menu showing Suggestion items first, the first Suggestion highlighted on open, the Space item highlighted on open with no Suggestions, and the "Clear learned words" Confirmation_Step.
5. THE test suite SHALL include a Playwright test in `tests/e2e/` that uses only Space keydown and keyup events and a Fake_Clock, keys "WTR", waits for the letters to commit, opens the Action_Menu with a long hold, chooses the highlighted item with a hold, and checks that the Message reads "Water ".
6. THE Playwright suite SHALL run `@axe-core/playwright` on the Compose_Screen with Suggestions shown and with the Action_Menu open over Suggestion items, and SHALL find no violations.
7. THE implementation SHALL not weaken or delete an existing test or property to make a task pass.
8. WHEN a property test fails, THE implementer SHALL keep the shrunk counter-example as a regression test and fix the code.
9. WHEN the work is complete, THE project SHALL pass `npm run check` and `npm run test:e2e`.
10. THE test suite SHALL include a Playwright test in `tests/e2e/` that uses only Space keydown and keyup events and a Fake_Clock, keys "WTR", waits out the full configured word pause so that the Message reads "Wtr ", opens the Action_Menu with a long hold, sees "wtr → Water" highlighted, chooses it with a hold, and checks that the Message reads exactly "Water ".

### Requirement 18: Task records

**User Story:** As a reviewer, I want a record of what each task changed, so that I can follow the build.

#### Acceptance Criteria

1. WHEN a task in tasks.md is finished, THE implementer SHALL mark the task as done in tasks.md.
2. WHEN a task is finished, THE implementer SHALL append one line to `docs/build-log.md` with the date, what changed and anything surprising, including any property counter-example found.
3. WHEN the feature changes commands, structure or features, THE implementer SHALL update README.md to match.

### Requirement 19: Suggestions for the word just finished

**User Story:** As an operator, I want a shorthand or a word start I have just finished to stay expandable after the word pause adds a space, so that I do not have to delete the space and key the word again.

#### Acceptance Criteria

1. WHILE in Next_Word_Mode, WHEN the lower-case Finished_Word is a key of the Shorthand_Dictionary, THE Suggest_Engine SHALL place its Shorthand_Expansion first in the Suggestion_List, obtained through the Expanders with the Finished_Word as the token.
2. WHILE in Next_Word_Mode, WHEN the lower-case Finished_Word is not a Known_Word, THE Suggest_Engine SHALL offer the Completions of the Finished_Word, ranked as Requirement 2 ranks Completions of a Current_Token, after the Finished_Word expansions and before the Next_Word_Suggestions.
3. WHILE in Next_Word_Mode, WHEN the lower-case Finished_Word is a Known_Word, THE Suggest_Engine SHALL offer no Completions of the Finished_Word.
4. WHILE in Next_Word_Mode, THE Suggest_Engine SHALL fill the slots left after the Finished_Word_Suggestions with Next_Word_Suggestions, in the order of Requirement 3 criterion 2.
5. IF the Previous_Word has no Finished_Word, because it contains a character that is not a Word_Character, THEN THE Suggest_Engine SHALL offer no Finished_Word_Suggestions.
6. WHEN a Finished_Word_Suggestion is accepted, THE Composer SHALL replace the Finished_Word and its trailing space with the Suggestion text followed by exactly one space, so that "wtr " becomes "water " mid-sentence and "Wtr " becomes "Water " at the start of the Message.
7. WHEN a Finished_Word_Suggestion is accepted, THE Composer SHALL leave every character of the Message before the Finished_Word unchanged and SHALL keep the Composer invariants of Requirement 5 criterion 6.
8. THE Suggest_Engine SHALL keep the Suggestion_List distinct case-insensitively across Finished_Word_Suggestions and Next_Word_Suggestions, keeping the first occurrence, and SHALL return at most three Suggestions.
9. WHEN a word pause or a Space command ends a Current_Token that is a shorthand key, THE Composer SHALL still leave the shorthand text unexpanded until the operator accepts the Finished_Word_Suggestion.
10. THE Suggestion_Strip and THE Action_Menu SHALL label a Finished_Word Shorthand_Expansion in the same form as any other Shorthand_Expansion ("wtr → Water"), showing exactly the text that accepting it would leave in place of the Finished_Word.
