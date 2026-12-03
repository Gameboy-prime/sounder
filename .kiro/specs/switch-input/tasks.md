# Implementation Plan: Switch Input Layer

## Overview

Implement `src/input/`: types, a browser environment factory, the keyboard, pointer and gamepad sources, and the switch hub that merges them into one well-formed stream. Every module takes its clock, scheduler, event targets and gamepad provider as parameters, so each module is tested with fakes on virtual time. The order is types, environment and test fakes, the three sources (each with its example tests and property tests), the hub, the public API, a documentation check, and a final `npm run check`. Every property test is its own task and none is optional. No code outside `src/input/` changes, apart from README if its content is out of date.

## Tasks

- [x] 1. Types
  - [x] 1.1 Replace `src/input/types.ts`
    - Define `SwitchId`, `SwitchSource`, `ReleaseCause`, `SwitchEvent` (`type`, `switchId`, `source`, `timestamp`), `Sink`, `Clock`, `Scheduler`, `EventTarget_` (with a comment explaining the underscore), `DocumentTarget`, `GamepadButtonSnapshot`, `GamepadSnapshot`, `GamepadProvider`, `KeyboardConfig`, `GamepadConfig`, `SwitchingMode`.
    - Export `defaultKeyboardConfig` (`Space`, `KeyF`, `KeyJ`) and `defaultGamepadConfig` (`{}`).
    - Remove the old `kind`-based shape and every export named `SwitchEventKind`. JSDoc each type with its meaning and defaults.
    - _Requirements: 1.1, 1.2, 1.3, 9.4, 9.5_
  - [x] 1.2 Update `src/input/index.ts` to export the new types and defaults
    - Named exports only. Make sure `npm run typecheck` passes with the old shape gone.
    - _Requirements: 1.3, 1.5_

- [x] 2. Browser environment and test fakes
  - [x] 2.1 Implement `src/input/browser-environment.ts`
    - `createBrowserEnvironment()` returns `clock` (`performance.now()`), `scheduler` (`requestAnimationFrame` and `cancelAnimationFrame`), `windowTarget`, `documentTarget` (with `visibilityState`), `gamepadEventTarget` and `gamepadProvider` (`navigator.getGamepads()`, dropping `null` slots and normalising `connected` and `buttons[].pressed`).
    - This is the only module in `src/input/` that reads browser globals.
    - _Requirements: 2.2, 2.3_
  - [x] 2.2 Write `src/input/browser-environment.test.ts` (shape smoke check)
    - Under jsdom, check that `createBrowserEnvironment()` returns every field and that `clock.now()` returns a number. Stub `navigator.getGamepads` to check null-slot filtering and `connected` normalisation.
    - _Requirements: 2.3_
  - [x] 2.3 Write `src/input/test-helpers.ts`
    - Fakes: `FakeClock` (settable time), `FakeEventTarget` (records listeners, `dispatch`, listener count), `FakeDocumentTarget`, `FakeScheduler` (manual `tick()`, pending count), `FakeGamepadProvider` (settable snapshots, can throw), and a recording `Sink`. Add fast-check arbitraries for key, pointer, gamepad, blur and visibility events with non-decreasing timestamps. Imported only by tests.
    - _Requirements: 2.1, 11.8_

