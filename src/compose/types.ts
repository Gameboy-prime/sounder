/**
 * Compose layer types.
 */

export interface ComposerState {
  /** The message currently being composed. */
  message: string;
  /** Conversation log: messages that have been spoken. */
  log: readonly string[];
}

export type ComposerAction =
  | { type: "append"; character: string }
  | { type: "delete-character" }
  | { type: "delete-word" }
  | { type: "accept-suggestion"; word: string }
  | { type: "expand-shorthand" }
  | { type: "speak" }
  | { type: "clear" };
