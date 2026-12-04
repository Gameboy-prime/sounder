/**
 * The timings the pictures in scenes (the Welcome demonstration and the tour illustrations)
 * draw their hold meter with: the defaults, with no adaptive estimate. A picture teaches the
 * shape of the meter, not the operator's own numbers.
 */

import { defaultTimingConfig, effectiveTiming } from "../../engine";

export const SCENE_TIMING = effectiveTiming(defaultTimingConfig("keyboard"), null);