- [x] 3. Keyboard source
  - [x] 3.1 Implement `src/input/keyboard-source.ts`
    - `createKeyboardSource(target, clock, sink, options?)` with `start`, `stop`, `setMode`, `setConfig`.
    - Match by `event.code` against the mode's keys. Skip editable targets (`input`, `textarea`, `select`, `contenteditable`). Call `preventDefault` on every accepted `keydown` and `keyup`, including repeats. Emit `down` only for non-repeat `keydown`, and `up` for the matching `keyup`.
    - `setConfig` rejects duplicate keys with a descriptive `Error` and leaves the old config. A valid change, or `setMode`, first emits `up` for a press in progress under the old mapping. `start` twice adds listeners once; `stop` removes them.
    - _Requirements: 2.4, 2.5, 3.1–3.12, 10.1_
  - [x] 3.2 Write `src/input/keyboard-source.test.ts` (jsdom)
    - Default one-switch and two-switch keys, `preventDefault` on accepted keys and not on unconfigured keys, auto-repeat suppression, editable-target suppression (`input`, `textarea`, `contenteditable`), reconfiguration mid-press, duplicate-key rejection, `start` twice, and `stop` removing listeners.
    - _Requirements: 3.1–3.12, 12.1, 12.2_
  - [x] 3.3 Property: `preventDefault` discipline in `src/input/keyboard-source.property.test.ts`
    - For any stream of key events, `preventDefault` is called on every event for a configured key (including repeats) and on no event for an unconfigured key or an editable target; an editable target produces no `SwitchEvent`.
    - _Requirements: 3.5, 3.6, 3.8, 3.12_
  - [x] 3.4 Property: reconfiguration flushes the press in `src/input/keyboard-source.property.test.ts`
    - For any key config and mode change made mid-press, the old press ends with an `up` carrying the old `switchId` before any event under the new mapping, and the output stays alternating.
    - _Requirements: 3.9, 3.10_
  - [x] 3.5 Property: duplicate-key configs are rejected in `src/input/keyboard-source.property.test.ts`
    - For any config in which two of the three keys are equal, `setConfig` throws and the previous config still decides every following event.
    - _Requirements: 3.11_

- [x] 4. Pointer source
  - [x] 4.1 Implement `src/input/pointer-source.ts`
    - `createPointerSource(windowTarget, clock, sink, options?)` with `start` and `stop`, listening in the capture phase for `pointerdown`, `pointerup`, `pointercancel`, `lostpointercapture`, `contextmenu`, `selectstart` and `dragstart`.
    - Find the switch target with `closest("[data-switch-target]")` on the event target. On an accepted `pointerdown`, call `preventDefault` and `setPointerCapture` (swallow a throw), record `pointerId`, resolve `switchId` from `data-switch-id`, and emit `down`. Ignore a second pointer and a mouse button other than 0. Emit `up` on `pointerup`, `pointercancel` and `lostpointercapture` for the pointer in progress.
    - Accept an optional `onPointerCancel` callback, called just before the `up` caused by cancel, so the hub can record the release cause.
    - _Requirements: 2.4, 2.5, 4.1–4.12, 10.1_
  - [x] 4.2 Add `switchTargetProps(switchId?)` to `src/input/pointer-source.ts` and `src/ui/theme.css`
    - Returns `data-switch-target`, optional `data-switch-id`, and `style` with `touchAction: "none"` and `userSelect: "none"`. Add matching `[data-switch-target]` rules to `src/ui/theme.css`.
    - _Requirements: 4.13_
  - [x] 4.3 Write `src/input/pointer-source.test.ts` (jsdom)
    - Capture called with the `pointerId`, `pointerup`, `pointercancel` and `lostpointercapture`, `contextmenu`, `selectstart` and `dragstart` suppression, second-pointer rejection, `data-switch-id` of `dot`, `dash` and absent, a non-zero mouse button, `setPointerCapture` throwing, events outside a switch target, and the output of `switchTargetProps`.
    - _Requirements: 4.1–4.13, 12.1, 12.3_
  - [x] 4.4 Property: pointer capture in `src/input/pointer-source.property.test.ts`
    - For any accepted `pointerdown`, `setPointerCapture` is called once with that event's `pointerId`, and `preventDefault` is called; a throw from `setPointerCapture` never stops the `down`.
    - _Requirements: 4.2, 4.7, 4.12_
  - [x] 4.5 Property: `switchId` resolution in `src/input/pointer-source.property.test.ts`
    - For any `data-switch-id` value, `dot` and `dash` map to themselves and every other value, including absent, maps to `primary`, and the `up` carries the same `switchId` as its `down`.
    - _Requirements: 4.5_
  - [x] 4.6 Property: second-pointer rejection in `src/input/pointer-source.property.test.ts`
    - For any interleaving of two or more pointers, only the first pointer produces events until it ends, and events of other pointers produce none.
    - _Requirements: 4.6_
  - [x] 4.7 Property: pointer type and mouse button in `src/input/pointer-source.property.test.ts`
    - Every `pointerType` of `mouse`, `touch` and `pen` is accepted with button 0; a `mouse` pointer with any other button is ignored.
    - _Requirements: 4.10, 4.11_

