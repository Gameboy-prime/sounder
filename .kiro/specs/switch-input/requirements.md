# Requirements Document

## Introduction

The switch input layer lives in `src/input/`. It converts browser events from the keyboard, pointer devices and gamepads into one stream of `SwitchEvent` values, each a `down` or an `up`. It knows nothing about Morse: it does not classify presses and does not filter by minimum press. The engine does both.

The layer implements the "never lose the switch" rule of `one-switch.md` (rule 8): key auto-repeat is ignored, a press cannot get stuck when the window loses focus, the tab is hidden or the pointer is cancelled, and only one press is in flight at a time.

No module in the layer calls `Date.now()`, `performance.now()`, `setTimeout`, `setInterval` or `requestAnimationFrame` directly, and none reads `window`, `document` or `navigator` as a global. The clock, the scheduler, the event targets and the gamepad provider are injected, so every module runs under test with fakes.

The layer has these modules:

1. **Types**: `SwitchEvent`, `SwitchId`, `SwitchSource`, the injected interfaces and the source configuration types. The existing `SwitchEvent` shape in `src/input/types.ts` (field `kind`) is replaced; nothing else in `src/` uses it.
2. **Keyboard source**: turns `keydown` and `keyup` events into switch events.
3. **Pointer source**: turns Pointer Events on marked switch targets into switch events.
4. **Gamepad source**: polls gamepad buttons once per animation frame and emits switch events on changes.
5. **Switch hub**: merges the enabled sources into one well-formed stream and records which source the operator used first.

---

## Glossary

- **Input_Layer**: The code in `src/input/`.
- **Switch_Event**: A record `{ type, switchId, source, timestamp }` as defined in Requirement 1.
- **Switch_Id**: `"primary"`, `"dot"` or `"dash"`. In one-switch mode every event carries `"primary"`. In two-switch mode events carry `"dot"` or `"dash"`.
- **Switch_Source**: `"keyboard" | "pointer" | "gamepad" | "blink"`. This layer implements the first three; the blink source is added by a later spec and reuses the same hub interface.
- **Clock**: An injected object `{ now(): number }` returning milliseconds. It is the only source of timestamps.
- **Scheduler**: An injected object that registers a callback to run once per animation frame and returns a cancel function.
- **Event_Target**: An injected object with `addEventListener` and `removeEventListener`, used in place of `window`, `document` or an element.
- **Keyboard_Source**: The module that converts keyboard events.
- **Pointer_Source**: The module that converts Pointer Events.
- **Gamepad_Source**: The module that polls gamepads.
- **Gamepad_Provider**: An injected function returning the current list of gamepad snapshots, each with `index`, `connected` and `buttons` (an array of `{ pressed }`).
- **Switch_Hub**: The module that merges the enabled sources into one stream and enforces one press in flight.
- **Press_In_Flight**: A press whose `down` has been emitted by the Switch_Hub and whose `up` has not.
- **Switch_Target**: An element marked with the attribute `data-switch-target`, such as the on-screen key.
- **Switching_Mode**: `"one-switch"` or `"two-switch"`.
- **Key_Auto_Repeat**: A `keydown` event whose `repeat` property is true.
- **Release_Cause**: The reason a hub emits an `up` on its own: `"window-blur"`, `"tab-hide"` or `"pointer-cancel"`.
- **Raw_Event**: A browser-level event given to a source or the hub: key, pointer, gamepad poll, window blur or visibility change.
- **First_Source**: The Switch_Source of the first `down` the Switch_Hub emits after it was created or reset.
- **Sink**: A function the Switch_Hub calls with each emitted Switch_Event.

---

## Requirements

### Requirement 1: Switch Event Shape

**User Story:** As a developer building the compose layer, I want one event shape for every kind of switch, so that nothing downstream depends on the device used.

#### Acceptance Criteria

1. THE Input_Layer SHALL define `SwitchEvent` as `{ type: "down" | "up"; switchId: SwitchId; source: SwitchSource; timestamp: number }`.
2. THE Input_Layer SHALL define `SwitchId` as `"primary" | "dot" | "dash"` and `SwitchSource` as `"keyboard" | "pointer" | "gamepad" | "blink"`.
3. THE Input_Layer SHALL replace the existing `SwitchEvent` shape that uses the field `kind`, and SHALL leave no export named `SwitchEventKind`.
4. THE Input_Layer SHALL set `timestamp` from the injected Clock and SHALL NOT read time from any other source.
5. THE Input_Layer SHALL export its public types, functions and factories from `src/input/index.ts` as named exports only.
6. THE Input_Layer SHALL NOT import from `react`, from any module in `src/` other than `src/input/`, or from any Morse-related module, and SHALL NOT contain press classification or minimum press filtering.

