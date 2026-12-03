---
inclusion: always
---

# Sounder: product overview

Sounder is a free, installable web app that gives a voice to people who cannot speak or type. The user keys Morse code with a single switch (a key press, a screen tap, a button on an adaptive controller, a deliberate blink) and Sounder turns it into text and speaks it aloud.

It is a Kiroween 2026 entry in the **Resurrection** category. Morse code was retired from maritime service in 1999. Sounder brings it back for the one job nothing has replaced it at: writing with one button.

The name comes from the telegraph sounder, the part of the instrument that turned code into sound.

## Who it is for

- **The operator**: a person with a severe motor or speech impairment (ALS, cerebral palsy, locked-in syndrome, a tracheostomy, recovery after a stroke or surgery) who has one reliable movement. They may tire quickly, may have tremor, and may be using a phone propped on a bed rail.
- **The partner**: the family member, nurse or friend they are talking to. The partner reads the screen from a metre or two away and hears the spoken message.
- **The helper**: whoever sets the device up once. Setup must take under a minute and must not need an account.

Dedicated communication devices are expensive and slow to obtain. Sounder runs in any modern browser on hardware the family already owns.

## Product principles

1. **One switch is enough.** Every feature is fully usable with a single switch. See `one-switch.md`. This rule wins every argument.
2. **Usable in the first minute.** Nobody should have to memorise Morse before saying something. The live Morse tree shows where each press leads.
3. **The app adapts to the person.** Timing is learned from the operator's own rhythm. We never ask them to hit a tempo.
4. **Fewer presses is the main metric.** Suggestions, shorthand and quick phrases exist to cut the number of presses per sentence.
5. **Private and offline.** Nothing the operator writes leaves the device. No accounts, no analytics, no network calls at runtime. Camera frames used for blink input are processed locally and never stored.
6. **Calm, not cute.** This is someone's voice. The interface is warm and dignified. The Halloween connection is the resurrection story, not decoration.

## What it does

### Core (must ship)

- **Keying**: one-switch mode (short press is a dot, longer press is a dash) and two-switch mode (one switch for dots, one for dashes).
- **Switch sources**: keyboard, pointer (mouse, touch, pen) and gamepad buttons, which covers most USB switch interfaces and adaptive controllers.
- **Adaptive timing**: the dot/dash threshold follows the operator's recent presses.
- **Live Morse tree**: a binary tree that lights the current path as the operator keys, so the next press is always visible.
- **Paper tape**: a strip that records dots and dashes as they are keyed, with the decoded letters beneath.
- **Hold meter**: shows a press growing from dot to dash to menu while the switch is held.
- **Message composer**: the current message in large type, with a conversation log of what has been said.
- **Speech**: speaks the message with the browser's built-in speech synthesis.
- **Suggestions**: word completions from a bundled word list plus the operator's own vocabulary.
- **Shorthand**: abbreviations expand to full words and phrases ("pls" to "please", "ty" to "thank you"), in the tradition of telegraph operators.
- **Quick phrases**: a short, editable list of things said often ("Yes", "No", "I need help", "I am in pain").
- **Alarm**: keying SOS sounds an alarm to call a carer.
- **Learn mode**: a guided first minute and short lessons that introduce letters by frequency.
- **Settings**: input source, keying mode, timing, voice, sound, theme, text size, reduced motion.
- **Offline**: installable PWA that works with no connection after first load.

### Stretch (only when core is solid)

- **Blink switch**: a deliberate blink from the webcam as the switch.
- **Sentence expansion**: turn a string of shorthand into a full natural sentence.
- **Ghost operator**: a developer tool (MCP server) that keys Morse into the running app with human-like timing, to test the experience for different motor profiles.

## What it is not

- Not a Morse trainer for radio hobbyists. Speed records and contest practice are out of scope.
- Not a chat app. Sounder speaks to the room; it does not send messages over a network.
- Not a medical device. The About screen says so plainly.

## Voice and wording

- Plain, short, respectful sentences. Address the operator as "you".
- Say "operator" in code and docs, never "patient" or "sufferer".
- Never describe the user as broken or the app as heroic.
- Labels are verbs or plain nouns: "Speak", "Delete", "Phrases". No jokes on controls.
- British or American spelling is fine in content, but be consistent within a screen.
