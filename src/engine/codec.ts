/**
 * Morse code table, encode, decode, and normalise.
 *
 * Table coverage:
 *   - 26 letters A–Z (case-insensitive input)
 *   - 10 digits 0–9
 *   - 16 punctuation characters: . , ? ' ! / ( ) & : ; = - _ " @
 *   - 5 command codes: ..-- (space), .-.- (delete-char), ---. (delete-word),
 *                      .-.-. (speak / AR prosign), ...---... (alarm / SOS)
 * Total: 57 entries, all with unique sequences (Property 2: no collisions).
 *
 * No DOM, no React, no external imports, no randomness, no clocks.
 */

import type { Element, CommandCode, DecodeResult } from "./types.js";

// ---------------------------------------------------------------------------
// Internal table: sequence string → character | CommandCode
// Sequence strings use "." and "-" characters for O(1) Map lookup.
// ---------------------------------------------------------------------------

/**
 * All 57 entries. Each entry is [sequence, value] where sequence is a string
 * of "." and "-" characters and value is a single upper-case character or
 * a CommandCode.
 */
const TABLE_ENTRIES: ReadonlyArray<readonly [string, string | CommandCode]> = [
  // Letters (26)
  [".-",   "A"],
  ["-...", "B"],
  ["-.-.", "C"],
  ["-..",  "D"],
  [".",    "E"],
  ["..-.", "F"],
  ["--.",  "G"],
  ["....", "H"],
  ["..",   "I"],
  [".---", "J"],
  ["-.-",  "K"],
  [".-..", "L"],
  ["--",   "M"],
  ["-.",   "N"],
  ["---",  "O"],
  [".--.", "P"],
  ["--.-", "Q"],
  [".-.",  "R"],
  ["...",  "S"],
  ["-",    "T"],
  ["..-",  "U"],
  ["...-", "V"],
  [".--",  "W"],
  ["-..-", "X"],
  ["-.--", "Y"],
  ["--..", "Z"],
  // Digits (10)
  [".----", "1"],
  ["..---", "2"],
  ["...--", "3"],
  ["....-", "4"],
  [".....", "5"],
  ["-....", "6"],
  ["--...", "7"],
  ["---..", "8"],
  ["----.", "9"],
  ["-----", "0"],
  // Punctuation (16): . , ? ' ! / ( ) & : ; = - _ " @
  [".-.-.-",  "."],
  ["--..--",  ","],
  ["..--..",  "?"],
  [".----.",  "'"],
  ["-.-.--",  "!"],
  ["-..-.",   "/"],
  ["-.--.",   "("],
  ["-.--.-",  ")"],
  [".-...",   "&"],
  ["---...",  ":"],
  ["-.-.-.",  ";"],
  ["-...-",   "="],
  ["-....-",  "-"],
  ["..--.-",  "_"],
  [".-..-.",  "\""],
  [".--.-.",  "@"],
  // Command codes (5) — sequences unused in standard English Morse
  ["..--",        "cmd:space"       as CommandCode],
  [".-.-",        "cmd:delete-char" as CommandCode],
  ["---.",        "cmd:delete-word" as CommandCode],
  [".-.-.",       "cmd:speak"       as CommandCode],
  ["...---...",   "cmd:alarm"       as CommandCode],
];

// ---------------------------------------------------------------------------
// Build lookup maps once at module load
// ---------------------------------------------------------------------------

/** sequence string → character | CommandCode */
const FORWARD_TABLE = new Map<string, string | CommandCode>(TABLE_ENTRIES);

/** upper-case character → sequence string */
const REVERSE_TABLE = new Map<string, string>(
  TABLE_ENTRIES
    // Command codes are not in the reverse table (they are not text characters)
    .filter(([, v]) => !isCommandCode(v))
    .map(([seq, ch]) => [ch as string, seq]),
);

/** Set of all characters that can be encoded (upper-case). */
export const SUPPORTED_CHARS: ReadonlySet<string> = new Set(REVERSE_TABLE.keys());

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Normalise input text so encode can process it cleanly:
 *   1. Trim leading and trailing whitespace.
 *   2. Upper-case all letters.
 *   3. Remove characters that are not in the supported alphabet (letters,
 *      digits, the 16 punctuation characters, or space).
 *   4. Collapse runs of two or more spaces to exactly one space.
 */
export function normalise(text: string): string {
  return text
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9.,?'!/()&:;=\-_"@ ]/g, "")
    .replace(/ {2,}/g, " ");
}

/**
 * Encode normalised text into an array of element sequences, one per
 * character. A space character produces an empty array [] as a word-boundary
 * marker; characters not in the reverse table are skipped (normalise removes
 * them first).
 *
 * The round-trip holds: decode(seq) === normalise(text) for all supported text.
 */
export function encode(text: string): Element[][] {
  const result: Element[][] = [];
  for (const ch of text) {
    if (ch === " ") {
      result.push([]); // word-boundary marker
      continue;
    }
    const seq = REVERSE_TABLE.get(ch);
    if (seq === undefined) continue; // skip unsupported (should not happen after normalise)
    result.push(seqStringToElements(seq));
  }
  return result;
}

/**
 * Decode an element sequence to a DecodeResult:
 *   - { kind: "character"; value: string } for a matched letter/digit/punctuation
 *   - { kind: "command"; value: CommandCode }  for a matched command code
 *   - { kind: "no-match" }                     for an unrecognised sequence
 *
 * Never throws. An empty sequence returns { kind: "no-match" }.
 */
export function decode(sequence: Element[]): DecodeResult {
  if (sequence.length === 0) return { kind: "no-match" };
  const key = sequence.map(e => (e === "dot" ? "." : "-")).join("");
  const value = FORWARD_TABLE.get(key);
  if (value === undefined) return { kind: "no-match" };
  if (isCommandCode(value)) return { kind: "command", value };
  return { kind: "character", value };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isCommandCode(value: string | CommandCode): value is CommandCode {
  return (value as string).startsWith("cmd:");
}

function seqStringToElements(seq: string): Element[] {
  return seq.split("").map(c => (c === "." ? "dot" : "dash") as Element);
}