---

### Requirement 2: Injected Dependencies

**User Story:** As a developer writing tests, I want the clock, the scheduler and every event target injected, so that the whole layer runs on virtual time with fakes.

#### Acceptance Criteria

1. THE Input_Layer SHALL receive the Clock, the Scheduler, every Event_Target and the Gamepad_Provider as constructor or factory parameters.
2. THE Input_Layer SHALL NOT call `Date.now()`, `performance.now()`, `setTimeout`, `setInterval` or `requestAnimationFrame`, and SHALL NOT reference the globals `window`, `document` or `navigator` inside its modules.
3. THE Input_Layer SHALL export a `createBrowserEnvironment()` function that builds the real Clock, Scheduler, Event_Targets and Gamepad_Provider from the browser globals, and no other module SHALL read those globals.
4. WHEN a source or the hub is stopped, THE source or hub SHALL remove every listener it added and cancel every scheduled callback it registered.
5. WHEN a source or the hub is started twice without a stop in between, THE source or hub SHALL add its listeners only once.

---

### Requirement 3: Keyboard Source

**User Story:** As an operator or helper using a keyboard or a USB switch interface that sends key presses, I want the keyboard to act as the switch, so that I can key without a pointer.

#### Acceptance Criteria

1. WHILE Switching_Mode is `"one-switch"`, THE Keyboard_Source SHALL treat a key whose `code` equals the configured primary key as the primary switch, with a default of `"Space"`.
2. WHILE Switching_Mode is `"two-switch"`, THE Keyboard_Source SHALL treat the key whose `code` equals the configured dot key as the dot switch, with a default of `"KeyF"`, and the key whose `code` equals the configured dash key as the dash switch, with a default of `"KeyJ"`.
3. WHEN a `keydown` event for a configured key arrives with `repeat` false, THE Keyboard_Source SHALL emit a `down` Switch_Event with source `"keyboard"`, the matching Switch_Id and the Clock time.
4. WHEN a `keyup` event for a configured key arrives, THE Keyboard_Source SHALL emit an `up` Switch_Event with source `"keyboard"`, the matching Switch_Id and the Clock time.
5. WHEN a `keydown` event for a configured key arrives, THE Keyboard_Source SHALL call `preventDefault` on that event, including when `repeat` is true.
6. WHEN a `keyup` event for a configured key arrives, THE Keyboard_Source SHALL call `preventDefault` on that event.
7. IF a `keydown` event has `repeat` true, THEN THE Keyboard_Source SHALL emit no Switch_Event for it.
8. IF a key event arrives for a key that is not configured, THEN THE Keyboard_Source SHALL emit no Switch_Event and SHALL NOT call `preventDefault`.
9. WHEN the configured keys change, THE Keyboard_Source SHALL use the new keys from the next event and SHALL NOT require a restart.
10. IF the configured keys change while a keyboard press is in progress, THEN THE Keyboard_Source SHALL emit an `up` for that press before applying the new keys.
11. IF the configured keys of two switches are equal, THEN THE Keyboard_Source SHALL reject the configuration with a descriptive error and keep the previous keys.
12. WHILE the key event target is an editable element (`input`, `textarea`, `select` or an element with `contenteditable`), THE Keyboard_Source SHALL ignore `keydown` events and SHALL NOT call `preventDefault`, with one exception: WHEN a `keyup` releases the press in progress, THE Keyboard_Source SHALL emit the `up` Switch_Event wherever the event target is, and SHALL NOT call `preventDefault` for an editable target.

---

### Requirement 4: Pointer Source

**User Story:** As an operator using a touch screen, a mouse or a pen, I want to press the on-screen key, so that I can key without any other device.

#### Acceptance Criteria

