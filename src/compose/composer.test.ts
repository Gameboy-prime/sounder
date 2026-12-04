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

const char = (value: string, timestamp = 0): ComposerInput => ({
  type: "character",
  value,
  timestamp,
});
const cmd = (
  value: Extract<ComposerInput, { type: "command" }>["value"],
  timestamp = 0,
): ComposerInput => ({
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

  it("marks a word space on the tape only when the space was added", () => {
    const { state } = apply(initialComposerState(), space, char("A"), space, space, char("B"));
    expect(state.tape.map((entry) => entry.kind)).toEqual(["letter", "space", "letter"]);
  });

  it("delete-word removes the last word and the spaces after it", () => {
    let s = apply(
      initialComposerState(),
      char("A"),
      char("B"),
      space,
      char("C"),
      char("D"),
      space,
    ).state;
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

  it("speaking nothing changes nothing but the tape, and reports it", () => {
    const start = initialComposerState();
    const r = apply(start, cmd("cmd:speak", 5));
    expect(r.state).toEqual({
      ...start,
      tape: [{ kind: "command", command: "cmd:speak", timestamp: 5 }],
    });
    expect(r.events).toEqual([{ type: "nothing-to-say" }]);
  });

  it("speaking nothing from the menu changes nothing", () => {
    const start = initialComposerState();
    const r = apply(start, { type: "menu-command", command: "cmd:speak", timestamp: 5 });
    expect(r.state).toEqual(start);
  });

  it("clear keeps the log", () => {
    const spoken = apply(initialComposerState(), char("A"), cmd("cmd:speak", 1), char("B")).state;
    const cleared = apply(spoken, {
      type: "menu-command",
      command: "clear-confirmed",
      timestamp: 2,
    }).state;
    expect(cleared.message).toBe("");
    expect(cleared.log).toEqual(spoken.log);
  });

  it("alarm reports an event and names itself on the tape, nothing else", () => {
    const start = apply(initialComposerState(), char("A")).state;
    const r = apply(start, cmd("cmd:alarm", 7));
    expect(r.state).toEqual({
      ...start,
      tape: [...start.tape, { kind: "command", command: "cmd:alarm", timestamp: 7 }],
    });
    expect(r.events).toEqual([{ type: "alarm-requested" }]);
  });

  it("a command chosen from the menu leaves no mark on the tape", () => {
    const start = apply(initialComposerState(), char("A")).state;
    const r = apply(start, { type: "menu-command", command: "cmd:space", timestamp: 7 });
    expect(r.state.tape).toEqual(start.tape);
  });

  it("rejected is struck on the tape and leaves the message alone", () => {
    const r = apply(initialComposerState(), {
      type: "rejected",
      sequence: ["dot", "dot"],
      timestamp: 9,
    });
    expect(r.state.message).toBe("");
    expect(r.state.tape).toEqual([{ kind: "rejected", sequence: ["dot", "dot"], timestamp: 9 }]);
  });

  it("long hold changes nothing", () => {
    const start = initialComposerState();
    expect(apply(start, { type: "long-hold", timestamp: 1 }).state).toEqual(start);
  });

  describe("accepting a suggestion", () => {
    const accept = (text: string): ComposerInput => ({
      type: "accept-suggestion",
      text,
      timestamp: 0,
    });
    const keyed = (text: string) =>
      apply(initialComposerState(), ...[...text].map((ch) => (ch === " " ? space : char(ch))));

    it('"wtr" at the start accepted as "water" gives "Water "', () => {
      const start = keyed("WTR");
      expect(start.state.message).toBe("Wtr");
      expect(apply(start.state, accept("water")).state.message).toBe("Water ");
    });

    it('"u" mid-sentence accepted as "you" gives "I need you "', () => {
      expect(apply(keyed("I NEED U").state, accept("you")).state.message).toBe("I need you ");
    });

    it('"ok" mid-sentence accepted as "okay" gives "It is okay "', () => {
      expect(apply(keyed("IT IS OK").state, accept("okay")).state.message).toBe("It is okay ");
    });

    it("leaves the log and tape unchanged and emits nothing", () => {
      const start = keyed("WA").state;
      const r = apply(start, accept("water"));
      expect(r.state.log).toBe(start.log);
      expect(r.state.tape).toBe(start.tape);
      expect(r.events).toEqual([]);
    });

    it("a blocklisted word keyed as characters is kept, displayed, spoken and logged", () => {
      const r = apply(keyed("NO SHIT").state, cmd("cmd:speak", 5));
      expect(r.events).toEqual([{ type: "spoken", text: "No shit" }]);
      expect(r.state.log.map((e) => e.text)).toEqual(["No shit"]);
      expect(keyed("SHIT").state.message).toBe("Shit");
    });

    const acceptFinished = (text: string): ComposerInput => ({
      type: "accept-suggestion",
      text,
      replaces: "finished-word",
      timestamp: 0,
    });

    it('"Wtr " accepted as a finished-word "water" gives "Water "', () => {
      const start = keyed("WTR ");
      expect(start.state.message).toBe("Wtr ");
      expect(apply(start.state, acceptFinished("water")).state.message).toBe("Water ");
    });

    it('"I need wtr " accepted as a finished-word "water" gives "I need water "', () => {
      expect(apply(keyed("I NEED WTR ").state, acceptFinished("water")).state.message).toBe(
        "I need water ",
      );
    });

    it('a finished-word accept on "Wtr" (no trailing space) behaves like a token accept', () => {
      expect(apply(keyed("WTR").state, acceptFinished("water")).state.message).toBe("Water ");
    });
  });

  describe("pronoun I", () => {
    it.each([
      ["i am", "I am"],
      ["yes i'm here", "Yes I'm here"],
      ["it", "It"],
      ["hi", "Hi"],
      ["this is it", "This is it"],
      ["ok i'll go", "Ok I'll go"],
      ["i've", "I've"],
      ["i'd", "I'd"],
      ["who? i!", "Who? I!"],
      ["ok ill", "Ok ill"],
      ["ok pi", "Ok pi"],
      ["ok i'x", "Ok i'x"],
    ])("sentenceCase(%j) is %j", (input, expected) => {
      expect(sentenceCase(input)).toBe(expected);
    });

    it('keying "OK I" gives "Ok I", then "T" gives "Ok it", then delete gives "Ok I" again', () => {
      let s = apply(initialComposerState(), char("O"), char("K"), space, char("I")).state;
      expect(s.message).toBe("Ok I");
      s = apply(s, char("T")).state;
      expect(s.message).toBe("Ok it");
      s = apply(s, cmd("cmd:delete-char")).state;
      expect(s.message).toBe("Ok I");
    });

    it('accepting the suggestion "i" after "ok " gives "Ok I "', () => {
      const start = apply(initialComposerState(), char("O"), char("K"), space).state;
      expect(start.message).toBe("Ok ");
      const r = apply(start, { type: "accept-suggestion", text: "i", timestamp: 0 });
      expect(r.state.message).toBe("Ok I ");
    });
  });
});

describe("composer log-phrase", () => {
  const logPhrase = (text: string, timestamp = 5): ComposerInput => ({
    type: "log-phrase",
    text,
    timestamp,
  });

  it("appends the trimmed phrase with the wall-clock time and leaves the message and tape alone", () => {
    const start = apply(initialComposerState(), char("H"), char("I")).state;
    const result = composerReduce(start, logPhrase("  Thank you "), 1_700_000_000_000);
    expect(result.state.message).toBe("Hi");
    expect(result.state.tape).toBe(start.tape);
    expect(result.state.log).toEqual([
      { text: "Thank you", timestamp: 5, spokenAt: 1_700_000_000_000 },
    ]);
    expect(result.events).toEqual([{ type: "phrase-spoken", text: "Thank you" }]);
  });

  it("keeps earlier log entries and appends after them", () => {
    const spoken = apply(initialComposerState(), char("H"), char("I"), cmd("cmd:speak", 3)).state;
    const result = composerReduce(spoken, logPhrase("Yes", 9), 42);
    expect(result.state.log.map((e) => e.text)).toEqual(["Hi", "Yes"]);
    expect(result.state.log[1]).toEqual({ text: "Yes", timestamp: 9, spokenAt: 42 });
  });

  it("never emits a spoken event, so nothing teaches the vocabulary from it", () => {
    const result = composerReduce(initialComposerState(), logPhrase("I need help"), 1);
    expect(result.events.some((e) => e.type === "spoken")).toBe(false);
  });

  it("changes nothing for empty or whitespace-only text", () => {
    const start = apply(initialComposerState(), char("A")).state;
    for (const text of ["", " ", "\t\n "]) {
      const result = composerReduce(start, logPhrase(text), 1);
      expect(result.state).toBe(start);
      expect(result.events).toEqual([]);
    }
  });

  it("uses the input timestamp for spokenAt when none is supplied", () => {
    const result = composerReduce(initialComposerState(), logPhrase("No", 77));
    expect(result.state.log[0]?.spokenAt).toBe(77);
  });
});
