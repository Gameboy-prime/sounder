/**
 * Prefix index over the bundled Word_List.
 *
 * Built once, in one pass over the words in frequency order, optionally split into steps so
 * no single main-thread task runs long. Every bucket is filled in rank order, so neither the
 * build nor a lookup sorts anything.
 *
 * Pure: no React, no DOM, no clock.
 */

import { WORD_TOKEN } from "./tokens";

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

const EMPTY: readonly string[] = [];

function push(map: Map<string, number[]>, key: string, rank: number): void {
  const bucket = map.get(key);
  if (bucket) bucket.push(rank);
  else map.set(key, [rank]);
}

/**
 * `text` is newline-separated words in frequency order. Words not matching WORD_TOKEN after
 * lower-casing, repeats (the first is kept) and blocklisted words are dropped.
 */
export function createWordIndexBuilder(
  text: string,
  blocklist: ReadonlySet<string>,
): WordIndexBuilder {
  let lines: string[] | null = null;
  let position = 0;
  let finished = false;
  let built: WordIndex | null = null;
  const words: string[] = [];
  const rank = new Map<string, number>();
  const byFirst = new Map<string, number[]>();
  const byFirstTwo = new Map<string, number[]>();

  function finish(): WordIndex {
    return {
      size: words.length,
      lookup(prefix, limit) {
        const p = prefix.toLowerCase();
        if (p === "" || limit <= 0) return EMPTY;
        const bucket = p.length >= 2 ? byFirstTwo.get(p.slice(0, 2)) : byFirst.get(p);
        if (!bucket) return EMPTY;
        const out: string[] = [];
        for (const r of bucket) {
          const word = words[r] as string;
          if (word.startsWith(p)) {
            out.push(word);
            if (out.length >= limit) break;
          }
        }
        return out;
      },
      rankOf: (word) => rank.get(word.toLowerCase()),
    };
  }

  return {
    step(maxWords) {
      if (finished) return true;
      if (lines === null) lines = text.split("\n");
      const end = Math.min(lines.length, position + Math.max(0, Math.floor(maxWords)));
      for (; position < end; position++) {
        const word = (lines[position] as string).toLowerCase();
        if (!WORD_TOKEN.test(word) || rank.has(word) || blocklist.has(word)) continue;
        const r = words.length;
        words.push(word);
        rank.set(word, r);
        push(byFirst, word.charAt(0), r);
        if (word.length >= 2) push(byFirstTwo, word.slice(0, 2), r);
      }
      if (position >= lines.length) {
        finished = true;
        built = finish();
        lines = null;
      }
      return finished;
    },
    result() {
      if (!built) throw new Error("WordIndexBuilder.result() called before the build finished");
      return built;
    },
  };
}

/** Convenience for tests: runs the builder to the end. */
export function buildWordIndex(text: string, blocklist: ReadonlySet<string>): WordIndex {
  const builder = createWordIndexBuilder(text, blocklist);
  while (!builder.step(10_000)) {
    // keep stepping
  }
  return builder.result();
}