1. WHEN a `pointerdown` event arrives whose target is inside a Switch_Target, THE Pointer_Source SHALL emit a `down` Switch_Event with source `"pointer"` and the Clock time.
2. WHEN a `pointerdown` event is accepted, THE Pointer_Source SHALL call `setPointerCapture` on the Switch_Target with that event's `pointerId`, so that the matching `pointerup` arrives even if the pointer leaves the target.
3. WHEN a `pointerup` event arrives for the pointer that is in progress, THE Pointer_Source SHALL emit an `up` Switch_Event with source `"pointer"` and the Clock time.
4. WHEN a `pointercancel` or `lostpointercapture` event arrives for the pointer that is in progress, THE Pointer_Source SHALL emit an `up` Switch_Event and the Switch_Hub SHALL record the Release_Cause `"pointer-cancel"`.
5. WHEN a Switch_Target carries the attribute `data-switch-id` with the value `"dot"` or `"dash"`, THE Pointer_Source SHALL use that value as the Switch_Id; otherwise THE Pointer_Source SHALL use `"primary"`.
6. WHILE a pointer press is in progress, THE Pointer_Source SHALL ignore `pointerdown` events from other pointers.
7. WHEN a `pointerdown` event is accepted, THE Pointer_Source SHALL call `preventDefault` on it.
8. WHEN a `contextmenu` event arrives on a Switch_Target, THE Pointer_Source SHALL call `preventDefault` on it.
9. WHEN a `selectstart` or `dragstart` event arrives on a Switch_Target, THE Pointer_Source SHALL call `preventDefault` on it.
10. THE Pointer_Source SHALL accept events whose `pointerType` is `"mouse"`, `"touch"` or `"pen"`.
11. WHEN a `pointerdown` event of `pointerType` `"mouse"` has a `button` value other than 0, THE Pointer_Source SHALL ignore it.
12. IF `setPointerCapture` throws, THEN THE Pointer_Source SHALL continue with the press and rely on the `pointercancel` and window-level handling of Requirement 6.
13. THE Pointer_Source SHALL provide an attribute helper `switchTargetProps(switchId?)` so that the UI can mark an element without repeating the attribute names, and so that the element receives the CSS `touch-action: none` and `user-select: none` through the design tokens in `src/ui/theme.css`.

---

### Requirement 5: Gamepad Source

**User Story:** As an operator with an adaptive controller or a USB switch interface that appears as a gamepad, I want any button to act as the switch, so that my own hardware works without setup.

#### Acceptance Criteria

1. WHEN the Gamepad_Source is started, THE Gamepad_Source SHALL ask the Scheduler for one callback per animation frame and SHALL re-register it after each callback while started.
2. WHEN a polled frame shows a button not pressed in the previous frame, THE Gamepad_Source SHALL emit a `down` Switch_Event with source `"gamepad"` and the Clock time.
3. WHEN a polled frame shows the button that caused the current press as no longer pressed, THE Gamepad_Source SHALL emit an `up` Switch_Event with source `"gamepad"` and the Clock time.
4. WHERE no buttons are configured, THE Gamepad_Source SHALL treat every button of every connected gamepad as a switch.
5. WHERE buttons are configured as a list of button indices, THE Gamepad_Source SHALL treat only those buttons as switches.
6. WHILE Switching_Mode is `"two-switch"`, THE Gamepad_Source SHALL map the configured dot button list to the dot switch and the configured dash button list to the dash switch. WHERE a list is not configured, THE Gamepad_Source SHALL use the default: button 0 (A) for dot and button 1 (B) for dash. An explicitly empty list maps no button.
7. WHILE Switching_Mode is `"one-switch"`, THE Gamepad_Source SHALL emit the Switch_Id `"primary"`.
8. WHILE a gamepad press is in progress, THE Gamepad_Source SHALL ignore other buttons that go down, and SHALL NOT end the press until the button that began it is released.
9. WHEN a gamepad that holds the button of a press in progress is reported as disconnected, THE Gamepad_Source SHALL emit an `up` Switch_Event for that press.
10. WHEN a `gamepadconnected` or `gamepaddisconnected` event arrives on the injected event target, THE Gamepad_Source SHALL refresh its list of gamepads before the next poll, and SHALL NOT emit a Switch_Event for a button that is already pressed at connection time.
11. WHEN the Gamepad_Provider returns a gamepad with `connected` false, THE Gamepad_Source SHALL treat it as disconnected.
12. IF the Gamepad_Provider throws or returns no gamepads, THEN THE Gamepad_Source SHALL treat the poll as showing no pressed buttons and SHALL continue to poll.
13. WHILE no source option for gamepads is enabled, THE Gamepad_Source SHALL register no frame callback.

---

### Requirement 6: Switch Hub, One Press in Flight

**User Story:** As an operator, I want the app to see one clean press at a time, so that two devices or a stuck button never confuse my keying.

#### Acceptance Criteria

