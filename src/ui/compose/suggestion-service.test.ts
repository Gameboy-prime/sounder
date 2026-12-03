import { describe, expect, it, vi } from "vitest";
import { computeSuggestions } from "../../compose";
import { BLOCKLIST } from "../../data";
import { createVocabularyStore } from "../../state";
import { createSuggestionService, WORD_INDEX_STEP } from "./suggestion-service";
import { createFakeScheduler, memoryStorage } from "./test-helpers";

const SHORTHAND: readonly (readonly [string, string])[] = [
  ["wtr", "water"],
  ["ty", "thank you"],
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(loader?: () => Promise<string>) {
  const scheduler = createFakeScheduler();
  const vocabulary = createVocabularyStore(memoryStorage());
  const pending = deferred<string>();
  const loadWordList = vi.fn(loader ?? (() => pending.promise));
  const engine = vi.fn(computeSuggestions);
  const service = createSuggestionService({
    vocabulary,
    builtInShorthand: SHORTHAND,
    blocklist: ["bad"],
    loadWordList,
    scheduler,
    computeSuggestions: engine,
  });
  return { scheduler, vocabulary, pending, loadWordList, engine, service };
}

describe("suggestion service", () => {
  it("offers expansions before the word list loads", () => {
    const { service } = setup();
    expect(service.status()).toBe("idle");
    expect(service.compute("Wtr")).toEqual([
      { kind: "expansion", text: "water", trigger: "Wtr", source: "shorthand" },
    ]);
  });

  it("offers learned words only while loading, then list words when ready", async () => {
    const { service, pending, scheduler } = setup();
    service.learn("Wander off.");
    service.load();
    expect(service.status()).toBe("loading");
    expect(service.compute("Wa").map((s) => s.text)).toEqual(["wander"]);
    pending.resolve(["water", "want", "bad", "badge"].join("\n"));
    await flush();
    scheduler.runFrame();
    // The build is done, but "ready" waits for its own frame.
    expect(service.status()).toBe("loading");
    scheduler.runFrame();
    expect(service.status()).toBe("ready");
    // One spoken use of a word absent from the list does not push out the most common words.
    expect(service.compute("Wa").map((s) => s.text)).toEqual(["water", "want", "wander"]);
    expect(service.compute("Ba").map((s) => s.text)).toEqual(["badge"]);
  });

  it("a rejecting loader gives failed and keeps shorthand", async () => {
    const { service } = setup(() => Promise.reject(new Error("offline")));
    const seen: string[] = [];
    service.subscribe(() => seen.push(service.status()));
    service.load();
    await flush();
    expect(service.status()).toBe("failed");
    expect(seen).toEqual(["loading", "failed"]);
    expect(service.compute("Ty").map((s) => s.text)).toEqual(["thank you"]);
  });

  it("a throwing builder (corrupt chunk) gives failed", async () => {
    const { service, scheduler } = setup(() => Promise.resolve(undefined as unknown as string));
    service.load();
    await flush();
    scheduler.runFrame();
    expect(service.status()).toBe("failed");
    expect(service.compute("Wtr")[0]?.text).toBe("water");
  });

  it("calls the loader once across many load() calls", async () => {
    const { service, loadWordList, pending, scheduler } = setup();
    service.load();
    service.load();
    pending.resolve("water");
    await flush();
    scheduler.runFrame();
    scheduler.runFrame();
    service.load();
    expect(loadWordList).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe("ready");
  });

  it("builds at most WORD_INDEX_STEP words per frame", async () => {
    const words = Array.from(
      { length: WORD_INDEX_STEP * 2 + 500 },
      (_, i) =>
        `w${"abcdefghij"[i % 10]}${i.toString(36).replace(/[0-9]/g, (d) => "klmnopqrst"[Number(d)] ?? "")}`,
    );
    const { service, pending, scheduler } = setup();
    service.load();
    pending.resolve(words.join("\n"));
    await flush();
    let frames = 0;
    while (service.status() === "loading" && frames < 10) {
      scheduler.runFrame();
      frames++;
    }
    expect(service.status()).toBe("ready");
    // Three build frames, then one frame that only switches to "ready".
    expect(frames).toBe(4);
  });

  it("memo hits do not call the engine, and learning or clearing changes the result", () => {
    const { service, engine } = setup();
    service.compute("Ne");
    service.compute("Ne");
    expect(engine).toHaveBeenCalledTimes(1);
    expect(service.compute("Ne")).toEqual([]);
    service.learn("Need help");
    expect(service.compute("Ne").map((s) => s.text)).toEqual(["need"]);
    expect(engine).toHaveBeenCalledTimes(2);
    service.clearLearned();
    expect(service.compute("Ne")).toEqual([]);
    expect(engine).toHaveBeenCalledTimes(3);
  });
});

// Follow-up (item 5): the Blocklist filters only the bundled word list. A word the operator
// has spoken is theirs and is offered like any other learned word (Requirements 9.5 and 9.8).
describe("suggestion service with the real blocklist", () => {
  const word = BLOCKLIST.find((w) => /^[a-z']+$/.test(w) && w.length >= 4) as string;
  const prefix = word.slice(0, 2);

  function realSetup() {
    const scheduler = createFakeScheduler();
    const vocabulary = createVocabularyStore(memoryStorage());
    const service = createSuggestionService({
      vocabulary,
      builtInShorthand: [],
      blocklist: BLOCKLIST,
      // The word-list text contains the Blocklist word; the index must drop it.
      loadWordList: () => Promise.resolve([word, "zebra"].join("\n")),
      scheduler,
    });
    return { scheduler, service };
  }

  async function ready(setup: ReturnType<typeof realSetup>) {
    setup.service.load();
    await flush();
    for (let i = 0; i < 5 && setup.service.status() !== "ready"; i++) setup.scheduler.runFrame();
    expect(setup.service.status()).toBe("ready");
  }

  it("picks a Blocklist entry of Word_Characters", () => {
    expect(word).toMatch(/^[a-z']+$/);
    expect(BLOCKLIST).toContain(word);
  });

  it("does not offer a Blocklist word that is only in the word list", async () => {
    const setup = realSetup();
    await ready(setup);
    const message = prefix[0]?.toUpperCase() + prefix.slice(1);
    expect(setup.service.compute(message).map((s) => s.text)).not.toContain(word);
    expect(setup.service.compute(message)).toEqual([]);
    // The index itself is live: an allowed list word is offered.
    expect(setup.service.compute("Ze").map((s) => s.text)).toEqual(["zebra"]);
  });

  it("offers a Blocklist word once the operator has spoken it", async () => {
    const setup = realSetup();
    await ready(setup);
    setup.service.learn(`I said ${word} today.`);
    const message = prefix[0]?.toUpperCase() + prefix.slice(1);
    expect(setup.service.compute(message).map((s) => s.text)).toContain(word);
  });
});
