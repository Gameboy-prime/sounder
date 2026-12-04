/**
 * Property tests for the emitter and the announcer: every listener subscribed when an emit
 * begins hears it, whatever the listeners do to the subscriptions meanwhile, and every
 * announcement has a fresh, larger id so a live region repeats a text said twice.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createAnnouncer, createEmitter } from "./emitter";

const RUNS = { numRuns: 200 };

describe("emitter", () => {
  it("Feature: code-health, Property 6: every listener present at the start of an emit hears it", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.nat(7), { maxLength: 8 }),
        fc.integer({ min: 0, max: 1000 }),
        (count, removedByFirst, value) => {
          const emitter = createEmitter<number>();
          const heard: number[] = [];
          const unsubscribers: (() => void)[] = [];
          for (let i = 0; i < count; i++) {
            unsubscribers.push(
              emitter.subscribe((received) => {
                heard.push(i);
                expect(received).toBe(value);
                // The first listener unsubscribes some of the others mid-emit.
                if (i === 0) for (const index of removedByFirst) unsubscribers[index]?.();
              }),
            );
          }
          emitter.emit(value);
          expect(heard).toEqual(Array.from({ length: count }, (_, i) => i));
        },
      ),
      RUNS,
    );
  });

  it("an unsubscribed listener hears nothing more", () => {
    const emitter = createEmitter();
    let calls = 0;
    const off = emitter.subscribe(() => calls++);
    off();
    emitter.emit();
    expect(calls).toBe(0);
  });
});

describe("announcer", () => {
  it("Feature: code-health, Property 6: each announcement has an id one greater than the last", () => {
    fc.assert(
      fc.property(
        fc.option(fc.string()),
        fc.array(fc.string(), { maxLength: 20 }),
        (first, texts) => {
          const announcer = createAnnouncer(first ?? undefined);
          let previous = announcer.current().id;
          for (const text of texts) {
            const next = announcer.announce(text);
            expect(next).toEqual({ id: previous + 1, text });
            expect(announcer.current()).toBe(next);
            previous = next.id;
          }
        },
      ),
      RUNS,
    );
  });

  it("opens with no words at id 0, or with a screen's opening words at id 1", () => {
    expect(createAnnouncer().current()).toEqual({ id: 0, text: "" });
    expect(createAnnouncer("Phrases. Yes").current()).toEqual({ id: 1, text: "Phrases. Yes" });
  });

  it("amending keeps the id, so the joined text is read as one update", () => {
    const announcer = createAnnouncer();
    announcer.announce("Letter R");
    expect(announcer.amend("Letter R. Suggestions: Water")).toEqual({
      id: 1,
      text: "Letter R. Suggestions: Water",
    });
  });
});
