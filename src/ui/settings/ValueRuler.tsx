interface ValueRulerProps {
  readonly stepCount: number;
  /** The pending value's place in the Step_Set, 0 to stepCount − 1. */
  readonly position: number;
  readonly minLabel: string;
  readonly maxLabel: string;
  readonly reducedMotion: boolean;
}

/** Above this many steps the ruler draws a tick at every fifth step and a long one at every tenth. */
const DENSE_STEPS = 30;

function tickIndices(count: number): number[] {
  const every = count > DENSE_STEPS ? 5 : 1;
  return Array.from({ length: count }, (_, i) => i).filter(
    (i) => i % every === 0 || i === count - 1,
  );
}

/**
 * The Value_Ruler: a thin horizontal rule with a tick for the steps of the range and a brass
 * marker at the pending value, the minimum and maximum labelled at the ends (Requirement 21.3).
 * With reduced motion the marker jumps to each step with no transition.
 *
 * Switch path: none, and no scan position. It shows the Number_Editor's pending value; the
 * editor's text says the same in words, and the ruler is hidden from assistive technology.
 */
export function ValueRuler({
  stepCount,
  position,
  minLabel,
  maxLabel,
  reducedMotion,
}: ValueRulerProps) {
  const span = Math.max(1, stepCount - 1);
  const at = (i: number) => `${((i / span) * 100).toFixed(2)}%`;
  const dense = stepCount > DENSE_STEPS;
  return (
    <div
      className={`value-ruler${reducedMotion ? " value-ruler--reduced-motion" : ""}`}
      aria-hidden="true"
      data-testid="value-ruler"
    >
      <div className="value-ruler__track">
        {tickIndices(stepCount).map((i) => (
          <span
            key={i}
            className={`value-ruler__tick${!dense || i % 10 === 0 ? " value-ruler__tick--long" : ""}`}
            style={{ left: at(i) }}
            data-testid="ruler-tick"
          />
        ))}
        <span
          className="value-ruler__marker"
          style={{ left: at(position) }}
          data-testid="ruler-marker"
        />
      </div>
      <div className="value-ruler__ends">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}
