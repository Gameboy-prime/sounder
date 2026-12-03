/**
 * Property tests for the phrases navigator (phrases-and-alarm design, Properties 11 to 16).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_PHRASES } from "../../data";
import { PHRASE_LIST_MAX, addRejection, normalisePhrase, parsePhrases } from "../../state";
import type { PhraseList } from "../../state";
import { INITIAL_VIEW, navItems, navReduce, normaliseView } from "./phrases-nav";
import type { NavContext, NavInput, NavResult, PhrasesView } from "./phrases-nav";

const RUNS = { numRuns: 200 };

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const fullList = Array.from({ length: PHRASE_LIST_MAX }, (_, i) => `Phrase ${i + 1}`);

const phraseText: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...DEFAULT_PHRASES),
  fc.string({ minLength: 1, maxLength: 20 }),
  fc.string({ minLength: 100, maxLength: 140 }),
  fc.string({ unit: "grapheme", maxLength: 20 }),
);

/** Valid lists, always including lengths 0, 1, 29 and 30. */
const validList: fc.Arbitrary<PhraseList> = fc.oneof(
  fc.uniqueArray(phraseText, { maxLength: 12 }).map((phrases) => parsePhrases({ phrases })),
  fc.constantFrom<PhraseList>([], ["Yes"], fullList.slice(0, 29), fullList, DEFAULT_PHRASES),
);

/** Messages: empty, blank, a duplicate in another case, new text, over-long text, anything. */
function messageFor(list: PhraseList): fc.Arbitrary<string> {
  const options: fc.Arbitrary<string>[] = [
    fc.constantFrom("", "   ", "Hi", "  I  am   cold ", "x".repeat(121), "y".repeat(120)),
    fc.string({ maxLength: 30 }),
  ];
  if (list.length > 0) {
    options.push(fc.constantFrom(...list).map((p) => ` ${p.toUpperCase()} `));
  }
  return fc.oneof(...options);
}

const context: fc.Arbitrary<NavContext> = validList.chain((phrases) =>
  messageFor(phrases).map((message) => ({ phrases, message })),
);

const input: fc.Arbitrary<NavInput> = fc.constantFrom<NavInput>("next", "choose", "back");
const inputs = fc.array(input, { maxLength: 60 });

/** Any view at all, including out-of-range and non-integer positions. */
const anyIndex = fc.oneof(
  fc.integer({ min: -3, max: 40 }),
  fc.constantFrom(0.5, Number.NaN, Infinity, -Infinity),
);
const anyView: fc.Arbitrary<PhrasesView> = fc.oneof(
  anyIndex.map((index): PhrasesView => ({ kind: "list", index })),
  anyIndex.map((index): PhrasesView => ({ kind: "edit", index })),
  fc
    .tuple(anyIndex, anyIndex)
    .map(([phrase, index]): PhrasesView => ({ kind: "actions", phrase, index })),
  fc
    .tuple(anyIndex, anyIndex)
    .map(([phrase, index]): PhrasesView => ({ kind: "confirm-delete", phrase, index })),
  anyIndex.map((index): PhrasesView => ({ kind: "confirm-restore", index })),
);

/** A valid view for the context: every kind, with an in-range phrase and index. */
function validViewFor(ctx: NavContext): fc.Arbitrary<PhrasesView> {
  const n = ctx.phrases.length;
  const views: fc.Arbitrary<PhrasesView>[] = [
    fc.integer({ min: 0, max: n + 2 }).map((index): PhrasesView => ({ kind: "list", index })),
    fc.integer({ min: 0, max: n + 1 }).map((index): PhrasesView => ({ kind: "edit", index })),
    fc
      .integer({ min: 0, max: 1 })
      .map((index): PhrasesView => ({ kind: "confirm-restore", index })),
  ];
  if (n > 0) {
    views.push(
      fc
        .tuple(fc.integer({ min: 0, max: n - 1 }), fc.integer({ min: 0, max: 2 }))
        .map(([phrase, index]): PhrasesView => ({ kind: "actions", phrase, index })),
      fc
        .tuple(fc.integer({ min: 0, max: n - 1 }), fc.integer({ min: 0, max: 1 }))
        .map(([phrase, index]): PhrasesView => ({ kind: "confirm-delete", phrase, index })),
    );
  }
  return fc.oneof(...views);
}

