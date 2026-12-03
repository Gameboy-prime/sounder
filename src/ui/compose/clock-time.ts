/**
 * Formats a wall-clock time for the conversation log: 24-hour, zero-padded `HH:MM`, in the
 * device's local time zone. Pure: it is given the time and reads no clock.
 */
export function formatClockTime(epochMs: number): string {
  const date = new Date(epochMs);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}
