/** Time of day, injected so tests can fix the times written beside log entries. */
export interface WallClock {
  /** Time of day as epoch milliseconds. Used only to label log entries. */
  now(): number;
}
