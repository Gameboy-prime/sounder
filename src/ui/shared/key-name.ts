/**
 * A key's `event.code` as people say it: "KeyF" is "F", "Digit1" is "1", "ArrowUp" is
 * "Arrow up". Shared by Settings (its key rows and the switch check) and the Welcome prompt.
 */
export function keyName(code: string): string {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] ?? code;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (digit) return digit[1] ?? code;
  return code
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/ ([A-Z])/g, (_, c: string) => ` ${c.toLowerCase()}`);
}
