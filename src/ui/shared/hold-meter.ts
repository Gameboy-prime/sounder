/**
 * Hold meter geometry. Pure: no clock, no DOM.
 *
 * The meter has three zones: dot, dash, menu. Their boundaries are the timings in force
 * (effectiveTiming), so they move as the operator's adaptive timing moves. The zone
 * for a given hold is the one `classifyPress` would choose, so the meter never
 * disagrees with what the press will do.
 */

import { classifyPress } from "../../engine";
import type { EffectiveTiming } from "../../engine";

export type HoldZone = "dot" | "dash" | "menu";

/** The zone names on Compose. Other screens pass their own `zoneNames` to the HoldMeter (for example Next, Choose, Back). */
export const COMPOSE_ZONE_NAMES: Readonly<Record<HoldZone, string>> = {
  dot: "Dot",
  dash: "Dash",
  menu: "Menu",
};

/** The meter's full width stands for this many long-hold thresholds, so the menu zone has room. */
export const METER_SCALE = 1.25;

export interface HoldMeterReading {
  readonly zone: HoldZone;
  /** 0 to 1 along the whole meter. Never decreases as `elapsedMs` grows. */
  readonly fraction: number;
}

function meterLength(timing: EffectiveTiming): number {
  return Math.max(1, timing.longHoldThresholdMs * METER_SCALE);
}

export function holdMeterZone(elapsedMs: number, timing: EffectiveTiming): HoldMeterReading {
  const elapsed = Math.max(0, elapsedMs);
  const result = classifyPress(elapsed, timing);
  const zone: HoldZone = result === "dash" ? "dash" : result === "long-hold" ? "menu" : "dot";
  return { zone, fraction: Math.min(1, elapsed / meterLength(timing)) };
}

export interface HoldMeterBoundaries {
  /** Where the dash zone starts, 0 to 1. */
  readonly dashStart: number;
  /** Where the menu zone starts, 0 to 1. */
  readonly menuStart: number;
}

export function holdMeterBoundaries(timing: EffectiveTiming): HoldMeterBoundaries {
  const length = meterLength(timing);
  return {
    dashStart: Math.min(1, timing.dotDashThresholdMs / length),
    menuStart: Math.min(1, timing.longHoldThresholdMs / length),
  };
}

/** Under reduced motion the meter shows whole zones: the fraction is the end of the current zone. */
export function steppedFraction(reading: HoldMeterReading, timing: EffectiveTiming): number {
  const { dashStart, menuStart } = holdMeterBoundaries(timing);
  if (reading.zone === "dot") return dashStart;
  if (reading.zone === "dash") return menuStart;
  return 1;
}
