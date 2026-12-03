# Third-party notices

Sounder bundles the following third-party fonts and data files. Each is listed with its source and licence.

---

## Fonts

### Atkinson Hyperlegible

- **Source:** Braille Institute of America — <https://brailleinstitute.org/freefont>
- **Package:** `@fontsource/atkinson-hyperlegible`
- **Licence:** [Atkinson Hyperlegible Font Licence 1.0](https://brailleinstitute.org/wp-content/uploads/2020/11/Atkinson-Hyperlegible-Font-License-2020-1104.pdf)
- **Use in Sounder:** Body text, message display, controls — chosen for low-vision legibility.

### IBM Plex Mono

- **Source:** IBM — <https://github.com/IBM/plex>
- **Package:** `@fontsource/ibm-plex-mono`
- **Licence:** [SIL Open Font Licence 1.1](https://opensource.org/licenses/OFL-1.1)
- **Use in Sounder:** Paper tape, code hints, Morse tree labels.

### Fraunces

- **Source:** Undercase Type — <https://github.com/undercasetype/Fraunces>
- **Package:** `@fontsource/fraunces`
- **Licence:** [SIL Open Font Licence 1.1](https://opensource.org/licenses/OFL-1.1)
- **Use in Sounder:** Screen titles only.

---

## Data files

### Word list (`src/data/word-list.ts`)

- **Source:** orgtre, *google-books-ngram-frequency* — <https://github.com/orgtre/google-books-ngram-frequency>
- **File and version:** `ngrams/1grams_english-fiction.csv` at commit `e20471c15a758be3362b16d07870b34df4f7ccc3`
- **Upstream corpus:** Google Books Ngram Corpus, version 3 (20200217)
- **Licence:** [Creative Commons Attribution 3.0 Unported (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/), as stated in the repository README at that commit. The Google Books Ngram dataset page states the same licence for the corpus. The licence was read before the list was committed. CC BY 3.0 allows redistribution and modification, including commercial use, with attribution; this file keeps its own CC BY licence and is not relicensed under MIT.
- **Processing:** header dropped and the `ngram` column taken; lower-cased; restricted to the characters `a`–`z` and `'`; de-duplicated keeping the first (best ranked) occurrence; blocklist words removed; frequency order kept. 9,964 words remain. Generated and checked by `tools/word-list/build-word-list.mjs`.
- **Use in Sounder:** ranking word completions. Loaded lazily as a separate chunk and precached for offline use.

### Blocklist (`src/data/blocklist.ts`)

- **Source:** Shutterstock, *List of Dirty, Naughty, Obscene, and Otherwise Bad Words* — <https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words>
- **File and version:** `en` at commit `5faf2ba42d7b1c0977169ec3611df25a3c08eb13`
- **Copyright:** © 2012–2020 Shutterstock, Inc.
- **Licence:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/), as stated in the repository README and LICENSE at that commit.
- **Processing:** single-word entries only, lower-cased, minus this repository's allowlist (`tools/word-list/allowlist.txt`: anus, butt, escort, genitals, nipple, nipples, penis, rectum, sex, suck, sucks, vagina, vulva). 266 entries remain.
- **Why the allowlist exists:** these are care and body words an operator may need with a carer or clinician, so the blocklist must not hide them. The first seven (butt, escort, nipple, nipples, penis, suck, sucks) were approved by the maintainer; the other six (anus, genitals, rectum, sex, vagina, vulva) were added after the hands-on review.
- **Use in Sounder:** only to hide words of the bundled word list from suggestions. It never filters the operator's own spoken words: a word the operator has spoken is offered again like any other learned word. The operator can still key, speak and log any word.

### Written for this repository

The allowlist (`tools/word-list/allowlist.txt`) and the built-in shorthand dictionary (`src/data/shorthand.ts`) were written for this repository and are covered by its MIT licence.

---

## Runtime dependencies

All runtime dependencies are listed in `package.json`. Each has a licence compatible with the MIT licence of this project. A full dependency licence report can be generated with:

```
npx license-checker --production --summary
```
