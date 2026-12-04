import { useRef } from "react";
import type { EffectiveTiming } from "../../engine";
import { useElementWidth } from "./useElementWidth";
import {
  holdMeterBoundaries,
  holdMeterZone,
  steppedFraction,
  COMPOSE_ZONE_NAMES,
} from "./hold-meter";
import type { HoldZone } from "./hold-meter";

interface HoldMeterProps {
  readonly timing: EffectiveTiming;
  /** When the switch went down, or null while it is up. */
  readonly pressStartedAt: number | null;
  readonly now: number;
  readonly reducedMotion: boolean;
  /** What each zone does on this screen. Default: Dot, Dash, Menu. */
  readonly zoneNames?: Readonly<Record<HoldZone, string>>;
}

/** Width used before the first measurement and where layout cannot be measured. */
const FALLBACK_TRACK_WIDTH = 270;
/** A zone narrower than this many px shows only its first letter. */
const NARROW_ZONE_PX = 34;

/**
 * The hold meter: one slim track with three zones (dot, dash, menu), fine tick marks
 * between them and the zone names in small caps underneath. While the switch is down a
 * signal fill grows along the track. The zone widths come from the timings in force, so
 * they move with adaptive timing. With reduced motion the fill grows a whole zone at a time.
 *
 * Shared by Compose and the switch screens that scan lists; only the zone names differ.
 *
 * Switch path: none. The meter is information only and has no scan target.
 */
export function HoldMeter({
  timing,
  pressStartedAt,
  now,
  reducedMotion,
  zoneNames = COMPOSE_ZONE_NAMES,
}: HoldMeterProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const trackWidth = useElementWidth(trackRef, FALLBACK_TRACK_WIDTH);
  const { dashStart, menuStart } = holdMeterBoundaries(timing);
  const reading = pressStartedAt === null ? null : holdMeterZone(now - pressStartedAt, timing);
  const fill =
    reading === null ? 0 : reducedMotion ? steppedFraction(reading, timing) : reading.fraction;
  const zone = reading?.zone ?? null;
  const percent = (value: number) => `${(value * 100).toFixed(2)}%`;

  const zones: readonly { name: HoldZone; start: number; end: number }[] = [
    { name: "dot", start: 0, end: dashStart },
    { name: "dash", start: dashStart, end: Math.max(dashStart, menuStart) },
    { name: "menu", start: menuStart, end: 1 },
  ];

  return (
    <div
      className="hold-meter"
      role="meter"
      aria-label="Hold meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fill * 100)}
      aria-valuetext={zone ? `${zoneNames[zone]} zone` : "Not pressed"}
      data-zone={zone ?? "none"}
    >
      <div className="hold-meter__track" ref={trackRef}>
        <div className="hold-meter__fill" style={{ width: percent(fill) }} />
        <span
          className="hold-meter__tick"
          style={{ left: percent(dashStart) }}
          data-testid="meter-tick"
        />
        <span
          className="hold-meter__tick"
          style={{ left: percent(menuStart) }}
          data-testid="meter-tick"
        />
      </div>
      <div className="hold-meter__labels">
        {zones.map(({ name, start, end }) => {
          const narrow = (end - start) * trackWidth < NARROW_ZONE_PX;
          return (
            <div
              key={name}
              className={`hold-meter__zone${zone === name ? " is-current" : ""}`}
              data-zone-name={name}
              style={{ left: percent(start), width: percent(end - start) }}
            >
              {narrow ? (
                <>
                  <span aria-hidden="true">{zoneNames[name].charAt(0)}</span>
                  <span className="sr-only">{zoneNames[name]}</span>
                </>
              ) : (
                zoneNames[name]
              )}
            </div>
          );
        })}
      </div>
      <p className="hold-meter__zone-text" data-testid="hold-zone">
        {zone ? zoneNames[zone] : "Ready"}
      </p>
    </div>
  );
}