- [x] 5. Gamepad source
  - [x] 5.1 Implement `src/input/gamepad-source.ts`
    - `createGamepadSource(gamepadEventTarget, scheduler, clock, gamepadProvider, sink, options?)` with `start`, `stop`, `setMode`, `setConfig`.
    - Poll once per frame and re-register each time. Track last-seen pressed buttons per gamepad and one press in progress. Emit `down` on a new press of a valid switch button (any button when the list is empty), and `up` on release or when the holding gamepad disconnects. Resolve `switchId` from mode and button lists.
    - Refresh the baseline on `gamepadconnected` and `gamepaddisconnected`, so a button already held does not fire. Treat a throwing provider as no gamepads and keep polling. `start` twice registers one chain; `stop` cancels it.
    - _Requirements: 2.4, 2.5, 5.1–5.13, 10.1_
  - [x] 5.2 Write `src/input/gamepad-source.test.ts`
    - With `FakeScheduler` and `FakeGamepadProvider`: any-button default, configured buttons, two-switch lists, one press at a time, connect with a held button, disconnect mid-press, `connected: false`, provider throwing, and no frame callback after `stop`.
    - _Requirements: 5.1–5.13, 12.1, 12.4_
  - [x] 5.3 Property: button whitelist in `src/input/gamepad-source.property.test.ts`
    - For any button config and any press sequence, an empty or absent list accepts every button, and a non-empty list accepts only its indices.
    - _Requirements: 5.4, 5.5_
  - [x] 5.4 Property: `switchId` mapping in `src/input/gamepad-source.property.test.ts`
    - For any mode and button lists, one-switch mode always emits `primary`, and two-switch mode emits `dot` for dot buttons and `dash` for dash buttons.
    - _Requirements: 5.6, 5.7_
  - [x] 5.5 Property: one press at a time in `src/input/gamepad-source.property.test.ts`
    - For any sequence of frames with several buttons going down and up, the source emits alternating `down` and `up`, and the press ends only when the button that began it is released.
    - _Requirements: 5.2, 5.3, 5.8_
  - [x] 5.6 Property: disconnect ends the press in `src/input/gamepad-source.property.test.ts`
    - For any frame sequence where the gamepad holding the press disconnects (absent or `connected: false`), an `up` is emitted at that frame, and polling continues.
    - _Requirements: 5.9, 5.11, 5.12_
  - [x] 5.7 Property: no down for a button already held at connection in `src/input/gamepad-source.property.test.ts`
    - For any set of buttons held when a gamepad connects, no `down` is emitted for them until each is released and pressed again.
    - _Requirements: 5.10_

