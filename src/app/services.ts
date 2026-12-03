/**
 * Builds the browser services once: the switch hub, speaker, sound service and settings.
 * The App shell owns them; screens receive them as dependencies.
 */

import { createBrowserEnvironment, createSwitchHub } from "../input";
import type { Clock, Scheduler, SwitchHub } from "../input";
import type { WallClock } from "../ui/compose/compose-controller";
import { createSuggestionService } from "../ui/compose/suggestion-service";
import type { SuggestionService } from "../ui/compose/suggestion-service";
import { BLOCKLIST, BUILT_IN_SHORTHAND, loadWordListText } from "../data";
import { createBrowserAudioContext, createSoundService, createSpeaker } from "../speech";
import type { SoundService, Speaker, SpeechSynthesisLike } from "../speech";
import { createComposeSettingsStore, createVocabularyStore } from "../state";
import type { ComposeSettingsStore, VocabularyStore } from "../state";

export interface AppServices {
  readonly hub: SwitchHub;
  readonly clock: Clock;
  readonly wallClock: WallClock;
  readonly scheduler: Scheduler;
  readonly speaker: Speaker;
  readonly sound: SoundService;
  readonly settings: ComposeSettingsStore;
  readonly vocabulary: VocabularyStore;
  readonly suggestions: SuggestionService;
}

let services: AppServices | null = null;

export function getServices(): AppServices {
  if (services) return services;
  const env = createBrowserEnvironment();
  const synth: SpeechSynthesisLike | null =
    typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  // Learned words stay on this device. The store falls back to memory if storage is unavailable.
  const vocabulary = createVocabularyStore();
  const created: AppServices = {
    hub: createSwitchHub(env),
    clock: env.clock,
    wallClock: { now: () => Date.now() },
    scheduler: env.scheduler,
    speaker: createSpeaker(synth),
    sound: createSoundService(createBrowserAudioContext),
    settings: createComposeSettingsStore(),
    vocabulary,
    suggestions: createSuggestionService({
      vocabulary,
      builtInShorthand: BUILT_IN_SHORTHAND,
      blocklist: BLOCKLIST,
      loadWordList: loadWordListText,
      scheduler: env.scheduler,
    }),
  };
  services = created;
  return created;
}