1. THE Switch_Hub SHALL accept events from the enabled sources and SHALL pass each accepted event to the Sink in the order accepted.
2. THE Switch_Hub SHALL track at most one Press_In_Flight, holding the switchId and source of the `down` that began it.
3. WHEN a `down` arrives and no Press_In_Flight exists, THE Switch_Hub SHALL emit it and record it as the Press_In_Flight.
4. IF a `down` arrives while a Press_In_Flight exists, THEN THE Switch_Hub SHALL drop it, regardless of its source or switchId.
5. WHEN an `up` arrives whose source and switchId match the Press_In_Flight, THE Switch_Hub SHALL emit it and clear the Press_In_Flight.
6. IF an `up` arrives that does not match the Press_In_Flight, or arrives while no Press_In_Flight exists, THEN THE Switch_Hub SHALL drop it.
7. WHEN the Switch_Hub emits a `down`, THE Switch_Hub SHALL emit the `up` that ends it with the same switchId and source as that `down`.
8. THE Switch_Hub SHALL emit Switch_Events with `timestamp` values that never decrease, using the larger of the event's time and the last emitted time.
9. THE Switch_Hub SHALL pass each emitted Switch_Event to the Sink synchronously during the call that accepted it, and SHALL do no other work in the input handler.
10. WHERE a Switch_Source is not enabled, THE Switch_Hub SHALL drop every event from it and SHALL NOT add that source's listeners.

---

### Requirement 7: Never Lose the Switch

**User Story:** As an operator, I want a press to end when the window loses focus or the tab is hidden, so that the app never sits with a key held down that I can no longer release.

#### Acceptance Criteria

1. WHEN a `blur` event arrives on the injected window target while a Press_In_Flight exists, THE Switch_Hub SHALL emit an `up` with the Press_In_Flight's switchId and source, set the Release_Cause to `"window-blur"` and clear the Press_In_Flight.
2. WHEN a `visibilitychange` event arrives on the injected document target and the document's visibility state is `"hidden"` while a Press_In_Flight exists, THE Switch_Hub SHALL emit an `up` with the Press_In_Flight's switchId and source, set the Release_Cause to `"tab-hide"` and clear the Press_In_Flight.
3. WHEN a `pointercancel` event ends a pointer press, THE Switch_Hub SHALL emit the `up` once and set the Release_Cause to `"pointer-cancel"`.
4. WHEN a `blur` or `visibilitychange` event arrives while no Press_In_Flight exists, THE Switch_Hub SHALL emit nothing.
5. WHEN a source is disabled or the Switch_Hub is stopped while a Press_In_Flight exists, THE Switch_Hub SHALL emit an `up` for it before it stops delivering events.
6. WHEN the physical release that follows a forced `up` arrives, THE Switch_Hub SHALL drop it, because no matching Press_In_Flight exists.
7. IF a forced `up` has been emitted and the same physical key or button is then pressed again, THEN THE Switch_Hub SHALL treat the new `down` as a new press. IF the key is still held, THEN the Keyboard_Source SHALL ignore the auto-repeat that follows, so that no new press begins until a fresh key press.
8. THE Switch_Hub SHALL expose the last Release_Cause, or null before any forced release, so that the UI can explain it in text.

---

### Requirement 8: First Source Memory and Enabled Sources

**User Story:** As a helper, I want Sounder to remember which device the operator used first, so that setup picks the right timing profile without asking.

#### Acceptance Criteria

1. WHEN the Switch_Hub emits its first `down` after creation or reset, THE Switch_Hub SHALL record that event's source as the First_Source.
2. THE Switch_Hub SHALL expose the First_Source, or null before any `down`, through `getFirstSource()`.
3. WHEN the First_Source is recorded, THE Switch_Hub SHALL notify subscribers registered through `onFirstSource(listener)` exactly once.
4. WHEN `resetFirstSource()` is called, THE Switch_Hub SHALL set the First_Source to null.
5. THE Switch_Hub SHALL expose the set of enabled sources through `getEnabledSources()` and SHALL accept changes through `setEnabledSources(sources)`.
6. THE Switch_Hub SHALL enable the keyboard, pointer and gamepad sources by default.
7. WHEN `setEnabledSources` is called, THE Switch_Hub SHALL notify subscribers registered through `onEnabledChange(listener)` with the new set.
8. THE Switch_Hub SHALL NOT persist the First_Source or the enabled sources; THE state layer owns persistence.
9. THE Switch_Hub SHALL accept the source `"blink"` in the enabled set and SHALL deliver events from it through the same `push(event)` entry point, so that the blink spec adds no hub changes.

---

### Requirement 9: Configuration Changes

**User Story:** As an operator or helper, I want to change the switch mode and keys while the app runs, so that setup needs no reload.

#### Acceptance Criteria

