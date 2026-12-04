import { describe, expect, it } from "vitest";
import { createSession } from "../../compose";
import type { EventTarget_ } from "../../input";
import { createSettingsStore } from "../../state";
import { memoryStorage } from "../../state/test-helpers";
import { createFakeClock } from "../shared/test-helpers";
import { createSettingsChecks } from "./settings-checks";
import { INITIAL_SETTINGS_VIEW } from "./settings-views";
import type { SettingsView } from "./settings-views";

const KEY_CAPTURE: SettingsView = {
  kind: "key-capture",
  at: { group: "input", row: { kind: "key", id: "primary" } },
  row: "primary",
  refusal: null,
  index: 0,
};

function rig() {
  let holds = 0;
  const checks = createSettingsChecks({
    keys: { addEventListener: () => {}, removeEventListener: () => {} } satisfies EventTarget_,
    clock: createFakeClock(0),
    switches: { setEnabledSources: () => {} },
    settings: createSettingsStore(memoryStorage()),
    session: createSession(),
    strayKeys: {
      suspend() {
        holds += 1;
        return () => {
          holds -= 1;
        };
      },
    },
  });
  return { checks, holds: () => holds };
}

describe("the stray-key notice while Settings asks for a key", () => {
  it("is held back while a key is being chosen, and let go when the step ends", () => {
    const { checks, holds } = rig();
    checks.follow(INITIAL_SETTINGS_VIEW, KEY_CAPTURE);
    expect(holds()).toBe(1);
    checks.follow(KEY_CAPTURE, INITIAL_SETTINGS_VIEW);
    expect(holds()).toBe(0);
  });

  it("holds once however many views read keys, and lets go when the screen is left", () => {
    const { checks, holds } = rig();
    checks.follow(INITIAL_SETTINGS_VIEW, KEY_CAPTURE);
    checks.follow(KEY_CAPTURE, KEY_CAPTURE);
    expect(holds()).toBe(1);
    checks.leave(KEY_CAPTURE);
    expect(holds()).toBe(0);
  });
});
