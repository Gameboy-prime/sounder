import type { Page } from "@playwright/test";

/**
 * Installs a fake `speechSynthesis` before the app loads. It records every utterance's
 * text in `window.__spoken` so a test can check what the app asked to be spoken.
 */
export async function installFakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    const voice = {
      voiceURI: "fake-voice",
      name: "Fake voice",
      lang: "en-US",
      default: true,
      localService: true,
    };
    const fake = {
      speak(utterance: { text: string }) {
        spoken.push(utterance.text);
      },
      cancel() {},
      getVoices: () => [voice],
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
    (window as unknown as { __spoken: string[] }).__spoken = spoken;
  });
}

export async function spokenTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => [...((window as unknown as { __spoken?: string[] }).__spoken ?? [])]);
}

/** Removes `speechSynthesis` entirely, as on a browser without it. */
export async function installNoSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true });
    delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
  });
}
