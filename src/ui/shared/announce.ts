/** One announcement for a live region. A new `id` makes a repeated text be announced again. */
export interface LiveAnnouncement {
  readonly id: number;
  readonly text: string;
}

/** Joins two sentences for a live region: a full stop is added only when the first lacks one. */
export function joinSentences(first: string, second: string): string {
  if (first === "") return second;
  if (second === "") return first;
  return /[.?!]$/.test(first) ? `${first} ${second}` : `${first}. ${second}`;
}
