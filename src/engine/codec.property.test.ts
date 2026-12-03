// Feature: morse-engine, Property 1: Codec round trip
// Feature: morse-engine, Property 2: No collisions in the code table

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { encode, decode, normalise, SUPPORTED_CHARS } from "./codec.js";

// Alphabet for the arbitrary: all 52 supported characters plus space
const SUPPORTED_CHARS_ARRAY = [...SUPPORTED_CHARS];
const SUPPORTED_CHARS_WITH_SPACE = [...SUPPORTED_CHARS, " "];

/** Generate a string of 1–20 characters over the supported alphabet */
const supportedString = (includeSpace = false) =>
  fc
    .array(
      fc.constantFrom(...(includeSpace ? SUPPORTED_CHARS_WITH_SPACE : SUPPORTED_CHARS_ARRAY)),
      { minLength: 1, maxLength: 20 },
    )
    .map(chars => chars.join(""));

// ---------------------------------------------------------------------------
// Property 1: Round trip
// ---------------------------------------------------------------------------

describe("Property 1: Codec round trip", () => {
  it("decode(encode(text)) equals text for single-word supported strings", () => {
    // Feature: morse-engine, Property 1: Codec round trip
    fc.assert(
      fc.property(
        supportedString(false), // no spaces → single word
        (raw) => {
          const text = normalise(raw);

          const sequences = encode(text);
          expect(sequences).toHaveLength(text.length);

          const reconstructed = sequences
            .map((seq, i) => {
              const result = decode(seq);
              expect(result.kind).toBe("character");
              if (result.kind !== "character") return "";
              expect(result.value).toBe(text[i]);
              return result.value;
            })
            .join("");

          expect(reconstructed).toBe(text);
          return true;
        },
      ),
      { numRuns: 300 },
    );
  });

  it("round trip holds for multi-word strings (spaces produce word-boundary markers)", () => {
    // Feature: morse-engine, Property 1: Codec round trip (multi-word)
    fc.assert(
      fc.property(
        supportedString(true), // include spaces
        (raw) => {
          const text = normalise(raw);

          const sequences = encode(text);
          expect(sequences).toHaveLength(text.length);

          const reconstructed = sequences
            .map((seq, i) => {
              const ch = text[i];
              if (ch === " ") {
                expect(seq).toEqual([]); // space → empty marker
                return " ";
              }
              const result = decode(seq);
              expect(result.kind).toBe("character");
              if (result.kind !== "character") return "";
              return result.value;
            })
            .join("");

          expect(reconstructed).toBe(text);
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: No collisions
// ---------------------------------------------------------------------------

describe("Property 2: No collisions in the code table", () => {
  it("all 57 entries in the table have unique sequences", () => {
    // Feature: morse-engine, Property 2: No collisions in the code table
    fc.assert(
      fc.property(fc.constant(null), () => {
        const characterSequences = [...SUPPORTED_CHARS_ARRAY].map(ch => {
          const seqs = encode(ch);
          expect(seqs).toHaveLength(1);
          return seqs[0].map(e => (e === "dot" ? "." : "-")).join("");
        });

        const commandSequences = [
          "..--",
          ".-.-",
          "---.",
          ".-.-.",
          "...---...",
        ];

        const all = [...characterSequences, ...commandSequences];
        const unique = new Set(all);

        expect(all).toHaveLength(57);
        expect(unique.size).toBe(57);
        return true;
      }),
    );
  });

  it("no character sequence equals any command code sequence", () => {
    // Feature: morse-engine, Property 2: No collisions — cross-category check
    fc.assert(
      fc.property(fc.constant(null), () => {
        const characterSequences = new Set(
          [...SUPPORTED_CHARS_ARRAY].map(ch => {
            const seqs = encode(ch);
            return seqs[0].map(e => (e === "dot" ? "." : "-")).join("");
          }),
        );

        const commandSequences = ["..--", ".-.-", "---.", ".-.-.", "...---..."];

        for (const cmdSeq of commandSequences) {
          expect(characterSequences.has(cmdSeq)).toBe(false);
        }
        return true;
      }),
    );
  });
});
