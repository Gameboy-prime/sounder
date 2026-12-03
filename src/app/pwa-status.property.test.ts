// Feature: offline-and-deploy, Property 4: The PWA status does not change how presses are processed
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createOfflineNoteStore } from "../state";
import {
  alarmMenuItems,
  coreMenuItems,
  phrasesMenuItems,
  vocabularyMenuItems,
} from "../ui/compose/menu-registry";
import { createRig } from "../ui/compose/test-helpers";
import type { Rig } from "../ui/compose/test-helpers";
import { createPwaStatus } from "./pwa-status";
import type { PwaStatus } from "./pwa-status";
import { fakeAdapter } from "./test-helpers";

const REGISTRY = [...coreMenuItems, ...vocabularyMenuItems, ...phrasesMenuItems, ...alarmMenuItems];

/** Hold lengths from bounce (under the 30 ms minimum press) through dots, dashes and long holds. */
const holdArb = fc.oneof(
  fc.integer({ min: 0, max: 40 }),
  fc.integer({ min: 41, max: 400 }),
  fc.integer({ min: 401, max: 1600 }),
  fc.integer({ min: 1601, max: 4000 }),
);
const gapArb = fc.oneof(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 300, max: 3000 }));
const pressesArb = fc.array(fc.tuple(holdArb, gapArb), { maxLength: 30 });

/** What the operator can observe of the Compose controller. */
function observe(rig: Rig) {
  const snapshot = rig.controller.getSnapshot();
  return {
    composer: snapshot.composer,
    sequence: snapshot.sequence,
    announcement: snapshot.announcement,
    menu: {
      open: snapshot.menu.open,
      index: snapshot.menu.index,
      confirming: snapshot.menu.confirming,
      labels: snapshot.menu.items.map((item) => item.label),
    },
  };
}

/**
 * The PWA run differs from the plain run only by a PWA status subscribed to the same hub,
 * whose adapter reports offline-ready and need-refresh at a generated step. Both controllers
 * have the same deps, so any difference comes from the status. (Where the Update_Item sits
 * in the menu is Property 5.)
 */
function withStatus(rig: Rig, subscribeFirst: boolean) {
  const fake = fakeAdapter();
  const status: PwaStatus = createPwaStatus({
    adapter: fake.adapter,
    hub: rig.hub,
    seen: createOfflineNoteStore(null),
    isAlarmActive: () => false,
    saveCarryOver: () => {},
  });
  if (subscribeFirst) {
    // Put the status ahead of the controller in the hub's listener order.
    rig.controller.stop();
    status.start();
    rig.controller.start();
  } else status.start();
  return {
    status,
    fire() {
      fake.offlineReady();
      fake.needRefresh();
    },
  };
}

describe("Property 4: the PWA status does not change how presses are processed", () => {
  it("gives the same Composer_State, menu and announcements after every event", () => {
    fc.assert(
      fc.property(pressesArb, fc.nat(), fc.boolean(), (presses, fireAt, subscribeFirst) => {
        const plain = createRig({ menuRegistry: REGISTRY });
        const pwaRig = createRig({ menuRegistry: REGISTRY });
        const pwa = withStatus(pwaRig, subscribeFirst);
        const steps = presses.length * 3;
        const at = steps === 0 ? 0 : fireAt % steps;
        let step = 0;
        let shownSeen = false;

        const both = (action: (rig: Rig) => void) => {
          if (step === at) pwa.fire();
          step++;
          action(plain);
          action(pwaRig);
          expect(observe(pwaRig)).toEqual(observe(plain));
          if (pwa.status.getSnapshot().readyNote === "shown") shownSeen = true;
        };
        const emit = (type: "down" | "up") => (rig: Rig) =>
          rig.hub.emit({
            type,
            switchId: "primary",
            source: "keyboard",
            timestamp: rig.clock.now(),
          });

        for (const [hold, gap] of presses) {
          both(emit("down"));
          both((rig) => {
            rig.clock.set(rig.clock.now() + hold);
            emit("up")(rig);
          });
          both((rig) => rig.settle(gap));
        }
        if (steps === 0) pwa.fire();
        // The status really did run alongside: the note showed right after the callbacks fired.
        expect(shownSeen || steps === 0).toBe(true);
        expect(pwa.status.getSnapshot().updateWaiting).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
