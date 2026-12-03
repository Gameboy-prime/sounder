import { describe, expect, it } from "vitest";
import { createShorthandExpander, mergeShorthand } from "../compose/suggest/expander";
import { checkShorthandEntry, normaliseWord } from "../compose/suggest/tokens";
import { BLOCKLIST } from "./blocklist";
import { BUILT_IN_SHORTHAND } from "./shorthand";

const REQUIRED: readonly [string, string][] = [
  ["pls", "please"],
  ["ty", "thank you"],
  ["u", "you"],
  ["ur", "your"],
  ["wtr", "water"],
  ["msg", "message"],
  ["tmrw", "tomorrow"],
  ["abt", "about"],
  ["ok", "okay"],
  ["rn", "right now"],
];

describe("built-in shorthand", () => {
  it("contains each required entry with its expansion", () => {
    const map = new Map(BUILT_IN_SHORTHAND);
    for (const [key, expansion] of REQUIRED) expect(map.get(key), key).toBe(expansion);
  });

  it("every entry is well formed and free of blocklist words", () => {
    const blocked = new Set(BLOCKLIST);
    for (const [key, expansion] of BUILT_IN_SHORTHAND) {
      expect(checkShorthandEntry(key, expansion), key).toBeNull();
      expect(key).toBe(key.toLowerCase());
      expect(blocked.has(key), key).toBe(false);
      for (const word of expansion.split(" "))
        expect(blocked.has(normaliseWord(word)), word).toBe(false);
    }
  });

  it("each entry expands through the shorthand expander", () => {
    const expander = createShorthandExpander(mergeShorthand(BUILT_IN_SHORTHAND, []));
    for (const [key, expansion] of REQUIRED) {
      expect(expander.expand({ message: key.toUpperCase(), token: key.toUpperCase() })).toEqual([
        { text: expansion },
      ]);
    }
  });
});
