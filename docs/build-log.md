# Build log

One line per task of the `morse-engine` spec (`.kiro/specs/morse-engine/tasks.md`): date, task, what changed, and anything surprising.

| Date | Task | What changed | Surprises and findings |
|---|---|---|---|
| 2026-12-01 | 1.1 Types | Added `SwitchSource`, `CommandCode`, `DecodeResult`, `AdaptiveState`, `KeyerState`, `ScanState`, `ScanEvent`, `ScanResult`; `switchId` on events; `element` and `rejected` outputs carry sequences. | None. |
| 2026-12-01 | 1.2 Config | `clampTimingConfig` and `defaultTimingConfig` in `config.ts`. | None. |
| 2026-12-01 | 2.1 Codec | 57-entry table, `encode` (with `[]` for a space), `decode` returning `DecodeResult`, `normalise`. | A first draft gave the Space command the sequence `..--..`, which is `?`; the spec's `..--` is different. A script check confirmed the 57 sequences are distinct before the real table was written. |
| 2026-12-01 | 2.2 Codec examples | `codec.test.ts`. | None. |
| 2026-12-01 | 3 Codec properties | Properties 1 and 2. | `fc.stringOf` does not exist in fast-check 4; strings are built with `fc.array(...).map(join)`. |
| 2026-12-01 | 4.1 Classifier | `classify` with four exclusive branches. | None. |
| 2026-12-01 | 4.2 Classifier examples | `classifier.test.ts`, every boundary. | None. |
| 2026-12-01 | 5 Classifier properties | Property 7. | None. |
| 2026-12-01 | 6.1 Adaptive | Gap clustering on the sorted window, medians, then a 25 percent step limit and a 1.5 × unit threshold. | The step limit and fixed threshold were both later found wrong (tasks 15.1 to 15.3). |
| 2026-12-01 | 6.2 Adaptive examples | `adaptive.test.ts`. | None. |
| 2026-12-01 | 7 Adaptive properties | Properties 4 and 5. | **Counter-example:** starting unit 561 ms against a 60 ms dot (D = 132 ms). Under the 25 percent step limit, the threshold after 12 presses was 112.33 ms, just above the shortest dash (112.2 ms); it needed 13 presses. The property was then widened to 20 presses and given an early exit when the estimate had not moved, which weakened it. Review rejected that; see 15.3. A second issue: `resetAdaptive` used `2 × unit` while updates used `1.5 × unit`, so "threshold = 1.5 × unit" failed on a fresh state. |
| 2026-12-01 | 8.1 Scan | `reduce` and `updateListLength`. | None. |
| 2026-12-01 | 8.2 Scan examples | `scan.test.ts`. | None. |
| 2026-12-01 | 9 Scan properties | Property 10. | None. |
| 2026-12-01 | 10.1 Keyer | Reducer with explicit branches, `element` on up, long hold commits first, two-switch mode. | **Bug found by example tests:** after a letter commit the keyer went to `idle`, and `tick` ignored `idle`, so no word space was ever emitted. Fixed by staying in `gap` after a commit. |
| 2026-12-01 | 10.2 Keyer examples | `keyer.test.ts`. | The "dot press emits nothing" test from the first plan was replaced: a dot emits `element` at once. |
| 2026-12-01 | 11 Keyer properties | Properties 3, 6, 8, 9. | All passed first time, which turned out to mean they were too weak (task 20). |
| 2026-12-01 | 12 Public API | `index.ts` named exports. | None. |
| 2026-12-01 | 13 Checkpoint | `npm run check` passed with 106 tests after removing unused imports and parameters. | None. |
| 2026-12-03 | 14.1 Effective timing | New `effective-timing.ts`: `effectiveTiming(config, adaptive)` returns the timings in force in ms. | **Review finding:** adaptation was never wired into behaviour. The keyer updated the adaptive state, but classification and the pause checks read only the static config, so learned timing had no effect. The adaptive property tests passed because they tested `adaptive.ts` alone. Property 11 now tests learning through the keyer. |
| 2026-12-03 | 14.2 Classifier via effective timing | `classifyPress(duration, timing)`; `classify(duration, config, adaptive?)`. | None. |
| 2026-12-03 | 14.3 Keyer via effective timing | `reduce` resolves `effectiveTiming` once per event and uses it for every threshold and pause. | None. |
| 2026-12-03 | 15.1 Adaptive revision | `calibrated` flag; geometric-mean threshold; step limit removed; median ratio guard 1.6. | Detecting "calibrated" by comparing the estimate with the configured unit would misfire if they happen to be equal, so it is now an explicit flag. The 1.8 guard (from the brief) rejected the operators the requirement covers: worst-case median ratio is 0.85 × 2.2 / 1.15 ≈ 1.63. |
| 2026-12-03 | 15.2 Adaptive examples | Step-limit and 1.5 × unit tests replaced with geometric-mean and one-step convergence tests. | None. |
| 2026-12-03 | 15.3 Property 4 restored | Exactly the stated conditions (12 presses, at least 3 of each, D in [2.2 d, 4.5 d], 15 percent jitter, any valid starting unit), no early exit, plus a fixed worst case. | With the guard put back to 1.8, the property still passed with uniform jitter and with jitter weighted to ±15 percent. It failed once the explicit worst case was added. **Counter-example with the guard at 1.8:** d = 60 ms, D = 132 ms, starting unit 60 ms, 7 dots at +15 percent and 5 dashes at −15 percent. |
| 2026-12-03 | 15.4 Property 14 | Robustness: one press of any duration moves the unit by at most 25 percent in a window of 5 to 9 presses of each kind. | None. Medians give this without a step limit. |
| 2026-12-03 | 16.1 `spaceArmed` | One flag replaces `messageHasContent` and `spaceEmitted`. | **Review finding (space-after-command bug):** a Delete command followed by a pause appended a space, and a Space command followed by a pause gave two spaces. Also found while implementing: clearing the flag on `down` would let a bounce disarm the word space, so only an accepted press clears it. |
| 2026-12-03 | 16.2 Ignored presses | An ignored press keeps `lastUpTime`, the sequence and `spaceArmed`, and restores its phase. | **Review finding:** a tremor bounce during a pause reset the gap timer and delayed the letter commit. |
| 2026-12-03 | 16.3 Commit timestamps | Commits are stamped with the moment the letter pause ran out, spaces with the moment the word pause ran out. | Needed for Property 12 to hold exactly: a bounce's `down` can notice an elapsed pause earlier than the next real press, which changed the output timestamps. |
| 2026-12-03 | 16.4 Keyer regressions | Examples for space after a command, a bounce during a pause, and word pause off then on. | Word pause off still armed a space, so re-enabling it gave a retroactive space; arming now requires word pause to be on. |
| 2026-12-03 | 17 Test generators | `test-helpers.ts`: operators, jitter weighted to the extremes, warm-up, keying in an operator's rhythm. | None. |
| 2026-12-03 | 18 Property 11 | Adaptation end to end through the keyer. | No counter-example. Fails as expected when `effectiveTiming` ignores the adaptive state (d = 60, D = 132, starting unit 60, warm-up 3 dots and 9 dashes, text "6"). |
| 2026-12-03 | 19 Property 12 | Bounce immunity, adaptation off and on, outputs compared including timestamps. | No counter-example after 16.2 and 16.3. Fails as expected when an ignored press resets `lastUpTime`. |
| 2026-12-03 | 20.1 Property 13 | Every space follows a character, over structured and arbitrary streams. | No counter-example after 16.1. Fails as expected when commands arm a space (shrunk to a single `..--`). |
| 2026-12-03 | 20.2 Early exits removed | Properties 1, 3, 6, 8, 9 now check every case. | Property 6's sub-minimum test previously discarded about three quarters of its cases by early return. |
| 2026-12-03 | 20.3 Properties 3 and 8 widened | Multi-word text; Property 3 draws gaps from the whole tolerance band; Property 8 uses two-switch presses of any length. | Property 3 had never generated a word gap. **Counter-example in Property 8:** "?)" at unit 60 ms, with presses alternating just under the long hold and at the minimum press, decoded as "?NTT". The cause was the generator, not the keyer: a requested 419.99999999999977 ms press measured exactly 420 ms (the long hold) after floating-point addition, and a requested 30 ms press measured 29.99999999999994 ms. The generator now keeps 1 ms inside both limits and asserts the measured length. |
| 2026-12-03 | 20.4 Property 5 rewritten | Out-of-range configs are clamped, then the unit and every effective timing are checked against their ranges. | None. |
| 2026-12-03 | 20.5 Regression examples | 561 ms starting unit, worst-case median ratio, two-switch presses at exactly the long hold and just under the minimum press. | None. |
| 2026-12-03 | 21 Public API | Exports `effectiveTiming`, `EffectiveTiming`, `classifyPress`; usage notes in `index.ts`. | None. |
| 2026-12-03 | 22 Checkpoint | `npm run check` passes: 119 tests, 14 properties; property files passed 15 further runs with fresh seeds. | None. |
