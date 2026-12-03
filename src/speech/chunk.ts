/**
 * Splits text into pieces short enough for speechSynthesis.
 *
 * Chrome stops firing events, and can hang, on long utterances. Splitting at sentence
 * boundaries first and word boundaries second avoids it. Pure.
 *
 * A single word longer than `maxLength` cannot be kept whole and still fit, so it is
 * cut. That only happens for text with no spaces, which the composer never produces.
 */

export const DEFAULT_CHUNK_LENGTH = 160;

function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== "");
}

function sentences(text: string): string[][] {
  const result: string[][] = [];
  let current: string[] = [];
  for (const word of words(text)) {
    current.push(word);
    if (/[.!?]$/.test(word)) {
      result.push(current);
      current = [];
    }
  }
  if (current.length > 0) result.push(current);
  return result;
}

function cutWord(word: string, maxLength: number): string[] {
  const pieces: string[] = [];
  for (let i = 0; i < word.length; i += maxLength) pieces.push(word.slice(i, i + maxLength));
  return pieces;
}

function packWords(list: readonly string[], maxLength: number): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const word of list.flatMap((w) => (w.length > maxLength ? cutWord(w, maxLength) : [w]))) {
    if (current === "") current = word;
    else if (current.length + 1 + word.length <= maxLength) current += " " + word;
    else {
      chunks.push(current);
      current = word;
    }
  }
  if (current !== "") chunks.push(current);
  return chunks;
}

export function chunkForSpeech(
  text: string,
  maxLength: number = DEFAULT_CHUNK_LENGTH,
): readonly string[] {
  const limit = Math.max(1, Math.floor(maxLength));
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences(text)) {
    const joined = sentence.join(" ");
    if (joined.length > limit) {
      if (current !== "") chunks.push(current);
      current = "";
      chunks.push(...packWords(sentence, limit));
    } else if (current === "") {
      current = joined;
    } else if (current.length + 1 + joined.length <= limit) {
      current += " " + joined;
    } else {
      chunks.push(current);
      current = joined;
    }
  }
  if (current !== "") chunks.push(current);
  return chunks;
}
