import { describe, expect, it } from "vitest";
import { createDemoTimeline, createTimeline, EMPTY_FRAME } from "./demo-timeline";
import { describeSceneProperties } from "./scene-test-helpers";

const demo = createDemoTimeline();

describeSceneProperties("The Welcome demonstration", demo);

describe("the Welcome demonstration, as the operator sees it", () => {
  it("starts empty and ends with four dots, H, two dots, I and the line said", () => {
    expect(demo.frameAt(0)).toEqual(EMPTY_FRAME);
    expect(demo.completedFrame.tape.map((group) => group.elements.length)).toEqual([4, 2]);
    expect(demo.completedFrame.tape.map((group) => group.letter)).toEqual(["H", "I"]);
    expect(demo.completedFrame.message).toBe("Hi");
    expect(demo.completedFrame.spokenLine).toBe("Hi");
  });

  it("shows H alone before the second word and says nothing until both letters are in", () => {
    const frames = Array.from({ length: demo.periodMs }, (_, t) => demo.frameAt(t));
    const withH = frames.filter((frame) => frame.message === "H");
    expect(withH.length).toBeGreaterThan(0);
    expect(withH.every((frame) => frame.spokenLine === null)).toBe(true);
  });

  it("rests for at least two seconds before it loops", () => {
    expect(demo.periodMs - demo.playMs).toBeGreaterThanOrEqual(2000);
  });
});

describe("a timeline", () => {
  it("needs a keyframe at 0 and a period after its last keyframe", () => {
    expect(() => createTimeline([], 1000)).toThrow();
    expect(() => createTimeline([{ atMs: 5, frame: EMPTY_FRAME }], 1000)).toThrow();
    expect(() => createTimeline([{ atMs: 0, frame: EMPTY_FRAME }], 0)).toThrow();
  });
});
