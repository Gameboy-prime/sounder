import { describe, it, expect } from "vitest";
import { encode, decode, normalise, SUPPORTED_CHARS } from "./codec.js";
import type { Element } from "./types.js";

// ---------------------------------------------------------------------------
// normalise
// ---------------------------------------------------------------------------

describe("normalise", () => {
  it("upper-cases letters", () => {
    expect(normalise("hello")).toBe("HELLO");
  });

  it("strips unsupported characters", () => {
    expect(normalise("hi#there")).toBe("HITHERE");
  });

  it("collapses multiple internal spaces to one", () => {
    expect(normalise("a  b   c")).toBe("A B C");
  });

  it("trims leading and trailing spaces", () => {
    expect(normalise("  hello  ")).toBe("HELLO");
  });

  it("trims and collapses together", () => {
    expect(normalise("  hi  there  ")).toBe("HI THERE");
  });

  it("preserves supported punctuation", () => {
    expect(normalise("hello, world.")).toBe("HELLO, WORLD.");
  });

  it("empty string returns empty", () => {
    expect(normalise("")).toBe("");
  });
});

// ---------------------------------------------------------------------------
// encode
// ---------------------------------------------------------------------------

describe("encode", () => {
  it("encodes a single known letter", () => {
    // A = .-
    expect(encode("A")).toEqual([["dot", "dash"]]);
  });

  it("encodes SOS correctly", () => {
    // S = ...  O = ---  S = ...
    const dot: Element = "dot";
    const dash: Element = "dash";
    expect(encode("SOS")).toEqual([
      [dot, dot, dot],
      [dash, dash, dash],
      [dot, dot, dot],
    ]);
  });

  it("encodes a digit", () => {
    // 5 = .....
    expect(encode("5")).toEqual([["dot", "dot", "dot", "dot", "dot"]]);
  });

  it("encodes a punctuation character", () => {
    // . = .-.-.-
    expect(encode(".")).toEqual([["dot", "dash", "dot", "dash", "dot", "dash"]]);
  });

  it("produces empty array for empty string", () => {
    expect(encode("")).toEqual([]);
  });

  it("produces [] as word-boundary marker for a space", () => {
    const result = encode("A B");
    expect(result).toHaveLength(3);
    expect(result[1]).toEqual([]); // space → empty marker
  });

  it("is case-insensitive after normalise pre-processing", () => {
    // codec itself only sees upper-case after normalise
    expect(encode(normalise("a"))).toEqual(encode("A"));
  });
});

// ---------------------------------------------------------------------------
// decode
// ---------------------------------------------------------------------------

describe("decode", () => {
  it("decodes a known letter sequence", () => {
    // A = .-
    const result = decode(["dot", "dash"]);
    expect(result).toEqual({ kind: "character", value: "A" });
  });

  it("decodes a known digit sequence", () => {
    // 0 = -----
    const result = decode(["dash", "dash", "dash", "dash", "dash"]);
    expect(result).toEqual({ kind: "character", value: "0" });
  });

  it("decodes a punctuation sequence", () => {
    // ? = ..--..
    const result = decode(["dot", "dot", "dash", "dash", "dot", "dot"]);
    expect(result).toEqual({ kind: "character", value: "?" });
  });

  it("decodes the space command code", () => {
    // ..-- = cmd:space
    const result = decode(["dot", "dot", "dash", "dash"]);
    expect(result).toEqual({ kind: "command", value: "cmd:space" });
  });

  it("decodes the delete-char command code", () => {
    // .-.- = cmd:delete-char
    const result = decode(["dot", "dash", "dot", "dash"]);
    expect(result).toEqual({ kind: "command", value: "cmd:delete-char" });
  });

  it("decodes the delete-word command code", () => {
    // ---. = cmd:delete-word
    const result = decode(["dash", "dash", "dash", "dot"]);
    expect(result).toEqual({ kind: "command", value: "cmd:delete-word" });
  });

  it("decodes the speak command code (AR prosign)", () => {
    // .-.-. = cmd:speak
    const result = decode(["dot", "dash", "dot", "dash", "dot"]);
    expect(result).toEqual({ kind: "command", value: "cmd:speak" });
  });

  it("decodes the alarm / SOS command code", () => {
    // ...---... = cmd:alarm
    const sos: Element[] = ["dot", "dot", "dot", "dash", "dash", "dash", "dot", "dot", "dot"];
    const result = decode(sos);
    expect(result).toEqual({ kind: "command", value: "cmd:alarm" });
  });

  it("returns no-match for an unknown sequence", () => {
    const result = decode(["dash", "dot", "dot", "dot", "dot", "dot"]);
    expect(result).toEqual({ kind: "no-match" });
  });

  it("returns no-match for an empty sequence", () => {
    expect(decode([])).toEqual({ kind: "no-match" });
  });
});

// ---------------------------------------------------------------------------
// round trip
// ---------------------------------------------------------------------------

describe("round trip", () => {
  it("encodes and decodes single characters", () => {
    for (const ch of SUPPORTED_CHARS) {
      const sequences = encode(ch);
      expect(sequences).toHaveLength(1);
      const result = decode(sequences[0]);
      expect(result).toEqual({ kind: "character", value: ch });
    }
  });

  it("encodes and decodes a multi-character word", () => {
    const word = "HELLO";
    const sequences = encode(word);
    const decoded = sequences
      .map((seq) => {
        const r = decode(seq);
        return r.kind === "character" ? r.value : "";
      })
      .join("");
    expect(decoded).toBe(word);
  });
});

// ---------------------------------------------------------------------------
// SUPPORTED_CHARS
// ---------------------------------------------------------------------------

describe("SUPPORTED_CHARS", () => {
  it("contains all 26 upper-case letters", () => {
    for (let i = 0; i < 26; i++) {
      expect(SUPPORTED_CHARS.has(String.fromCharCode(65 + i))).toBe(true);
    }
  });

  it("contains all 10 digits", () => {
    for (let i = 0; i <= 9; i++) {
      expect(SUPPORTED_CHARS.has(String(i))).toBe(true);
    }
  });

  it("has 52 entries (26 letters + 10 digits + 16 punctuation)", () => {
    expect(SUPPORTED_CHARS.size).toBe(52);
  });
});
