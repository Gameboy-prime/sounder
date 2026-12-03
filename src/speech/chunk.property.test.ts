import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chunkForSpeech } from "./chunk";

const wordArb = fc.stringMatching(/^[A-Za-z0-9.,!?']{1,12}$/);
const textArb = fc
  .array(fc.tuple(wordArb, fc.constantFrom(" ", "  ", "\n", " \t")), {
    minLength: 1,
    maxLength: 80,
  })
  .map((parts) => parts.map(([w, sep]) => w + sep).join(""));

describe("chunkForSpeech", () => {
  // Feature: compose-screen, Property 14: Speech chunking never exceeds the limit and preserves words
  it("Property 14: chunks fit the limit, keep words whole and rejoin to the input", () => {
    fc.assert(
      fc.property(textArb, fc.integer({ min: 12, max: 200 }), (text, maxLength) => {
        const chunks = chunkForSpeech(text, maxLength);
        const normalised = text.split(/\s+/).filter(Boolean).join(" ");
        expect(chunks.length).toBeGreaterThan(0);
        for (const chunk of chunks) {
          expect(chunk.length).toBeLessThanOrEqual(maxLength);
          expect(chunk).toBe(chunk.trim());
          expect(chunk.length).toBeGreaterThan(0);
        }
        expect(chunks.join(" ")).toBe(normalised);
      }),
      { numRuns: 300 },
    );
  });
});
