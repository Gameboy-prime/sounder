import type { CommandCode } from "../../engine";

/**
 * The plain name of each Morse command. The action menu labels, the spoken announcements and
 * the paper tape all use these, so a command is called the same thing wherever the operator
 * meets it.
 */
export const COMMAND_NAME: Readonly<Record<CommandCode, string>> = {
  "cmd:space": "Space",
  "cmd:delete-char": "Delete",
  "cmd:delete-word": "Delete word",
  "cmd:speak": "Speak",
  "cmd:alarm": "Alarm",
};