1. THE Switch_Hub SHALL expose `setSwitchingMode(mode)`, and WHEN the mode changes while a Press_In_Flight exists, THE Switch_Hub SHALL first emit an `up` for that press.
2. THE Switch_Hub SHALL expose `setKeyboardConfig(config)` and `setGamepadConfig(config)`, which validate the configuration and apply it to the sources.
3. IF a configuration is invalid, THEN THE Switch_Hub SHALL throw a descriptive `Error` before changing any state.
4. THE Input_Layer SHALL export `defaultKeyboardConfig` with `primaryKey` `"Space"`, `dotKey` `"KeyF"` and `dashKey` `"KeyJ"`.
5. THE Input_Layer SHALL export `defaultGamepadConfig` with no `buttons` list, so that any button is the one-switch switch, and with `dotButtons` `[0]` and `dashButtons` `[1]`, so that two-switch mode works with an adaptive controller out of the box.

---

### Requirement 10: One-Switch Rule Compliance

**User Story:** As the product owner, I want the input layer to deliver exactly the two events the one-switch rule allows, so that every feature stays reachable with a single switch.

#### Acceptance Criteria

1. THE Input_Layer SHALL deliver only `down` and `up` events to the Sink.
2. THE Input_Layer SHALL give each `down` a visible effect in the same animation frame by emitting synchronously, so that the UI can render feedback within one frame.
3. THE Input_Layer SHALL provide no gesture other than down and up, and SHALL provide no double-press, chord or swipe detection.
4. WHEN any one enabled source delivers a complete down and up, THE Switch_Hub SHALL emit a complete down and up, so that every flow of the app can be completed from any single enabled source.

---

### Requirement 11: Property-Based Test Coverage

**User Story:** As a developer maintaining the input layer, I want fast-check properties for the well-formedness guarantees, so that no stream of browser events can leave the switch stuck or out of order.

#### Acceptance Criteria

1. THE test suite SHALL contain `hub.property.test.ts` in `src/input/`, next to the hub module.
2. **[Property 1: Well-formed stream]** FOR ALL interleavings of raw key, pointer, gamepad, window-blur and visibility-change events with non-decreasing timestamps, THE Switch_Hub SHALL emit a stream that strictly alternates `down`, `up`, `down`, `up`, starting with `down`, with non-decreasing timestamps, AND each `up` SHALL carry the same switchId and source as the `down` before it.
3. **[Property 2: No stuck press]** FOR ALL event streams that contain a window-blur or a tab-hide event, AFTER that event THE Switch_Hub SHALL have no Press_In_Flight, AND the emitted stream SHALL end with an `up` or be empty.
4. **[Property 3: Auto-repeat immunity]** FOR ALL event streams, adding any number of `keydown` events with `repeat` true after a non-repeat `keydown` of the same key and before its `keyup` SHALL NOT change the Switch_Hub output.
5. **[Property 4: Single flight]** FOR ALL event streams, THE number of `down` events minus the number of `up` events emitted so far SHALL be 0 or 1 at every point.
6. **[Property 5: Disabled sources are silent]** FOR ALL event streams, THE Switch_Hub SHALL emit no Switch_Event whose source is not enabled at the time of its emission, other than an `up` that ends a press begun while the source was enabled.
7. THE property tests SHALL check every generated case and SHALL NOT pass a case by returning early when the behaviour under test did not happen.
8. THE property tests SHALL run on a fake Clock and fake Event_Targets and SHALL NOT use real time.
9. WHEN a property test finds a counter-example, THE developer SHALL keep it as an example-based regression test.

---

### Requirement 12: Example Test Coverage

**User Story:** As a developer, I want jsdom example tests for each source, so that the real DOM behaviour of key, pointer and gamepad events is checked.

#### Acceptance Criteria

1. THE test suite SHALL contain `keyboard-source.test.ts`, `pointer-source.test.ts`, `gamepad-source.test.ts` and `hub.test.ts` in `src/input/`.
2. THE keyboard example tests SHALL run under jsdom and SHALL check the default keys, the two-switch keys, `preventDefault` calls, auto-repeat suppression, editable-target suppression and key reconfiguration.
3. THE pointer example tests SHALL run under jsdom and SHALL check pointer capture, `pointercancel`, `contextmenu` and `selectstart` suppression, second-pointer rejection and the `data-switch-id` attribute.
4. THE gamepad example tests SHALL use a fake Scheduler and a fake Gamepad_Provider and SHALL check any-button default, configured buttons, connect, disconnect during a press and provider failure.
5. THE hub example tests SHALL check second-down rejection across sources, forced release on blur, tab hide and pointer cancel, First_Source memory and enabled-source changes.
6. THE test suite SHALL contain `browser-environment.test.ts`, which checks that no module in `src/input/` other than the environment module references `Date.now`, `performance.now`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window` or `document`.
7. THE test suite SHALL leave the existing `tests/e2e/` tests passing and SHALL NOT weaken or delete any existing test.
