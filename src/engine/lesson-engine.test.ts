import { describe, expect, it } from "vitest";
import { buildTargets, lessonReduce, startGuide, startLesson } from "./lesson-engine";
import type { LessonState } from "./lesson-engine";

const lessonOne = () => startLesson(1, buildTargets(["E", "T"], ["tee"]));

function keyAll(state: LessonState, letters: string): LessonState {
  let next = state;
  for (const value of letters) next = lessonReduce(next, { type: "letter", value }).state;
  return next;
}

describe("Lesson engine", () => {
  it("keeps the same target after a wrong letter and asks for the path to be lit again", () => {
    const result = lessonReduce(lessonOne(), { type: "letter", value: "A" });
    expect(result.state.position).toBe(0);
    expect(result.effects).toEqual([{ type: "relight", committed: "A" }]);
  });

  it("finishes after the last letter of the last practice word", () => {
    const state = keyAll(lessonOne(), "ETTE");
    const last = lessonReduce(state, { type: "letter", value: "E" });
    expect(last.state.finished).toBe(true);
    expect(last.effects).toContainEqual({ type: "finished" });
  });

  it("resumes at a saved position", () => {
    expect(startLesson(1, buildTargets(["E", "T"], ["tee"]), 3).position).toBe(3);
  });

  it("starts a saved position that lies outside the lesson from the first letter", () => {
    expect(startLesson(1, buildTargets(["E", "T"], []), 9).position).toBe(0);
  });

  it("starts a finished lesson again from its first letter", () => {
    const finished = keyAll(lessonOne(), "ETTEE");
    const again = lessonReduce(finished, { type: "restart" }).state;
    expect(again.position).toBe(0);
    expect(again.finished).toBe(false);
  });

  it("in the Guide, a dot is not a dash: the dash step stays until a dash is made", () => {
    const atDash = lessonReduce(startGuide(["E"]), { type: "element", value: "dot" }).state;
    const wrong = lessonReduce(atDash, { type: "element", value: "dot" });
    expect(wrong.state.position).toBe(1);
    const right = lessonReduce(atDash, { type: "element", value: "dash" });
    expect(right.state.position).toBe(2);
  });
});