- [x] 6. Checkpoint: sources
  - Run `npm run check`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Switch hub
  - [x] 7.1 Implement `src/input/hub.ts`: `push`, single flight and timestamps
    - `createSwitchHub(env, options?)` with `start`, `stop`, `push`, `subscribe`. Build the three sources with `push` as their sink; start those in the enabled set (default keyboard, pointer, gamepad).
    - `push` drops a `down` while a press is in flight, drops an `up` that does not match the press in flight, clamps `timestamp` to the larger of the event time and the last emitted time, and calls every sink synchronously. Drop events from sources that are not enabled. `stop` emits `up` for a press in flight, then stops every source and removes listeners.
    - _Requirements: 2.4, 2.5, 6.1–6.10, 10.2, 10.3, 10.4_
  - [x] 7.2 Add forced release to `src/input/hub.ts`
    - Listen for `blur` on the window target and `visibilitychange` (state `hidden`) on the document target. With a press in flight, set the release cause and push an `up` with its `switchId` and `source`; otherwise do nothing. Pass `onPointerCancel` to the pointer source so cancel sets `pointer-cancel`. Add `getReleaseCause()`.
    - _Requirements: 4.4, 7.1–7.8_
  - [x] 7.3 Add first source, enabled sources and configuration to `src/input/hub.ts`
    - `getFirstSource`, `resetFirstSource`, `onFirstSource` (notify once, after sink calls), `getEnabledSources` (a fresh set), `setEnabledSources` (flush a press held by a disabled source, start and stop sources, notify `onEnabledChange`), `onEnabledChange`, `setSwitchingMode` (flush a press in flight first), `setKeyboardConfig`, `setGamepadConfig` (throw before changing state). Accept `blink` in the enabled set and deliver it through `push`.
    - _Requirements: 8.1–8.9, 9.1–9.3_
  - [x] 7.4 Write `src/input/hub.test.ts`
    - Second `down` rejected across sources, unmatched `up` dropped, timestamp clamp, forced release on blur, tab hide and pointer cancel with the release cause, no output on blur with no press, physical release after a forced `up` dropped, first-source memory and reset, enabled-source changes and notifications, mode change mid-press, invalid config throwing, and `stop` flushing.
    - _Requirements: 6.1–6.10, 7.1–7.8, 8.1–8.9, 9.1–9.3, 12.1, 12.5_
  - [x] 7.5 Property 1: Well-formed stream in `src/input/hub.property.test.ts`
    - Interleave raw key, pointer, gamepad, blur and visibility events across random enabled-source subsets. The output strictly alternates `down` and `up` starting with `down`, timestamps never decrease, and each `up` matches the `switchId` and `source` of the `down` before it.
    - **Validates: Requirements 1.4, 3.3, 3.4, 4.1, 4.3, 5.2, 5.3, 6.1, 6.8, 11.2**
  - [x] 7.6 Property 2: No stuck press in `src/input/hub.property.test.ts`
    - After any blur, tab-hide, `pointercancel` or `lostpointercapture` event, no press is in flight, the output ends with an `up` or is empty, and `getReleaseCause()` matches the event. With no press in flight, such events emit nothing. Check every case without an early return.
    - **Validates: Requirements 4.4, 7.1, 7.2, 7.3, 7.4, 7.8, 11.3, 11.7**
  - [x] 7.7 Property 3: Auto-repeat immunity in `src/input/hub.property.test.ts`
    - Insert any number of `keydown` events with `repeat` true between a non-repeat `keydown` and its `keyup`; the output does not change. A fresh non-repeat `keydown` after a forced `up` starts a new press.
    - **Validates: Requirements 3.7, 7.6, 7.7, 11.4**
  - [x] 7.8 Property 4: Single flight in `src/input/hub.property.test.ts`
    - For any stream over any enabled sources, `downs - ups` is 0 or 1 after every emitted event, and a `down` from any source while a press is in flight is dropped.
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 10.4, 11.5**
  - [x] 7.9 Property 5: Disabled sources are silent in `src/input/hub.property.test.ts`
    - For any stream and any changes to the enabled set, no event comes from a source that is disabled at emission time, except the `up` that ends a press begun while the source was enabled, including the `up` the hub flushes on disable.
    - **Validates: Requirements 6.10, 7.5, 11.6**
  - [x] 7.10 Property: first-source memory in `src/input/hub.property.test.ts`
    - For any stream, the first source equals the source of the first emitted `down`, is notified exactly once, stays null before any `down`, and is null again after `resetFirstSource()`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 7.11 Property: enabled sources round trip in `src/input/hub.property.test.ts`
    - For any set, `setEnabledSources(s)` then `getEnabledSources()` returns an equal set, mutating the returned set does not change the hub, and `onEnabledChange` is called once per change with the new set.
    - _Requirements: 8.5, 8.6, 8.7_

