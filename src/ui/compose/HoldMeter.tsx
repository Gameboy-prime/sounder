import type { EffectiveTiming } from "../../engine";
import { holdMeterBoundaries, holdMeterZone, steppedFraction } from "./hold-meter";

interface HoldMeterProps {
  readonly timing: EffectiveTiming;
  /** When the switch went down, or null while it is up. */
  readonly pressStartedAt: number | null;
  readonly now: number;
  readonly reducedMotion: boolean;
}

const ZONE_NAME = { dot: "Dot", dash: "Dash", menu: "Menu" } as const;

/**
 * The hold meter: while the switch is down it fills through three marked zones, dot, dash
 * and menu. The boundaries come from the timings in force, so they move with adaptive
 * timing. With reduced motion it fills a whole zone at a time.
 */
export function HoldMeter({ timing, pressStartedAt, now, reducedMotion }: HoldMeterProps) {
  const { dashStart, menuStart } = holdMeterBoundaries(timing);
  const reading = pressStartedAt === null ? null : holdMeterZone(now - pressStartedAt, timing);
  const fill = reading === null ? 0 : reducedMotion ? steppedFraction(reading, timing) : reading.fraction;
  const zone = reading?.zone ?? null;
  const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
  return (
    <div
      className="hold-meter"
      role="meter"
      aria-label="Hold meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fill * 100)}
      aria-valuetext={zone ? `${ZONE_NAME[zone]} zone` : "Switch up"}
      data-zone={zone ?? "none"}
    >
      <div className="hold-meter__track">
        <div className="hold-meter__fill" style={{ width: percent(fill) }} />
        <div
          className={`hold-meter__zone${zone === "dot" ? " is-current" : ""}`}
          data-zone-name="dot"
          style={{ left: 0, width: percent(dashStart) }}
        >
          <span>Dot</span>
        </div>
        <div
          className={`hold-meter__zone${zone === "dash" ? " is-current" : ""}`}
          data-zone-name="dash"
          style={{ left: percent(dashStart), width: percent(Math.max(0, menuStart - dashStart)) }}
        >
          <span>Dash</span>
        </div>
        <div
          className={`hold-meter__zone${zone === "menu" ? " is-current" : ""}`}
          data-zone-name="menu"
          style={{ left: percent(menuStart), width: percent(Math.max(0, 1 - menuStart)) }}
        >
          <span>Menu</span>
        </div>
      </div>
      <p className="hold-meter__zone-text" data-testid="hold-zone">
        {zone ? ZONE_NAME[zone] : "Ready"}
      </p>
    </div>
  );
}
