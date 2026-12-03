import { describe, expect, it } from "vitest";
import { createShorthandExpander, mergeShorthand } from "./expander";
import { checkShorthandEntry } from "./tokens";

const BUILT_IN: readonly (readonly [string, string])[] = [
  ["ty", "thank you"],
  ["ok", "okay"],
];

describe("shorthand expander", () => {
  it("looks up the token case-insensitively", () => {
    const expander = createShorthandExpander(mergeShorthand(BUILT_IN, []));
    expect(expander.id).toBe("shorthand");
    expect(expander.expand({ message: "TY", token: "TY" })).toEqual([{ text: "thank you" }]);
    expect(expander.expand({ message: "Ty", token: "Ty" })).toEqual([{ text: "thank you" }]);
  });

  it("lets an operator entry override a built-in one", () => {
    const expander = createShorthandExpander(mergeShorthand(BUILT_IN, [["OK", "all right"]]));
    expect(expander.expand({ message: "Ok", token: "Ok" })).toEqual([{ text: "all right" }]);
    expect(expander.expand({ message: "ty", token: "ty" })).toEqual([{ text: "thank you" }]);
  });

  it("gives nothing for an unknown token", () => {
    const expander = createShorthandExpander(mergeShorthand(BUILT_IN, []));
    expect(expander.expand({ message: "Water", token: "Water" })).toEqual([]);
    expect(expander.expand({ message: "", token: "" })).toEqual([]);
  });

  it("rejects malformed entries", () => {
    expect(checkShorthandEntry("", "please")).toBe("empty-key");
    expect(checkShorthandEntry("a b", "please")).toBe("key-not-word-characters");
    expect(checkShorthandEntry("x1", "please")).toBe("key-not-word-characters");
    expect(checkShorthandEntry("pcd", "please  call")).toBe("expansion-not-words");
    expect(checkShorthandEntry("pcd", "please, call")).toBe("expansion-not-words");
    expect(checkShorthandEntry("pcd", "please call my daughter")).toBeNull();
  });
});
