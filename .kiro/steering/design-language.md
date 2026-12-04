---
inclusion: fileMatch
fileMatchPattern: ["src/ui/**", "src/app/**", "**/*.css", "index.html", "public/**"]
---

# Design language

The feeling is **a telegraph office at night**: one lamp, a brass key, a strip of paper tape. Warm, quiet, precise. It should look like an instrument someone cared about, not like a hackathon demo and not like a Halloween costume.

Every visual choice has to pass two tests: does it help the operator know what their last press did, and can the partner read the message from across the room?

## Colour

Declare these as tokens in `src/ui/theme.css` and use only tokens in components.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#12100E` | App background |
| `--ink-raised` | `#1D1A16` | Panels, menu surfaces |
| `--rule` | `#3A342C` | Hairlines, inactive tree branches |
| `--paper` | `#F2E8D5` | Tape, primary text on dark |
| `--paper-ink` | `#2A2118` | Marks and letters on the tape |
| `--muted` | `#A89F91` | Secondary text |
| `--brass` | `#B8923A` | The key, primary controls, scan highlight border |
| `--signal` | `#FFC247` | Live signal only: the lit tree path, the hold meter, the current element |
| `--alarm` | `#D1432F` | Alarm only. Never decorative |

Rules:

- `--signal` means "this is happening now". Do not use it for static decoration.
- Message and log text is `--paper` on `--ink` (contrast above 7:1).
- Never rely on colour alone. The lit path is also thicker; the scan highlight is also a ring drawn inside the item and a raised background.

### Themes

- **Telegraph** (default): the palette above.
- **High contrast**: pure black background, white text, yellow (`#FFE600`) signal and highlight, no textures.
- **Paper**: light theme using `--paper` as background and `--paper-ink` as text, for bright rooms.

Follow `prefers-color-scheme` and `prefers-contrast` on first run; after that the Settings choice wins.

## Type

| Role | Family | Notes |
|---|---|---|
| Message, log, body, controls | Atkinson Hyperlegible | Designed for low-vision legibility. The partner reads this |
| Tape, code hints, tree labels | IBM Plex Mono | Dots and dashes must align |
| Screen titles only | Fraunces | Sparingly. Never for anything the operator has to read quickly |

- Message text: at least 28 px on phones and 40 px on desktop, scalable in Settings up to 200 percent.
- No all-caps body text. Tape letters are capitals because Morse has no case.
- Draw dots and dashes as shapes (a circle and a bar), not as punctuation characters, wherever they are larger than body text.

## The four signature elements

1. **The key.** A large brass control at the bottom of Compose. It depresses on down and returns on up. On touch devices it is the main target and fills at least a third of the screen. It shows the active switch source.
2. **The hold meter.** While the switch is down, a meter fills through three marked zones: dot, dash, menu. The zone boundaries move with the operator's adaptive thresholds. This is how a beginner learns how long a dash is.
3. **The tape.** A paper strip that advances while the operator keys. Each press inks a dot or a bar; the decoded letter prints beneath when it commits. Rejected sequences are struck through. The tape is a record of the last few seconds, never the only place information appears.
4. **The tree.** A binary tree with the root at the top. A dot goes left, a dash goes right. The current node and the path to it are lit in `--signal`; the two possible next letters are emphasised. Four levels for letters are always visible; digits and punctuation appear when the path goes deeper.

The pause before a letter commits is shown as a small draining ring beside the current sequence, so the operator can see how long they have.

## Layout

- Compose is a single screen with no scrolling: log at the top, message, tree, tape, suggestions, key.
- Design for 360 by 640 first, then scale up. On wide screens the tree and the log sit side by side.
- Generous spacing. One clear focal point at a time.
- Scan highlight: a 4 px `--brass` ring drawn inside the item's own box, a raised background and a pointer mark. It never changes the item's size or position, so a list does not shift when the highlight moves. It must be obvious from two metres.

## Motion

- Motion only reports state: the key moving, the meter filling, the tape advancing, the path lighting.
- Keep transitions under 150 ms so feedback feels instant. No easing that delays the response to a press.
- With reduced motion on, the tape steps instead of gliding, the meter fills in discrete zones, and nothing pulses or glows.
- Nothing flashes more than three times a second.

## Signature moments

Three short moments confirm a state that the text already shows. None carries information of its own, none takes a press or covers a scan target, and none is on the press path.

- **Ink stamp** (150 ms): a printed letter settles onto the tape.
- **Paper slip** (300 ms): a spoken message lifts from the message line towards the log, after Speak has begun and the log entry is shown.
- **Lamp glow** (150 ms): a soft light behind the lit path of the tree, in addition to the thicker path.

With reduced motion on, none is drawn. The glow is also absent in High contrast.

## Sound

- **Tone** (default): a sine sidetone around 620 Hz while the switch is down, with 5 ms attack and release so it never clicks.
- **Sounder**: a short click on down and a lower clack on up, like the instrument the app is named after.
- **Off**.
- Distinct, quiet cues for letter committed, sequence rejected, menu opened and item chosen. Each has a matching visual cue.
- The alarm is loud, slow and unmistakable, with a full-screen message in plain words.

## Tone of the copy

- Short labels, sentence case, no exclamation marks.
- The first screen tells the story in two lines and gets out of the way: the key fell silent in 1999; press the space bar, or click the brass key (touch the brass key on a touch device).
- Empty states teach: an empty message line shows how to make the first letter.
- Errors say what happened and what to do next, in one sentence.

## Do not

- No skeuomorphic clutter: no wood grain, rivets, fake screws or sepia photos.
- No ghosts, pumpkins, cobwebs or dripping type in the main interface.
- No modal that the switch cannot close.
- No icon without a text label.
