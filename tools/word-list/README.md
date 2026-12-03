# Word list and blocklist

`build-word-list.mjs` produces the exact contents of `src/data/word-list.ts` and
`src/data/blocklist.ts` from two pinned upstream files and `allowlist.txt`. It never writes
files: the data files are created with the editor's file tools so the repository's file hooks
run on every change. `npm run data:word-list` regenerates both files in memory and fails if the
committed files differ by a single byte.

## Sources

| File | URL (pinned commit) | SHA-256 | Licence |
|---|---|---|---|
| `1grams_english-fiction.csv` | <https://raw.githubusercontent.com/orgtre/google-books-ngram-frequency/e20471c15a758be3362b16d07870b34df4f7ccc3/ngrams/1grams_english-fiction.csv> | `deaf1b8513840aeecf45b1b3d66e5621c2df49c18cc3457b58b458ccb0be24cd` | [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/), stated in the repository README at that commit |
| `en` (saved as `ldnoobw-en.txt` with `--sources`) | <https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/5faf2ba42d7b1c0977169ec3611df25a3c08eb13/en> | `af851ecef1d5f212caba17339b12ac39cc2fef7d78c74876f67237644fcee8bd` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), © 2012–2020 Shutterstock, Inc., stated in the README and LICENSE at that commit |

The upstream files are not committed. The script fetches them at development time from the
pinned commits and refuses to run if a hash differs. To work offline, download both files into
a folder and pass `--sources <folder>`.

`allowlist.txt` is written for this repository (MIT). It lists care and body words that are
removed from the blocklist so they stay suggestible: anus, butt, escort, genitals, nipple,
nipples, penis, rectum, sex, suck, sucks, vagina and vulva. The reason is that an operator may
need these words with a carer or clinician. The first seven were approved by the maintainer;
anus, genitals, rectum, sex, vagina and vulva were added after the hands-on review. Changing
the list is a product decision.

The blocklist filters only the bundled word list. Words the operator has spoken are always
theirs to be offered again.

With the thirteen-word allowlist the generated word list holds 9,964 words and the blocklist
266 entries. All six words added after the review are LDNOOBW entries; of them only "sex" is in
the source fiction list.

## Commands

```sh
npm run data:word-list                                         # check the committed files
node tools/word-list/build-word-list.mjs --stats                # counts and hashes
node tools/word-list/build-word-list.mjs --print word-list --from 1 --to 100
node tools/word-list/build-word-list.mjs --print blocklist
```
