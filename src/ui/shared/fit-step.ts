/**
 * The sizes a piece of text steps through when it does not fit its box, largest first. The
 * stylesheet gives the second step its own type size (`[data-fit="medium"]`); the first is the
 * text's normal size. There is one step down and no more, because the design language fixes a
 * floor for the message (28 px on phones, 40 px on desktop).
 */
const FIT_STEPS = ["large", "medium"] as const;

export type FitStep = (typeof FIT_STEPS)[number];

/**
 * The largest step at which the text fits, or the smallest when none does (the box then
 * scrolls to the newest lines, as before). `fitsAt` applies a step and answers whether the
 * text fits at it.
 */
export function firstFittingStep(fitsAt: (step: FitStep) => boolean): FitStep {
  for (const step of FIT_STEPS) {
    if (fitsAt(step)) return step;
  }
  return "medium";
}
