import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SUPPORTED_CHARS, encode } from "../../engine";
import {
  isPrefixOfAnyCode,
  letterAt,
  litPath,
  pathKey,
  treeNodes,
  visibleNodes,
} from "./tree-paths";

const codes = [...SUPPORTED_CHARS].map((char) => ({ char, code: encode(char)[0] ?? [] }));

describe("tree paths", () => {
  // Feature: compose-screen, Property 18: The lit tree path matches the codec table for every code
  it("Property 18: the lit path of every code is its root-to-node walk, and every prefix is on the tree", () => {
    expect(codes.length).toBeGreaterThanOrEqual(50);
    for (const { char, code } of codes) {
      const lit = litPath(code);
      expect(lit).toHaveLength(code.length + 1);
      lit.forEach((path, depth) => expect(path).toEqual(code.slice(0, depth)));
      expect(letterAt(code)).toBe(char);
      for (let i = 1; i <= code.length; i++) expect(isPrefixOfAnyCode(code.slice(0, i))).toBe(true);
      // Every node on the way is drawn.
      const drawn = new Set(visibleNodes(code).map((n) => n.key));
      for (const path of lit.slice(1)) expect(drawn.has(pathKey(path))).toBe(true);
    }
  });

  it("Property 18: for any element sequence, the walk and prefix test agree", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom("dot", "dash"), { maxLength: 10 }), (sequence) => {
        const lit = litPath(sequence);
        expect(lit.at(-1)).toEqual(sequence);
        const onTree = codes.some(
          ({ code }) => code.length >= sequence.length && sequence.every((e, i) => code[i] === e),
        );
        expect(isPrefixOfAnyCode(sequence)).toBe(onTree);
      }),
      { numRuns: 300 },
    );
  });

  it("holds the four base levels", () => {
    expect(treeNodes(4)).toHaveLength(2 + 4 + 8 + 16);
  });
});