const contextAndView = context.chain((ctx) => validViewFor(ctx).map((view) => ({ ctx, view })));

interface Step {
  readonly before: PhrasesView;
  readonly ctx: NavContext;
  readonly input: NavInput;
  readonly result: NavResult;
}

/** Runs inputs from `start`, updating the list from each result, as the controller does. */
function run(start: PhrasesView, ctx: NavContext, sequence: readonly NavInput[]): Step[] {
  const steps: Step[] = [];
  let view = start;
  let current = ctx;
  for (const i of sequence) {
    const result = navReduce(view, i, current);
    steps.push({ before: view, ctx: current, input: i, result });
    view = result.view;
    current = { ...current, phrases: result.phrases };
  }
  return steps;
}

function isValidIndex(view: PhrasesView, ctx: NavContext): boolean {
  const length = navItems(view, ctx).length;
  return Number.isInteger(view.index) && view.index >= 0 && view.index < length;
}

/** The expected announcement of a highlighted item, built independently of the navigator. */
function expectedItemText(label: string, reason: string | undefined): string {
  return reason === undefined ? label : `${label}. Unavailable. ${reason}`;
}

// ---------------------------------------------------------------------------

describe("phrases navigator properties", () => {
  // Feature: phrases-and-alarm, Property 11: The highlight is always valid and wraps
  it("Property 11: the highlight is always valid and wraps", () => {
    fc.assert(
      fc.property(
        context,
        fc.oneof(anyView, fc.constant(INITIAL_VIEW)),
        inputs,
        (ctx, start, sequence) => {
          for (const step of run(start, ctx, sequence)) {
            const after = { ...step.ctx, phrases: step.result.phrases };
            expect(isValidIndex(step.result.view, after)).toBe(true);
            if (step.input === "next") {
              const items = navItems(step.result.view, after);
              const item = items[step.result.view.index];
              expect(item).toBeDefined();
              expect(step.result.effects).toEqual([
                { type: "announce", text: expectedItemText(item?.label ?? "", item?.unavailable) },
              ]);
              // The highlight moved to the next item, wrapping after the last.
              const before = normaliseView(step.before, step.ctx);
              expect(step.result.view.index).toBe((before.index + 1) % items.length);
              expect(step.result.view.kind).toBe(before.kind);
            }
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 11: The highlight is always valid and wraps
  it("Property 11: n taps on a view of n items return to the start", () => {
    fc.assert(
      fc.property(contextAndView, ({ ctx, view }) => {
        const n = navItems(view, ctx).length;
        const steps = run(
          view,
          ctx,
          Array.from({ length: n }, () => "next" as const),
        );
        const last = steps.at(-1)?.result.view;
        expect(last).toEqual(normaliseView(view, ctx));
        for (const step of steps) expect(step.result.phrases).toBe(ctx.phrases);
      }),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 12: Each view lists its items in the declared order
  it("Property 12: each view lists its items in the declared order", () => {
    fc.assert(
      fc.property(contextAndView, ({ ctx, view }) => {
        const labels = navItems(view, ctx).map((item) => item.label);
        const phrases = [...ctx.phrases];
        switch (view.kind) {
          case "list":
            expect(labels).toEqual([...phrases, "Add current message", "Edit phrases", "Back"]);
            break;
          case "edit":
            expect(labels).toEqual([...phrases, "Restore defaults", "Back"]);
            break;
          case "actions":
            expect(labels).toEqual(["Move up", "Delete", "Back"]);
            break;
          case "confirm-delete":
            expect(labels).toEqual(["Cancel", "Delete"]);
            break;
          case "confirm-restore":
            expect(labels).toEqual(["Cancel", "Restore defaults"]);
            break;
        }
        const endsWithBack = labels.at(-1) === "Back";
        const startsWithCancel = labels[0] === "Cancel";
        expect(endsWithBack || startsWithCancel).toBe(true);
        // Phrase items in list order, with unique ids.
        const ids = navItems(view, ctx).map((item) => item.id);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 13: Back always leads out, one level at a time
  it("Property 13: back always leads out, one level at a time", () => {
    fc.assert(
      fc.property(contextAndView, ({ ctx, view }) => {
        const n = ctx.phrases.length;
        const result = navReduce(view, "back", ctx);
        expect(result.phrases).toBe(ctx.phrases);
        switch (view.kind) {
          case "confirm-delete":
            expect(result.view).toEqual({ kind: "actions", phrase: view.phrase, index: 1 });
            break;
          case "confirm-restore":
            expect(result.view).toEqual({ kind: "edit", index: n });
            break;
          case "actions":
            expect(result.view).toEqual({ kind: "edit", index: view.phrase });
            break;
          case "edit":
            expect(result.view).toEqual({ kind: "list", index: n + 1 });
            break;
          case "list":
            expect(result.effects).toEqual([{ type: "leave" }]);
            break;
        }
        if (view.kind !== "list")
          expect(result.effects.some((e) => e.type === "leave")).toBe(false);

        // Choosing Back or Cancel does the same as a long hold from that item.
        const items = navItems(view, ctx);
        const backIndex = items.findIndex(
          (item) => item.label === "Back" || item.label === "Cancel",
        );
        const atBack = { ...view, index: backIndex } as PhrasesView;
        const viaItem = navReduce(atBack, "choose", ctx);
        const viaHold = navReduce(atBack, "back", ctx);
        expect(viaItem.view).toEqual(viaHold.view);
        expect(viaItem.phrases).toBe(ctx.phrases);
        expect(viaItem.effects).toEqual(viaHold.effects);
        if (view.kind !== "list") expect(viaHold.view).toEqual(result.view);

        // At most four backs produce leave, and none changes the list.
        const steps = run(view, ctx, ["back", "back", "back", "back"]);
        const leaveAt = steps.findIndex((s) => s.result.effects.some((e) => e.type === "leave"));
        expect(leaveAt).toBeGreaterThanOrEqual(0);
        for (const step of steps) expect(step.result.phrases).toBe(ctx.phrases);
      }),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 14: Only choosing a phrase in the list view speaks
  it("Property 14: only choosing a phrase in the list view speaks", () => {
    fc.assert(
      fc.property(
        context,
        fc.oneof(anyView, fc.constant(INITIAL_VIEW)),
        inputs,
        (ctx, start, sequence) => {
          for (const step of run(start, ctx, sequence)) {
            const before = normaliseView(step.before, step.ctx);
            const speaks = step.result.effects.filter((e) => e.type === "speak");
            const shouldSpeak =
              step.input === "choose" &&
              before.kind === "list" &&
              before.index < step.ctx.phrases.length;
            if (shouldSpeak) {
              expect(speaks).toEqual([{ type: "speak", text: step.ctx.phrases[before.index] }]);
              expect(step.result.effects).toHaveLength(1);
              expect(step.result.view).toEqual(before);
              expect(step.result.phrases).toBe(step.ctx.phrases);
            } else {
              expect(speaks).toEqual([]);
            }
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 15: Choosing an Unavailable_Item changes nothing
  it("Property 15: choosing an Unavailable_Item changes nothing", () => {
    const unavailableCase = fc.oneof(
      // Add current message with a rejection.
      context
        .filter((ctx) => addRejection(ctx.phrases, ctx.message) !== null)
        .map((ctx) => ({ ctx, view: { kind: "list", index: ctx.phrases.length } as PhrasesView })),
      // Move up on the first phrase.
      context
        .filter((ctx) => ctx.phrases.length > 0)
        .map((ctx) => ({ ctx, view: { kind: "actions", phrase: 0, index: 0 } as PhrasesView })),
    );
    fc.assert(
      fc.property(unavailableCase, ({ ctx, view }) => {
        const item = navItems(view, ctx)[view.index];
        expect(item?.unavailable).toBeDefined();
        const result = navReduce(view, "choose", ctx);
        expect(result.view).toEqual(view);
        expect(result.phrases).toBe(ctx.phrases);
        expect(result.effects).toEqual([{ type: "rejected", reason: item?.unavailable }]);
      }),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 15: Choosing an Unavailable_Item changes nothing
  it("Property 15: in any input sequence, choosing a highlighted Unavailable_Item changes nothing", () => {
    fc.assert(
      fc.property(context, inputs, (ctx, sequence) => {
        for (const step of run(INITIAL_VIEW, ctx, sequence)) {
          const before = normaliseView(step.before, step.ctx);
          const item = navItems(before, step.ctx)[before.index];
          if (step.input !== "choose" || item?.unavailable === undefined) continue;
          expect(step.result.view).toEqual(before);
          expect(step.result.phrases).toBe(step.ctx.phrases);
          expect(step.result.effects).toEqual([{ type: "rejected", reason: item.unavailable }]);
        }
      }),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 16: The highlight follows a list change
  it("Property 16: after an add the new last phrase is highlighted", () => {
    fc.assert(
      fc.property(
        context.filter((ctx) => addRejection(ctx.phrases, ctx.message) === null),
        (ctx) => {
          const result = navReduce({ kind: "list", index: ctx.phrases.length }, "choose", ctx);
          expect(result.phrases).toEqual([...ctx.phrases, normalisePhrase(ctx.message)]);
          expect(result.view).toEqual({ kind: "list", index: ctx.phrases.length });
          const items = navItems(result.view, { ...ctx, phrases: result.phrases });
          expect(items[result.view.index]?.label).toBe(normalisePhrase(ctx.message));
        },
      ),
      RUNS,
    );
  });

  // Feature: phrases-and-alarm, Property 16: The highlight follows a list change
  it("Property 16: after a delete the edit view is at the deleted position; after move up the phrase is followed", () => {
    const withPosition = context
      .filter((ctx) => ctx.phrases.length > 0)
      .chain((ctx) => fc.integer({ min: 0, max: ctx.phrases.length - 1 }).map((p) => ({ ctx, p })));
    fc.assert(
      fc.property(withPosition, ({ ctx, p }) => {
        const deleted = navReduce({ kind: "confirm-delete", phrase: p, index: 1 }, "choose", ctx);
        expect(deleted.phrases).toEqual([...ctx.phrases.slice(0, p), ...ctx.phrases.slice(p + 1)]);
        expect(deleted.view).toEqual({ kind: "edit", index: p });
        expect(isValidIndex(deleted.view, { ...ctx, phrases: deleted.phrases })).toBe(true);

        const moved = navReduce({ kind: "actions", phrase: p, index: 0 }, "choose", ctx);
        if (p > 0) {
          expect(moved.view).toEqual({ kind: "actions", phrase: p - 1, index: 0 });
          expect(moved.phrases[p - 1]).toBe(ctx.phrases[p]);
        } else {
          expect(moved.view).toEqual({ kind: "actions", phrase: 0, index: 0 });
          expect(moved.phrases).toBe(ctx.phrases);
        }

        const restored = navReduce({ kind: "confirm-restore", index: 1 }, "choose", ctx);
        expect(restored.phrases).toEqual(DEFAULT_PHRASES);
        expect(restored.view).toEqual({ kind: "edit", index: 0 });
      }),
      RUNS,
    );
  });
});

describe("phrases navigator: shrunk counter-examples", () => {
  // Property 13, first run: { phrases: ["Yes"], message: "y" × 120 }, view list at index 0.
  // The test compared a long hold on "Yes" with choosing Back (index 3); both leave, and each
  // keeps its own highlight. Kept as a regression of what the navigator must do.
  it("Property 13 regression: a long hold and choosing Back both leave the list view, keeping its highlight", () => {
    const ctx: NavContext = { phrases: ["Yes"], message: "y".repeat(120) };
    const hold = navReduce({ kind: "list", index: 0 }, "back", ctx);
    expect(hold).toEqual({
      view: { kind: "list", index: 0 },
      phrases: ctx.phrases,
      effects: [{ type: "leave" }],
    });
    const viaBack = navReduce({ kind: "list", index: 3 }, "choose", ctx);
    expect(viaBack).toEqual({
      view: { kind: "list", index: 3 },
      phrases: ctx.phrases,
      effects: [{ type: "leave" }],
    });
  });
});
