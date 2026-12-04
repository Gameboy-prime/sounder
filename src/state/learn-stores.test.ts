import { describe, expect, it } from "vitest";
import { LEARN_PROGRESS_KEY, serialiseProgress } from "./learn-progress";
import { createLearnProgressStore } from "./learn-progress-store";
import { memoryStorage, throwingStorage } from "./test-helpers";
import { WELCOME_CHOICE_KEY, createWelcomeChoiceStore } from "./welcome-choice-store";

const LENGTHS = new Map([
  [1, 7],
  [2, 12],
]);

describe("learn progress store", () => {
  it("keeps progress in memory and says so when the device cannot save it", () => {
    const store = createLearnProgressStore(LENGTHS, throwingStorage());
    store.savePosition(1, 3);
    expect(store.get().inProgress).toEqual({ lesson: 1, position: 3 });
    expect(store.persistence()).toBe("memory-only");
  });

  it("drops a lesson it does not know and keeps the rest", () => {
    const raw = serialiseProgress({ finished: [1, 9], inProgress: { lesson: 9, position: 0 } });
    const store = createLearnProgressStore(LENGTHS, memoryStorage({ [LEARN_PROGRESS_KEY]: raw }));
    expect(store.get()).toEqual({ finished: [1], inProgress: null });
  });

  it("reads an unknown version as no progress", () => {
    const raw = JSON.stringify({ version: 7, progress: { finished: [1] } });
    const store = createLearnProgressStore(LENGTHS, memoryStorage({ [LEARN_PROGRESS_KEY]: raw }));
    expect(store.get()).toEqual({ finished: [], inProgress: null });
  });

  it("stamps a finished lesson and stops tracking its position", () => {
    const store = createLearnProgressStore(LENGTHS, memoryStorage());
    store.savePosition(2, 5);
    store.markFinished(2);
    expect(store.get()).toEqual({ finished: [2], inProgress: null });
  });
});

describe("welcome choice store", () => {
  it("remembers the choice across page loads and forgets it on reset", () => {
    const storage = memoryStorage();
    createWelcomeChoiceStore(storage).set("learn");
    const store = createWelcomeChoiceStore(storage);
    expect(store.get()).toBe("learn");
    store.clear();
    expect(createWelcomeChoiceStore(storage).get()).toBeNull();
  });

  it("reads a damaged value as no choice", () => {
    const storage = memoryStorage({ [WELCOME_CHOICE_KEY]: '{"version":1,"chosen":"maybe"}' });
    expect(createWelcomeChoiceStore(storage).get()).toBeNull();
  });

  it("keeps the choice for this page when the device cannot save it", () => {
    const store = createWelcomeChoiceStore(throwingStorage());
    store.set("start");
    expect(store.get()).toBe("start");
  });
});
