import { describe, expect, it } from "vitest";
import {
  READY_OFFLINE_TEXT,
  UPDATE_READY_TEXT,
  initialPwaNotesState,
  pwaNotesReduce,
} from "./pwa-notes";
import type { PwaNotesEvent, PwaNotesState } from "./pwa-notes";

function run(events: readonly PwaNotesEvent[], start: PwaNotesState = initialPwaNotesState()) {
  let state = start;
  const effects: string[] = [];
  for (const event of events) {
    const result = pwaNotesReduce(state, event);
    state = result.state;
    effects.push(...result.effects);
  }
  return { state, effects };
}

const ready = (seenStored = false): PwaNotesEvent => ({ type: "offline-ready", seenStored });
const down: PwaNotesEvent = { type: "switch-down" };
const up: PwaNotesEvent = { type: "switch-up" };
const refresh: PwaNotesEvent = { type: "need-refresh" };
const apply = (alarmActive = false): PwaNotesEvent => ({ type: "apply-requested", alarmActive });

describe("pwaNotesReduce", () => {
  it("starts hidden with nothing waiting", () => {
    expect(initialPwaNotesState()).toEqual({
      readyNote: "hidden",
      pressSinceShown: false,
      shownThisLoad: false,
      updateWaiting: false,
      applying: false,
      announcement: null,
    });
  });

  it("offline-ready with no stored flag shows the note, announces it and stores the flag", () => {
    const { state, effects } = run([ready()]);
    expect(state.readyNote).toBe("shown");
    expect(state.shownThisLoad).toBe(true);
    expect(state.announcement).toEqual({ id: 1, text: READY_OFFLINE_TEXT });
    expect(effects).toEqual(["store-seen"]);
  });

  it("offline-ready with the flag stored changes nothing", () => {
    const start = initialPwaNotesState();
    const result = pwaNotesReduce(start, ready(true));
    expect(result.state).toBe(start);
    expect(result.effects).toEqual([]);
  });

  it("a second offline-ready in the same load does not show the note again", () => {
    const { state, effects } = run([ready(), down, up, ready()]);
    expect(state.readyNote).toBe("hidden");
    expect(effects).toEqual(["store-seen"]);
  });

  it("the release of the next press hides the note", () => {
    const shown = run([ready()]).state;
    const afterDown = pwaNotesReduce(shown, down).state;
    expect(afterDown.readyNote).toBe("shown");
    expect(afterDown.pressSinceShown).toBe(true);
    expect(pwaNotesReduce(afterDown, up).state.readyNote).toBe("hidden");
  });

  it("a press already down when the note appears does not hide it on release (D5)", () => {
    const { state } = run([down, ready(), up]);
    expect(state.readyNote).toBe("shown");
    expect(run([down, up], state).state.readyNote).toBe("hidden");
  });

  it("switch events with the note hidden change nothing", () => {
    const start = initialPwaNotesState();
    expect(pwaNotesReduce(start, down).state).toBe(start);
    expect(pwaNotesReduce(start, up).state).toBe(start);
  });

  it("need-refresh marks an update waiting and announces it once", () => {
    const first = run([refresh]).state;
    expect(first.updateWaiting).toBe(true);
    expect(first.announcement).toEqual({ id: 1, text: UPDATE_READY_TEXT });
    const second = pwaNotesReduce(first, refresh);
    expect(second.state).toBe(first);
  });

  it("announcement ids increase by one", () => {
    const { state } = run([ready(), refresh]);
    expect(state.announcement).toEqual({ id: 2, text: UPDATE_READY_TEXT });
  });

  it("apply-requested with an update waiting and the Alarm idle applies it once", () => {
    const { state, effects } = run([refresh, apply(), apply()]);
    expect(state.applying).toBe(true);
    expect(effects).toEqual(["apply-update"]);
  });

  it("apply-requested with no update waiting does nothing", () => {
    expect(run([apply()]).effects).toEqual([]);
  });

  it("apply-requested with the Alarm active does nothing", () => {
    const { state, effects } = run([refresh, apply(true)]);
    expect(state.applying).toBe(false);
    expect(effects).toEqual([]);
  });
});
