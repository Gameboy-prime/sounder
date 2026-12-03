/**
 * Value_Stepper: what one tap does to a number in the Number_Editor (Requirement 12).
 *
 * A Step_Set is a finite list of rising numbers, optionally ending in "off" (word pause). A tap
 * moves to the next member and wraps after the last. A value that is not a member (a stored
 * value between two steps) moves to the first member above it, or wraps to the first member
 * when nothing is above it.
 *
 * Pure: no React, no DOM, no clock.
 */

export type StepValue = number | "off";

/** Two step values are the same member, allowing for floating-point steps such as 0.1. */
export function sameStep(a: StepValue, b: StepValue): boolean {
  if (a === "off" || b === "off") return a === b;
  return Math.abs(a - b) < 1e-9;
}

/** The index of `value` in `set`, or -1 when it is not a member. */
export function stepIndex(set: readonly StepValue[], value: StepValue): number {
  return set.findIndex((member) => sameStep(member, value));
}

export function stepValue(set: readonly StepValue[], current: StepValue): StepValue {
  const first = set[0];
  if (first === undefined) return current;
  const index = stepIndex(set, current);
  if (index !== -1) return set[(index + 1) % set.length] ?? first;
  if (current === "off") return first;
  return set.find((member) => member !== "off" && member > current) ?? first;
}
