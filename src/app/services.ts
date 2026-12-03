/**
 * Builds the browser services once: the switch hub, speaker, sound service and settings.
 * The App shell owns them; screens receive them as dependencies.
 */

import { createBrowserEnvironment, createSwitchHub } from "../input";
import type { Clock, Scheduler, SwitchHub } from "../input";
import type { WallClock } from "../ui/compose/compose-controller";
import { createBrowserAudioContext, createSoundService, createSpeaker } from "../speech";
import type { SoundService, Speaker, SpeechSynthesisLike } from "../speech";
import { createComposeSettingsStore } from "../state";
import type { ComposeSettingsStore } from "../state";

export interface AppServices {
  readonly hub: SwitchHub;
  readonly clock: Clock;
  readonly wallClock: WallClock;
  readonly scheduler: Scheduler;
  readonly speaker: Speaker;
  readonly sound: SoundService;
  readonly settings: ComposeSettingsStore;
}

let services: AppServices | null = null;

export function getServices(): AppServices {
  if (services) return services;
  const env = createBrowserEnvironment();
  const synth: SpeechSynthesisLike | null =
    typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  const created: AppServices = {
    hub: createSwitchHub(env),
    clock: env.clock,
    wallClock: { now: () => Date.now() },
    scheduler: env.scheduler,
    speaker: createSpeaker(synth),
    sound: createSoundService(createBrowserAudioContext),
    settings: createComposeSettingsStore(),
  };
  services = created;
  return created;
}
