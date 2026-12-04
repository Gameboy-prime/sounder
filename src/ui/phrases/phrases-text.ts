/**
 * The fixed wording of the Phrases screen, shared by the screen and its tests.
 */

import type { HoldZone } from "../shared/hold-meter";
import { keyHint } from "../shared/key-hint";

/** The hold-meter zones on a scan screen: tap, hold and long hold. */
export const PHRASES_ZONE_NAMES: Readonly<Record<HoldZone, string>> = {
  dot: "Next",
  dash: "Choose",
  menu: "Back",
};
export const PHRASES_KEY_HINT = keyHint(PHRASES_ZONE_NAMES);
export const EMPTY_LIST_TEXT =
  "No phrases yet. Write a message in Compose, then choose Add current message.";
export const SPEECH_UNAVAILABLE_TEXT =
  "This device cannot speak aloud. Phrases are still written in the log. Add a voice in your device settings to hear them.";
export const MEMORY_ONLY_TEXT =
  "Phrases cannot be saved on this device. Changes will be lost when the page closes. Allow site data in your browser to keep them.";
