/**
 * Applies the stored Settings to the services that act on them (settings-and-learn
 * Requirement 10): the switch hub, the session's timing, the speaker, the sound service and
 * haptics. The App calls it once before the first screen accepts a press, then on every change.
 *
 * Theme, text size and reduced motion are applied by the App itself, on the document root.
 */

import type { Session } from "../compose";
import type { Haptics, KeyboardConfig, SwitchHub, SwitchSource } from "../input";
import type { SoundService, Speaker } from "../speech";
import { timingConfigOf } from "../state";
import type { Settings, TimingSettings } from "../state";

export interface SettingsTargets {
  readonly hub: Pick<SwitchHub, "setEnabledSources" | "setSwitchingMode" | "setKeyboardConfig">;
  readonly session: Pick<Session, "setTimingConfig" | "setAdaptiveEnabled" | "resetAdaptiveAll">;
  readonly speaker: Pick<Speaker, "setVoiceURI" | "setVoiceOptions">;
  readonly sound: Pick<SoundService, "setMode" | "setVolume">;
  readonly haptics: Pick<Haptics, "setEnabled">;
}

function sameTiming(a: TimingSettings, b: TimingSettings): boolean {
  return (
    a.unitMs === b.unitMs &&
    a.longHoldThresholdUnits === b.longHoldThresholdUnits &&
    a.letterPauseUnits === b.letterPauseUnits &&
    a.wordPauseUnits === b.wordPauseUnits &&
    a.minimumPressMs === b.minimumPressMs
  );
}

function keyboardConfig(settings: Settings): KeyboardConfig {
  const { primary, dot, dash } = settings.keyboardKeys;
  return { primaryKey: primary, dotKey: dot, dashKey: dash };
}

/**
 * Returns the function that applies one Settings value. It remembers the timing it applied
 * last, so only a real timing change reaches the session, and a unit change starts the
 * learned timing again from the new unit (Requirement 10.7).
 */
export function createSettingsApplier(targets: SettingsTargets): (next: Settings) => void {
  let appliedTiming: TimingSettings | null = null;

  function applyTiming(next: Settings): void {
    const previous = appliedTiming;
    targets.session.setAdaptiveEnabled(next.adaptiveEnabled);
    if (previous !== null && sameTiming(previous, next.timing)) return;
    appliedTiming = next.timing;
    targets.session.setTimingConfig(timingConfigOf(next.timing));
    if (previous !== null && previous.unitMs !== next.timing.unitMs) {
      targets.session.resetAdaptiveAll();
    }
  }

  return (next) => {
    targets.hub.setEnabledSources(new Set<SwitchSource>(next.enabledSources));
    targets.hub.setSwitchingMode(next.keyingMode);
    targets.hub.setKeyboardConfig(keyboardConfig(next));
    applyTiming(next);
    targets.speaker.setVoiceURI(next.voiceURI);
    targets.speaker.setVoiceOptions({ rate: next.voiceRate, pitch: next.voicePitch });
    targets.sound.setMode(next.soundMode);
    targets.sound.setVolume(next.volume);
    targets.haptics.setEnabled(next.vibration);
  };
}
