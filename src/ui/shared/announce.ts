/** Joins two sentences for a live region: a full stop is added only when the first lacks one. */
export function joinSentences(first: string, second: string): string {
  if (first === "") return second;
  if (second === "") return first;
  return /[.?!]$/.test(first) ? `${first} ${second}` : `${first}. ${second}`;
}