- [x] 8. Public API and environment scan
  - [x] 8.1 Complete `src/input/index.ts`
    - Named exports of every public type (`SwitchEvent`, `SwitchId`, `SwitchSource`, `ReleaseCause`, `Sink`, `Clock`, `Scheduler`, `EventTarget_`, `DocumentTarget`, `GamepadButtonSnapshot`, `GamepadSnapshot`, `GamepadProvider`, `KeyboardConfig`, `GamepadConfig`, `SwitchingMode`, `SwitchHub`, `KeyboardSource`, `PointerSource`, `GamepadSource`) and value (`defaultKeyboardConfig`, `defaultGamepadConfig`, `createBrowserEnvironment`, `createKeyboardSource`, `createPointerSource`, `createGamepadSource`, `switchTargetProps`, `createSwitchHub`). No default exports. `test-helpers.ts` is not exported.
    - _Requirements: 1.5, 1.6_
  - [x] 8.2 Add the static source scan to `src/input/browser-environment.test.ts`
    - Read every non-test source file in `src/input/` except `browser-environment.ts` and check that none references `Date.now`, `performance.now`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window` or `document`. Also check that none imports `react`, the engine, or another `src/` folder.
    - _Requirements: 1.6, 2.2, 12.6_

- [x] 9. Documentation check
  - [x] 9.1 Check README and NOTICE
    - Confirm no new runtime dependency was added, so `NOTICE.md` needs no change. Update `README.md` only where it is out of date about `src/input/` (the input layer, the hub and its sources). Do not touch other sections.
    - _Requirements: 1.6, 12.7_

- [x] 10. Final checkpoint: `npm run check`
  - Run `npm run check` (typecheck, lint, unit tests). Ensure all tests pass and `tests/e2e/welcome.spec.ts` is unchanged. Ask the user if questions arise.
  - _Requirements: 11.7, 11.8, 12.7_

- [x] 11. Follow-ups from review
  - [x] 11.1 Two-switch gamepad defaults
    - `defaultGamepadConfig` becomes `{ dotButtons: [0], dashButtons: [1] }` with no `buttons` list, so one-switch mode still accepts any button. In two-switch mode a config that leaves `dotButtons` or `dashButtons` out falls back to these lists; an explicitly empty list maps no button.
    - Examples in `gamepad-source.test.ts` (no config in two-switch mode, partial config, explicit empty list, one-switch unchanged). The mapping property in `gamepad-source.property.test.ts` expects the defaults for a list that is left out.
    - _Requirements: 5.6, 9.5_
  - [x] 11.2 Editable targets and the keyup that ends a press
    - In `keyboard-source.ts`, a `keydown` in an editable element is still ignored. A `keyup` for the key of the press in flight emits `up` wherever the target is, without `preventDefault` on an editable target. Any other keyup in an editable element is ignored.
    - Examples in `keyboard-source.test.ts` (keyup in an input after a keydown outside it, keydown in an input, other key's keyup in an input). The `preventDefault` property in `keyboard-source.property.test.ts` now allows an editable `keyup` to end the press in flight and nothing else.
    - _Requirements: 3.12, 7_
  - [x] 11.3 Checkpoint
    - `npm run check` passes.

## Notes

- All property-based test tasks are required. A failing property is a finding: keep the shrunk counter-example as a named regression example test.
- Several property tasks share one file (`keyboard-source.property.test.ts`, `pointer-source.property.test.ts`, `gamepad-source.property.test.ts`, `hub.property.test.ts`), so they run in separate waves.
- `src/input/` imports nothing from `react` or other `src/` folders. Only `browser-environment.ts` reads browser globals. `test-helpers.ts` is imported only by tests.
- No new runtime dependency is added.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "2.3"] },
    { "id": 2, "tasks": ["2.2", "3.1", "4.1", "5.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "4.2", "5.2", "5.3"] },
    { "id": 4, "tasks": ["3.4", "4.3", "4.4", "5.4"] },
    { "id": 5, "tasks": ["3.5", "4.5", "5.5"] },
    { "id": 6, "tasks": ["4.6", "5.6"] },
    { "id": 7, "tasks": ["4.7", "5.7"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7.1"] },
    { "id": 10, "tasks": ["7.2"] },
    { "id": 11, "tasks": ["7.3"] },
    { "id": 12, "tasks": ["7.4", "7.5"] },
    { "id": 13, "tasks": ["7.6"] },
    { "id": 14, "tasks": ["7.7"] },
    { "id": 15, "tasks": ["7.8"] },
    { "id": 16, "tasks": ["7.9"] },
    { "id": 17, "tasks": ["7.10"] },
    { "id": 18, "tasks": ["7.11"] },
    { "id": 19, "tasks": ["8.1"] },
    { "id": 20, "tasks": ["8.2", "9.1"] },
    { "id": 21, "tasks": ["10"] },
    { "id": 22, "tasks": ["11.1", "11.2"] },
    { "id": 23, "tasks": ["11.3"] }
  ]
}
```
