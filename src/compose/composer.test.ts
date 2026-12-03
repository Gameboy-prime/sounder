import { describe, expect, it } from "vitest";
import { composerReduce, initialComposerState, sentenceCase } from "./composer";
import type { ComposerInput, ComposerState } from "./types";

function apply(state: ComposerState, ...inputs: ComposerInput[]) {
  let current = state;
  const events: unknown[] = [];
  for (const input of inputs) {
    const result = composerReduce(current, input);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

const char = (value: string, timestamp = 0): ComposerInput => ({ type: "character", value, timestamp });
const cmd = (value: Extract<ComposerInput, { type: "command" }>["value"], timestamp = 0): ComposerInput => ({
  type: "command",
  value,
  timestamp,
});
const space: ComposerInput = { type: "space", timestamp: 0 };

describe("composer", () => {
  it("starts empty", () => {
    expect(initialComposerState()).toEqual({ message: "", log: [], tape: [] });
  });

  it("builds Hi from H and I", () => {
    expect(apply(initialComposerState(), char("H"), char("I")).state.message).toBe("Hi");
  });

  it("capitalises after sentence ends", () => {
    const { state } = apply(
      initialComposerState(),
      ...["H", "I", ".", "T", "O"].flatMap((c, i) => (i === 3 ? [space, char(c)] : [char(c)])),
    );
    expect(state.message).toBe("Hi. To");
    expect(sentenceCase("hello? yes! ok")).toBe("Hello? Yes! Ok");
  });

  it("ignores a space at the start and a second space in a row", () => {
    const { state } = apply(initialComposerState(), space, char("A"), space, space, char("B"));
    expect(state.message).toBe("A b");
  });

  it("delete-word removes the last word and the spaces after it", () => {
    let s = apply(initialComposerState(), char("A"), char("B"), space, char("C"), char("D"), space).state;
    expect(s.message).toBe("Ab cd ");
    s = apply(s, cmd("cmd:delete-word")).state;
    expect(s.message).toBe("Ab ");
    s = apply(s, cmd("cmd:delete-word")).state;
    expect(s.message).toBe("");
    expect(apply(s, cmd("cmd:delete-word")).state.message).toBe("");
  });

  it("speak moves the trimmed message to the log with the input timestamp", () => {
    const r = apply(initialComposerState(), char("H"), char("I"), space, cmd("cmd:speak", 42));
    expect(r.state.message).toBe("");
    expect(r.state.log).toEqual([{ text: "Hi", timestamp: 42, spokenAt: 42 }]);
    expect(r.events).toEqual([{ type: "spoken", text: "Hi" }]);
  });

  it("speak stores the supplied wall-clock time and keeps timestamp as the ordering time", () => {
    const withMessage = apply(initialComposerState(), char("H"), char("I")).state;
    const r = composerReduce(withMessage, cmd("cmd:speak", 42), 1_700_000_000_000);
    expect(r.state.log).toEqual([{ text: "Hi", timestamp: 42, spokenAt: 1_700_000_000_000 }]);
  });

  it("speaking nothing changes nothing and reports it", () => {
    const start = initialComposerState();
    const r = apply(start, cmd("cmd:speak", 5));
    expect(r.state).toEqual(start);
    expect(r.events).toEqual([{ type: "nothing-to-say" }]);
  });

  it("clear keeps the log", () => {
    const spoken = apply(initialComposerState(), char("A"), cmd("cmd:speak", 1), char("B")).state;
    const cleared = apply(spoken, { type: "menu-command", command: "clear-confirmed", timestamp: 2 }).state;
    expect(cleared.message).toBe("");
    expect(cleared.log).toEqual(spoken.log);
  });

  it("alarm reports an event and changes nothing else", () => {
    const start = apply(initialComposerState(), char("A")).state;
    const r = apply(start, cmd("cmd:alarm"));
    expect(r.state).toEqual(start);
    expect(r.events).toEqual([{ type: "alarm-requested" }]);
  });

  it("rejected is struck on the tape and leaves the message alone", () => {
    const r = apply(initialComposerState(), { type: "rejected", sequence: ["dot", "dot"], timestamp: 9 });
    expect(r.state.message).toBe("");
    expect(r.state.tape).toEqual([{ kind: "rejected", sequence: ["dot", "dot"], timestamp: 9 }]);
  });

  it("long hold changes nothing", () => {
    const start = initialComposerState();
    expect(apply(start, { type: "long-hold", timestamp: 1 }).state).toEqual(start);
  });
});
