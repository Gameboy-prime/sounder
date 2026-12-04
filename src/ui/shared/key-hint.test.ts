import { describe, expect, it } from "vitest";
import { COMPOSE_ZONE_NAMES } from "./hold-meter";
import { keyHint } from "./key-hint";

describe("keyHint", () => {
  it("names the three gestures on Compose the way the hold meter names its zones", () => {
    expect(keyHint(COMPOSE_ZONE_NAMES)).toBe("Tap: dot · Hold: dash · Hold longer: menu");
  });

  it("names the gestures of a list screen in the same pattern", () => {
    expect(keyHint({ dot: "Next", dash: "Choose", menu: "Back" })).toBe(
      "Tap: next · Hold: choose · Hold longer: back",
    );
  });

  it("names the gestures of a number editor in the same pattern", () => {
    expect(keyHint({ dot: "Step", dash: "Confirm", menu: "Cancel" })).toBe(
      "Tap: step · Hold: confirm · Hold longer: cancel",
    );
  });
});
