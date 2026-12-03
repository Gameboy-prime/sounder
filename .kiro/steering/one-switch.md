---
inclusion: always
---

# The one-switch rule

**Every feature of Sounder must be fully usable with a single switch that can only report "down" and "up".**

Keyboard, pointer, gamepad and blink are not separate interfaces. They are different ways of delivering the same two events. If a feature cannot be reached and completed with those two events alone, it is not finished.

Apply this rule to every requirement, design and task. When a request conflicts with it, say so and propose a version that complies.

## The three gestures

A press is classified by how long the switch is held. The thresholds are per operator and adjustable.

| Gesture | While typing (Compose) | Everywhere else (menus, lists, settings) |
|---|---|---|
| **Tap** (short press) | Dot | Move to the next item |
| **Hold** (longer press) | Dash | Choose the highlighted item |
| **Long hold** | Open the action menu | Go back or close |

In two-switch mode the dot switch is always "tap" and the dash switch is always "hold". A long hold on either switch is still a long hold.

That table is the whole interaction model. Do not add a fourth gesture, double presses, chords or swipes.

## What a feature may never require

- Pointing at a target, dragging, hovering, pinching or scrolling.
- Typing on a physical keyboard beyond the switch key.
- Two inputs at once, or two presses within a time limit.
- Reacting within a deadline that cannot be lengthened in Settings.
- Leaving the app or using a browser dialog (`alert`, `confirm`, `prompt`, file pickers).

Pointer and keyboard shortcuts for helpers are welcome as extras. They must never be the only way.

## Rules for every screen and component

1. **Declare the switch path.** Each screen documents how an operator reaches it, moves through it and leaves it using only the three gestures. Each new component states its place in the scan order.
2. **Scan order is focus order.** One highlighted item at a time, with a thick, high-contrast highlight that does not rely on colour alone. Scanning wraps and never ends on its own.
3. **There is always a way back.** Long hold goes back from anywhere. Every list ends with an explicit "Back" or "Close" item as well.
4. **Nothing important disappears on a timer.** No auto-dismissing messages that carry information. The only timers are the operator's own keying pauses.
5. **Undo is one action away.** Delete is always in the action menu. Destructive actions (clear the log, reset settings, delete a phrase) need a second, switch-selectable confirmation.
6. **Timing is the operator's, not ours.** Every threshold (dot/dash, long hold, letter pause, word pause, minimum press) has a setting, a sensible default and a wide range. Adaptive timing may tune them but never outside the limits the operator set.
7. **Feedback for every press.** Each down and up produces immediate visual feedback, and sound if sound is on. Every sound has a visual equivalent and every visual cue that matters has a text equivalent.
8. **Never lose the switch.** Ignore key auto-repeat. Treat window blur, tab hide and pointer cancel as "up" so a press cannot get stuck. Ignore presses shorter than the minimum press setting (bounce and tremor filter).

## Wider accessibility

- Meet WCAG 2.2 AA. Text contrast for the message and log should reach AAA (7:1).
- Honour `prefers-reduced-motion` and `prefers-contrast`, and offer both as in-app settings.
- Nothing flashes more than three times a second, including the alarm.
- Use semantic HTML. Announce decoded letters, suggestions and spoken messages through polite live regions so screen-reader users and partners can follow.
- The message and log must be readable from two metres on a phone: large type, short lines, no truncation.
- Controls are large. The on-screen key fills at least a third of a phone screen.

## How we verify it

- End-to-end tests complete every user flow using only keydown and keyup of the switch key. A flow that needs anything else fails the build.
- Engine behaviour is covered by property-based tests over arbitrary press timings (see `morse-engine.md`).
- New UI work is reviewed against this file before it is called done.
