---
inclusion: fileMatch
fileMatchPattern: ["src/engine/**", "src/input/**", "src/compose/**", "tools/ghost-operator/**"]
---

# Morse engine rules

The engine is the part of Sounder that must never be wrong. It is pure, deterministic and tested with properties, not just examples.

## Vocabulary

- **Element**: a dot or a dash.
- **Unit**: the base length of time. A dot is 1 unit, a dash is 3. Unit in milliseconds is `1200 / wpm` (PARIS standard).
- **Press**: one switch down followed by one switch up. Its duration decides what it is.
- **Sequence**: the elements keyed since the last letter was committed.
- **Letter pause**: silence after which the current sequence is committed as a character.
- **Word pause**: longer silence after which one space is added.

## Code table

- International Morse: letters A to Z, digits 0 to 9, and the punctuation `. , ? ' ! / ( ) & : ; = - _ " @`.
- Letters are case-insensitive on input. The composer handles capitalisation.
- Command codes (accelerators for experienced operators, all shown as hints in the action menu):

| Code | Command | Note |
|---|---|---|
| `..--` | Space | Unused in English Morse |
| `.-.-` | Delete last character | Unused in English Morse |
| `---.` | Delete last word | Unused in English Morse |
| `.-.-.` | Speak | The prosign AR, "end of message". Replaces `+` |
| `...---...` | Alarm | SOS keyed as one unbroken sequence |

- A sequence that matches nothing is discarded with clear feedback. It never produces a wrong character.

## Timing

Defaults, all adjustable in Settings and bounded by the limits shown:

| Setting | Default | Range | Adaptive timing |
|---|---|---|---|
| Unit | 240 ms (5 wpm) | 60 to 1200 ms | follows the estimate, shorter or longer |
| Dot/dash threshold | 2 units | follows adaptive estimate | follows the estimate, shorter or longer |
| Long hold threshold | 7 units | 4 to 20 units | may lengthen, never below configured units × configured unit |
| Letter pause | 4 units | 2 to 12 units | may lengthen, never below configured units × configured unit |
| Word pause | 9 units | 6 to 30 units, or off | may lengthen, never below configured units × configured unit |
| Minimum press | 30 ms (keyboard, pointer, gamepad), 250 ms (blink) | 0 to 500 ms | never adapts |

### Adaptive timing

- Keep a short history of recent presses per switch source. Estimate the operator's typical dot and dash lengths from it and place the threshold between them.
- Move estimates gradually. One odd press must not swing the threshold.
- Never move a threshold outside the operator's configured range.
- **Farnsworth spacing.** Adaptation changes how presses are read (the unit estimate and the dot/dash threshold, in both directions within their limits). It may lengthen the long hold, the letter pause and the word pause for a slower operator, but never makes any of them shorter than its configured units × the configured unit. Quick presses never rush the pauses: an operator who keys fast dots and stops to think between letters gets no unwanted spaces. A faster operator shortens the pauses in Settings.
- Adaptation can be switched off, and can be reset to defaults.
- Each switch source has its own timing profile. A blink is slower than a key press.

## Structure

- `codec`: the table, `encode(text)`, `decode(sequence)`.
- `classifier`: press duration to `dot`, `dash` or `long-hold`.
- `adaptive`: timing estimates from press history.
- `keyer`: a reducer over events `down`, `up` and `tick`, each carrying a timestamp. It emits `element`, `character`, `space`, `command`, `long-hold` and `rejected` outputs.
- `scan`: a reducer for menu scanning: `next`, `choose`, `back`, with wrap-around.

Rules:

- No clocks or timers inside the engine. Time arrives in events. The caller schedules ticks.
- No randomness. Same events in, same outputs out.
- Reducers are total: any event in any state returns a valid state.

## Invariants to prove with property-based tests

Write requirements so that each of these becomes a correctness property.

1. **Round trip.** For any text over the supported alphabet, `decode(encode(text))` equals the normalised text.
2. **No collisions.** Every code in the table, including command codes, is unique.
3. **Timing tolerance.** For any text and any unit in range, with adaptation off, the keyer decodes exactly that text whenever all of these hold: every press is within 25 percent of its ideal length; every gap inside a letter is shorter than 75 percent of the letter pause; every gap between letters is at least 1.25 times the letter pause and at most 75 percent of the word pause; every gap between words is at least 1.25 times the word pause.
4. **Convergence.** For any operator whose dashes are at least 2.2 times their dots, and any starting unit in range, once the history holds at least 12 presses with at least 3 dots and 3 dashes among them, the adaptive threshold lies strictly between that operator's dot and dash lengths.
5. **Bounds.** For any press history, adaptive values stay inside the configured limits.
6. **Totality.** For any sequence of events with non-decreasing timestamps, including unmatched ups, repeated downs and zero-length presses, the keyer never throws and never emits output for a press shorter than the minimum press.
7. **One press, one meaning.** For any press duration, exactly one of dot, dash, long hold or ignored results.
8. **Two-switch equivalence.** For any text, keying it in two-switch mode produces the same output as one-switch mode with ideal timing.
9. **Single space.** For any pause length, the word pause adds at most one space, and never at the start of a message.
10. **Scan wraps.** For any list length and any number of `next` events, the highlighted index is always valid, and `n` steps on a list of `n` items returns to the start.
11. **Pause floor (Farnsworth).** For any configuration and any adaptive state, the effective long hold, letter pause and word pause are each at least their configured value (configured units × configured unit).

## Composer invariants

- Delete after adding a character returns the message to what it was.
- Accepting a suggestion leaves the message ending in that word followed by exactly one space.
- Expanding shorthand never changes text before the shorthand token.
- Speaking moves the message to the log unchanged, apart from trimming, and leaves the composer empty.
