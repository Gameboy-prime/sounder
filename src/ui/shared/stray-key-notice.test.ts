import { describe, expect, it } from "vitest";
import type { EventTarget_, SwitchEvent } from "../../input";
import { createStrayKeyNotice } from "./stray-key-notice";

function createRig(options: { keyboardEnabled?: boolean } = {}) {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const target: EventTarget_ = {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
  };
  const sinks = new Set<(event: SwitchEvent) => void>();
  const hub = {
    subscribe(sink: (event: SwitchEvent) => void) {
      sinks.add(sink);
      return () => void sinks.delete(sink);
    },
    getEnabledSources: () =>
      new Set<"keyboard" | "pointer">(
        options.keyboardEnabled === false ? ["pointer"] : ["keyboard"],
      ),
  };
  const notice = createStrayKeyNotice({
    target,
    hub,
    listensTo: () => ["Space"],
    message: (keys) => `Listens to ${keys.join(",")} only.`,
  });
  notice.start();
  let changes = 0;
  notice.subscribe(() => (changes += 1));
  return {
    notice,
    changes: () => changes,
    keydown(code: string, key: string, extra: Record<string, unknown> = {}) {
      for (const listener of [...(listeners.get("keydown") ?? [])])
        listener({ code, key, ...extra });
    },
    realPress(type: "down" | "up" = "down") {
      for (const sink of [...sinks]) {
        sink({ type, switchId: "primary", source: "keyboard", timestamp: 0 });
      }
    },
    sinkCount: () => sinks.size,
    listenerCount: () =>
      (listeners.get("keydown")?.size ?? 0) + (listeners.get("keyup")?.size ?? 0),
  };
}

describe("the stray-key notice", () => {
  it("shows once for Enter and for a letter", () => {
    for (const [code, key] of [
      ["Enter", "Enter"],
      ["KeyA", "a"],
      ["Backspace", "Backspace"],
    ] as const) {
      const rig = createRig();
      rig.keydown(code, key);
      expect(rig.notice.getSnapshot()?.text).toBe("Listens to Space only.");
    }
  });

  it("stays quiet for Tab, Shift-Tab, modifiers, function keys and Escape", () => {
    const rig = createRig();
    for (const [code, key] of [
      ["Tab", "Tab"],
      ["ShiftLeft", "Shift"],
      ["ControlLeft", "Control"],
      ["F5", "F5"],
      ["Escape", "Escape"],
    ] as const) {
      rig.keydown(code, key);
    }
    rig.keydown("Tab", "Tab", { shiftKey: true });
    expect(rig.notice.getSnapshot()).toBeNull();
    expect(rig.changes()).toBe(0);
  });

  it("is not triggered by the switch key itself", () => {
    const rig = createRig();
    rig.keydown("Space", " ");
    expect(rig.notice.getSnapshot()).toBeNull();
  });

  it("says it once: more stray keys neither change the line nor announce it again", () => {
    const rig = createRig();
    rig.keydown("KeyA", "a");
    const first = rig.notice.getSnapshot();
    rig.keydown("KeyB", "b");
    rig.keydown("Enter", "Enter");
    expect(rig.notice.getSnapshot()).toBe(first);
    expect(rig.changes()).toBe(1);
  });

  it("clears at the next real press, and shows again for a later stray key with a new id", () => {
    const rig = createRig();
    rig.keydown("KeyA", "a");
    const first = rig.notice.getSnapshot();
    rig.realPress("down");
    expect(rig.notice.getSnapshot()).toBeNull();
    rig.keydown("KeyA", "a");
    expect(rig.notice.getSnapshot()?.id).toBe((first?.id ?? 0) + 1);
  });

  it("does not clear on the release of a press, only on a press that begins", () => {
    const rig = createRig();
    rig.keydown("KeyA", "a");
    rig.realPress("up");
    expect(rig.notice.getSnapshot()).not.toBeNull();
  });

  it("never prevents the key, so a helper's own use of it still works", () => {
    const rig = createRig();
    let prevented = false;
    rig.keydown("KeyA", "a", {
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(false);
  });

  it("stays quiet while the keyboard is turned off, since no key is listened to", () => {
    const rig = createRig({ keyboardEnabled: false });
    rig.keydown("KeyA", "a");
    expect(rig.notice.getSnapshot()).toBeNull();
  });

  it("stays quiet while Settings reads keys on purpose, and works again after", () => {
    const rig = createRig();
    const lift = rig.notice.suspend();
    rig.keydown("KeyA", "a");
    expect(rig.notice.getSnapshot()).toBeNull();
    lift();
    lift();
    rig.keydown("KeyA", "a");
    expect(rig.notice.getSnapshot()).not.toBeNull();
  });

  it("removes its listeners and clears when stopped", () => {
    const rig = createRig();
    rig.keydown("KeyA", "a");
    rig.notice.stop();
    expect(rig.notice.getSnapshot()).toBeNull();
    expect(rig.listenerCount()).toBe(0);
    expect(rig.sinkCount()).toBe(0);
  });
});
