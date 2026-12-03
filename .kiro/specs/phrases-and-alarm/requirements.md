# Requirements Document

## Introduction

This spec adds two features to Sounder: Quick phrases and the Alarm.

- **Quick phrases**: a Phrases screen, reached from the Action_Menu, with a scan list of short messages the operator can speak with a few presses. The operator can add the current Compose message as a phrase, move a phrase up, delete a phrase and restore the default list, all with the switch. Phrases persist under `sounder:v1:`.
- **Alarm**: keying SOS as one unbroken sequence, or choosing Alarm in the Action_Menu, shows a full-screen overlay above any screen, sounds a loud two-tone alarm and speaks "I need help" once. A long hold on the switch, or the Stop alarm button for the carer, stops it.

The spec builds on what exists: the engine command code `cmd:alarm` (`...---...`), the Composer's `alarm-requested` event, the Compose_Controller's `onAlarm` subscription, the Menu_Item_Registry, the engine Scan reducer and classifier, the Speaker and Sound_Service interfaces in `src/speech`, the `--alarm` token in `src/ui/theme.css`, the three theme classes, and the Space-only e2e helpers with the fake clock and fake `speechSynthesis`. It assumes the pending follow-ups in earlier specs are done: the Farnsworth pause floor, the removal of `SAFE_PAUSE` from the e2e helpers, finished-word suggestions and the capital pronoun I.

Every requirement follows `one-switch.md`. Tap, hold and long hold are the only gestures. Each screen and list below has a declared switch path, a Back item, and a long hold that goes back one level.

### Switch path summary

- **Phrases_Screen**. Reach: long hold in Compose opens the Action_Menu, taps move to Phrases, a hold chooses it. Move: tap moves to the next item, wrapping. Act: hold chooses (speaks a phrase, or runs Add current message, Edit phrases or Back). Leave: long hold, or choose Back, returns to Compose.
- **Edit_List**. Reach: choose Edit phrases on the Phrases_Screen. Items: every phrase, then Restore defaults, then Back. Leave: long hold or Back returns to the Phrases_Screen.
- **Phrase_Actions**. Reach: choose a phrase in the Edit_List. Items: Move up, Delete, Back. Leave: long hold or Back returns to the Edit_List.
- **Confirmation_Step** (Delete and Restore defaults). Items: Cancel (highlighted first), then the confirm item. Leave: long hold or Cancel returns to the list it came from.
- **Alarm_Overlay**. Reach: SOS keyed in Compose, or Alarm chosen in the Action_Menu. While it shows, tap and hold do nothing. Leave: a long hold stops the alarm and returns to the screen beneath.

### Decisions made in this spec (please confirm)

1. **Press count.** On the Phrases_Screen, the first phrase highlighted is spoken with one hold, the second with one tap and one hold, the third with two taps and one hold. So "Yes", "No" and "Thank you" take one, two and three presses. Reaching the Phrases_Screen from Compose costs a long hold, three taps (Space, Delete, Speak, then Phrases) plus one tap per suggestion shown in the menu, and a hold: 5 to 8 presses. Because the operator stays on the Phrases_Screen after speaking (decision 2), each further phrase in the same conversation costs only one to three presses.
2. **After speaking a phrase** the operator stays on the Phrases_Screen with the spoken phrase still highlighted, so saying it again is one hold. A long hold returns to Compose.
3. **Add current message.** The stored phrase is the Compose Message, trimmed, with runs of spaces collapsed to one space. The phrase is added at the end of the phrase list, so existing phrases keep their positions. The Compose Message stays unchanged. The item is unavailable, with the reason shown, when the Message is empty, when the Message is already a phrase (compared without regard to case), when the Message is longer than 120 characters, or when the list already holds 30 phrases.
4. **Move up on the first phrase** is shown as unavailable with the reason "Already first". It does not wrap to the bottom.
5. **Edit path.** Choosing a phrase in the Edit_List opens Phrase_Actions (Move up, Delete, Back). After Move up the operator stays on Move up, so repeated holds keep moving the same phrase.
6. **Restore defaults** replaces the whole list with the nine defaults and removes phrases the operator added. The Confirmation_Step says so.
7. **The Alarm menu item.** The Menu_Item_Registry has no "More" section today. This spec puts Alarm after Clear learned words and before Close (order 900), with the SOS code as its hint. Choosing it raises the alarm at once, with no Confirmation_Step, because raising an alarm is not destructive and must be fast.
8. **Stopping the alarm.** The alarm stops as soon as a press that began while the alarm was showing reaches the operator's effective long hold, while the switch is still down. The operator can let go as soon as the sound stops. The release of that press is ignored. Taps and holds shorter than a long hold never stop it. A press that began before the alarm appeared is ignored for its whole length, even if it lasts past the long hold.
9. **Feedback during the alarm.** A press during the alarm shows a hold-to-stop meter. The sidetone and sounder clicks are silent while the alarm sounds, so nothing competes with the alarm.
10. **The Stop alarm button** is a pointer and Enter control for the carer. The switch key never activates it. The rest of the overlay is a pointer switch target, so an operator who uses a touch screen can still long hold. Because a distressed tap could land on the button, the button sits at the top of the overlay, away from where the Brass_Key was.
11. **Announcements.** Raising the alarm is announced once through an assertive alert, because it is urgent. Stopping is announced politely.
12. **What is logged.** Speaking a phrase adds the phrase to the Conversation_Log but does not teach the Learned_Vocabulary, because the operator did not key it. The alarm's spoken "I need help" is not added to the Conversation_Log.
13. **Reach from other screens.** The Alarm_Overlay renders above every screen value (welcome, compose, learn, phrases, settings, about). In this spec SOS and the Alarm item are available in Compose. From the Phrases_Screen the operator gets there with one long hold back to Compose. Later screens must keep a path to the alarm. An Alarm item could also go in the Phrases list; this spec does not add one.
14. **Brass_Key on the Phrases_Screen.** The Phrases_Screen keeps the Brass_Key and the Hold_Meter at the bottom, as Compose does, so that a touch operator has a switch target and every press has visible feedback. The Hold_Meter zones are labelled Next, Choose and Back.
15. **Alarm colour contrast.** In the Telegraph theme `--alarm` (#D1432F) on `--ink` (#12100E) is about 4.1:1. That passes WCAG AA for large text (3:1) but not normal text, so only the very large "Help needed" heading uses `--alarm`. The instruction line uses `--paper`.
16. **Device volume.** "Full volume" means full gain in the app. The device's own volume still applies, and a web page cannot detect or change it.

## Glossary

- **Operator**: the person who keys with the switch.
- **Partner**: the person the operator talks to.
- **Carer**: a partner who responds to the alarm.
- **Switch**: any switch source (keyboard, pointer, gamepad, blink) reporting down and up through the Switch_Hub.
- **Switch_Hub**: the object created by `createSwitchHub` in `src/input`.
- **Press**: one switch down followed by its matching up.
- **Tap**, **Hold**, **Long_Hold**: a Press classified by the engine classifier as dot, dash or long hold, using the Effective_Timing of the Press's source. In two-switch mode the dot switch gives Tap, the dash switch gives Hold, and a long hold on either switch is a Long_Hold.
- **Effective_Timing**: the result of `effectiveTiming(config, adaptive)` for one switch source, using the per-source TimingConfig and adaptive state held for the session. Its long hold is never shorter than the configured long hold.
- **Effective_Long_Hold**: the long-hold threshold in milliseconds of the Effective_Timing of a Press's source.
- **Session_State**: the in-memory state that lives for the page's lifetime: the Composer_State (Message, Conversation_Log, Tape_History) and the per-source TimingConfig and adaptive state.
- **Composer**: the pure reducer module in `src/compose`.
- **Message**: the text being composed in Compose and not yet spoken.
- **Conversation_Log**: the ordered list of spoken messages, each with its text and a timestamp.
- **Learned_Vocabulary**: the words and word pairs the vocabulary store learns from spoken Compose messages.
- **Compose_Screen**: the existing Compose screen in `src/ui/compose`.
- **Keyer**: the engine reducer `keyerReduce` that turns switch events into Keyer outputs.
- **Header**: the existing Compose header with the wordmark and the status chips.
- **Content_Column**: the single centred column with 16 px gutters defined by the compose-design-pass spec.
- **Compose_Controller**: the existing module that connects the Switch_Hub, Keyer, Scan reducer, Composer, Speaker and Sound_Service for Compose.
- **Action_Menu**: the Compose scan list opened by a Long_Hold.
- **Menu_Item_Registry**: the ordered collection of Action_Menu items in `src/ui/compose/menu-registry.ts`.
- **App**: the app shell in `src/app` that holds the single `screen` value.
- **Phrase**: a short stored message, a non-empty string of at most 120 characters with no leading, trailing or repeated spaces.
- **Phrase_List**: the ordered list of Phrases, with at most 30 entries.
- **Default_Phrases**: the nine Phrases, in this order: "Yes", "No", "Thank you", "I need help", "I am in pain", "I am thirsty", "I need the bathroom", "Please wait", "I love you".
- **Phrase_Key**: the form of a text used to detect duplicates: trimmed, runs of spaces collapsed to one, and lower-cased.
- **Phrase_Ops**: the pure functions over a Phrase_List: add, move up, delete and restore defaults.
- **Phrases_Store**: the persisted store in `src/state` that holds the Phrase_List.
- **Phrases_Screen**: the new screen in `src/ui/phrases` showing the Phrases_List_View.
- **Phrases_List_View**: the scan list on the Phrases_Screen: each Phrase, then Add current message, Edit phrases and Back.
- **Edit_List**: the scan list for editing: each Phrase, then Restore defaults and Back.
- **Phrase_Actions**: the scan list for one chosen Phrase: Move up, Delete and Back.
- **Confirmation_Step**: a two-item scan list, Cancel then a confirm item, that guards a destructive action.
- **Phrases_Controller**: the wiring that connects the Switch_Hub, the classifier, the Scan reducer, the Phrases_Store, the Composer, the Speaker and the Sound_Service for the Phrases_Screen.
- **Scan_Highlight**: the shared highlight of the scanned item: a 4 px `--brass` border, a scale-up of the item and a pointer mark.
- **Unavailable_Item**: a scan item that stays in the scan order, is marked "Unavailable" in text, shows its reason in text, and does nothing when chosen except announce the reason.
- **Brass_Key**: the large on-screen pointer switch target.
- **Hold_Meter**: the meter that fills while the switch is down and marks three zones.
- **Speaker**: the interface in `src/speech` with `speak(text)`, `cancel()` and `isAvailable()`.
- **Sound_Service**: the interface in `src/speech` that produces sidetone, sounder, Cue and alarm sounds through the Web Audio API.
- **Sound_Mode**: the setting with the values `tone`, `sounder` and `off`.
- **Cue**: one of the short sounds letter committed, rejected, menu opened and item chosen.
- **Alarm**: the state in which the Alarm_Overlay is shown and the Alarm_Sound plays.
- **Alarm_Machine**: the pure reducer that decides when the Alarm is raised and stopped, from events that carry timestamps.
- **Alarm_Overlay**: the full-screen overlay shown during the Alarm.
- **Alarm_Sound**: the two-tone alarm pattern played by the Sound_Service.
- **Alarm_Sound_Status**: the Sound_Service's report on the Alarm_Sound: `playing`, `blocked` (the audio context exists but is not running) or `unavailable` (no audio context).
- **Stop_Button**: the button labelled "Stop alarm" on the Alarm_Overlay.
- **Stop_Meter**: the meter on the Alarm_Overlay that fills toward the Effective_Long_Hold while the switch is down.
- **Pre_Alarm_Press**: a Press whose down arrived before the Alarm was raised.
- **Live_Region**: a polite `aria-live` region.
- **Alert_Region**: an assertive live region with `role="alert"`.
- **Reduced_Motion**: the state in which `prefers-reduced-motion` is set or the in-app reduced motion setting is on.
- **Scheduler**: the injected frame scheduler; **Clock**: the injected monotonic clock; **Wall_Clock**: the injected epoch clock.
- **Fake_Clock**: Playwright's installed clock used by the e2e tests.
- **Fake_Speech**: the fake `speechSynthesis` installed by `tests/e2e/helpers/fake-speech.ts`.
- **Theme**: one of Telegraph (default), High contrast (`theme-high-contrast`) and Paper (`theme-paper`).

## Requirements

### Requirement 1: Phrases in the Action_Menu

**User Story:** As an operator, I want Phrases right after Speak in the menu, so that I reach my common messages with few presses.

#### Acceptance Criteria

1. THE Menu_Item_Registry SHALL provide a Phrases item labelled "Phrases" with an order position after Speak (30) and before Clear message (40).
2. WHEN the Phrases item is chosen, THE Compose_Controller SHALL close the Action_Menu, play the "item chosen" Cue, and THE App SHALL show the Phrases_Screen.
3. WHILE no suggestions are shown in the Action_Menu, THE Action_Menu SHALL list Space, Delete, Speak, Phrases, Clear message, Clear learned words, Alarm and Close in that order.
4. THE Action_Menu SHALL show the Phrases item without a change to the Action_Menu component.

### Requirement 2: Session continuity across screens

**User Story:** As an operator, I want my unfinished message, my log and my timing kept when I visit Phrases, so that nothing I wrote or learned is lost.

#### Acceptance Criteria

1. WHEN the App changes from the Compose_Screen to another screen and back, THE App SHALL keep the Message, the Conversation_Log and the per-source TimingConfig and adaptive state unchanged.
2. WHEN the App shows the Compose_Screen after another screen, THE Compose_Controller SHALL start the Keyer from an initial Keyer state with no pending sequence and no armed word space.
3. WHEN the App changes screen while a Press is in progress, THE screen being shown SHALL ignore the "up" event that ends that Press.
4. THE Phrases_Controller SHALL classify each Press with the same Effective_Timing for the Press's source that the Compose_Controller uses.
5. THE Phrases_Controller SHALL leave the adaptive state unchanged, as the Action_Menu does.

### Requirement 3: Phrases_Screen layout

**User Story:** As a partner, I want the phrases large and clear, so that I can read the highlighted phrase from two metres away.

#### Acceptance Criteria

1. THE Phrases_Screen SHALL show the same Header, Content_Column, gutters, spacing scale and type scale as the Compose_Screen, with the screen title "Phrases".
2. THE Phrases_Screen SHALL render each Phrase in Atkinson Hyperlegible at no less than 28 px on a phone viewport and no less than 40 px on a desktop viewport, scaled by the text size setting.
3. THE Phrases_Screen SHALL wrap a long Phrase onto further lines and SHALL show every Phrase without truncation.
4. THE Phrases_Screen SHALL render Phrase text in `--paper` on `--ink` with a contrast ratio of at least 7:1 in the Telegraph Theme.
5. THE Phrases_Screen SHALL show exactly one highlighted item at a time using the Scan_Highlight.
6. WHEN the highlight moves to an item that is outside the visible list area, THE Phrases_Screen SHALL bring the whole highlighted item into view with no pointer or scroll input.
7. THE Phrases_Screen SHALL show the Brass_Key and the Hold_Meter at the bottom, with the Brass_Key filling at least one third of the viewport height at a 360 by 640 pixel viewport.
8. THE Phrases_Screen SHALL label the Hold_Meter zones "Next", "Choose" and "Back", with the zone boundaries at the effective dot/dash threshold and the Effective_Long_Hold of the active source.
9. WHILE the Phrase_List is empty, THE Phrases_Screen SHALL show a line explaining that phrases can be added from the current message.
10. THE Phrases_Screen SHALL use colour tokens from `src/ui/theme.css` and no literal colour values.

### Requirement 4: Phrases_Screen switch path

**User Story:** As an operator, I want to move through the phrases and leave with the same switch, so that I need no other input.

#### Acceptance Criteria

1. WHEN the Phrases_Screen is shown from the Action_Menu, THE Phrases_Screen SHALL list each Phrase in Phrase_List order, then "Add current message", "Edit phrases" and "Back", with the first item highlighted.
2. WHILE the Phrases_Screen is shown, WHEN a Tap occurs, THE Phrases_Controller SHALL move the highlight to the next item.
3. WHEN the highlight moves past the last item, THE Phrases_Controller SHALL wrap the highlight to the first item.
4. WHILE the Phrases_Screen is shown, WHEN a Hold occurs, THE Phrases_Controller SHALL choose the highlighted item.
5. WHILE the Phrases_Screen is shown, WHEN a Long_Hold occurs, THE App SHALL show the Compose_Screen.
6. WHEN "Back" is chosen on the Phrases_Screen, THE App SHALL show the Compose_Screen.
7. WHILE the Phrases_Screen is shown, WHEN a Press is classified as ignored, THE Phrases_Controller SHALL leave the highlight unchanged.
8. WHEN a switch down or up arrives on the Phrases_Screen, THE Phrases_Screen SHALL show the Brass_Key moving within one animation frame, and THE Sound_Service SHALL play the switch sound of the current Sound_Mode.
9. THE Phrases_Screen SHALL stay open with its highlight in place until the operator acts, with no timer that moves the highlight or leaves the screen.
10. THE Phrases_Controller SHALL take every timestamp from the injected Clock and every frame from the injected Scheduler.

### Requirement 5: Speaking a phrase

**User Story:** As an operator, I want to speak a phrase with one hold, so that I can answer quickly.

#### Acceptance Criteria

1. WHEN a Phrase is chosen on the Phrases_Screen, THE Phrases_Controller SHALL call `speak` on the Speaker with the Phrase text.
2. WHEN a Phrase is chosen on the Phrases_Screen, THE Composer SHALL append an entry with the Phrase text and the Wall_Clock time to the Conversation_Log, and SHALL leave the Message unchanged.
3. WHEN a Phrase is chosen on the Phrases_Screen, THE Phrases_Screen SHALL stay shown with the same Phrase highlighted.
4. WHEN a Phrase is spoken from the Phrases_Screen, THE Phrases_Screen SHALL show the spoken Phrase in large type in a "Last said" line that stays until the next Phrase is spoken or the screen is left.
5. WHEN a Phrase is spoken from the Phrases_Screen, THE Phrases_Screen SHALL announce the spoken Phrase through a Live_Region.
6. WHEN a Phrase is spoken from the Phrases_Screen, THE Learned_Vocabulary SHALL stay unchanged.
7. IF `isAvailable()` of the Speaker is false, THEN THE Phrases_Screen SHALL show a visible, persistent one-line explanation that this device cannot speak aloud, and SHALL still log the Phrase and show it in the "Last said" line.
8. WHEN a Phrase is chosen, THE Sound_Service SHALL play the "item chosen" Cue.

### Requirement 6: Add current message

**User Story:** As an operator, I want to save what I just wrote as a phrase, so that I can say it again with a few presses.

#### Acceptance Criteria

1. WHEN "Add current message" is chosen and the item is available, THE Phrases_Store SHALL append the Message, trimmed and with runs of spaces collapsed to one space, to the end of the Phrase_List.
2. WHEN a Phrase is added, THE Phrases_Screen SHALL highlight the new Phrase and SHALL announce "Added" followed by the Phrase through a Live_Region.
3. WHEN a Phrase is added, THE Composer SHALL leave the Message unchanged.
4. IF the trimmed Message is empty, THEN THE Phrases_Screen SHALL show "Add current message" as an Unavailable_Item with the reason "Nothing to add. Write a message in Compose first."
5. IF the Phrase_Key of the Message equals the Phrase_Key of a Phrase in the Phrase_List, THEN THE Phrases_Screen SHALL show "Add current message" as an Unavailable_Item with the reason "Already in your phrases."
6. IF the trimmed Message is longer than 120 characters, THEN THE Phrases_Screen SHALL show "Add current message" as an Unavailable_Item with the reason "Too long. A phrase can have up to 120 characters."
7. IF the Phrase_List holds 30 Phrases, THEN THE Phrases_Screen SHALL show "Add current message" as an Unavailable_Item with the reason "Your list is full. Delete a phrase first."
8. IF more than one reason in criteria 4 to 7 applies, THEN THE Phrases_Screen SHALL show the first applicable reason in the order of criteria 4, 5, 6 and 7.
9. WHEN an Unavailable_Item is chosen, THE Phrases_Controller SHALL announce the item's reason through a Live_Region, SHALL play the "rejected" Cue, and SHALL leave the Phrase_List and the highlight unchanged.
10. WHILE the Phrases_Screen is shown, THE Phrases_Screen SHALL show the reason of each Unavailable_Item as visible text next to its label, marked "Unavailable" in text so that the state does not rely on colour alone.

### Requirement 7: Edit_List switch path

**User Story:** As an operator, I want to edit my phrases with the switch, so that I keep the list in the order I use it.

#### Acceptance Criteria

1. WHEN "Edit phrases" is chosen, THE Phrases_Screen SHALL show the Edit_List with the title "Edit phrases", listing each Phrase in Phrase_List order, then "Restore defaults" and "Back", with the first item highlighted.
2. WHILE the Edit_List is shown, WHEN a Tap occurs, THE Phrases_Controller SHALL move the highlight to the next item, wrapping after the last item.
3. WHEN a Phrase is chosen in the Edit_List, THE Phrases_Screen SHALL show the Phrase_Actions for that Phrase, titled with the Phrase text, listing "Move up", "Delete" and "Back", with "Move up" highlighted.
4. WHEN "Back" is chosen or a Long_Hold occurs in the Edit_List, THE Phrases_Screen SHALL show the Phrases_List_View with "Edit phrases" highlighted.
5. WHEN "Back" is chosen or a Long_Hold occurs in the Phrase_Actions, THE Phrases_Screen SHALL show the Edit_List with the same Phrase highlighted.
6. WHEN the Edit_List, the Phrase_Actions or a Confirmation_Step is shown, THE Phrases_Screen SHALL announce its title and the highlighted item through a Live_Region.
7. WHEN the highlight moves in the Phrases_List_View, the Edit_List, the Phrase_Actions or a Confirmation_Step, THE Phrases_Screen SHALL announce the highlighted item's label, and the reason for an Unavailable_Item, through a Live_Region.
8. WHILE the Edit_List is shown, THE Phrases_Screen SHALL speak no Phrase when a Phrase is chosen.

### Requirement 8: Move up

**User Story:** As an operator, I want to move a phrase up, so that the phrases I use most take the fewest presses.

#### Acceptance Criteria

1. WHEN "Move up" is chosen for the Phrase at position i greater than 1, THE Phrases_Store SHALL swap the Phrase with the Phrase at position i − 1 and SHALL leave every other Phrase in place.
2. WHEN a Phrase has been moved up, THE Phrases_Screen SHALL keep the Phrase_Actions for the same Phrase shown with "Move up" highlighted, and SHALL announce "Moved up" with the Phrase's new position and the list length, for example "Moved up. 2 of 9".
3. WHILE the Phrase_Actions are shown for the first Phrase in the Phrase_List, THE Phrases_Screen SHALL show "Move up" as an Unavailable_Item with the reason "Already first."

### Requirement 9: Delete a phrase

**User Story:** As an operator, I want to delete a phrase I no longer need, with a check first, so that I do not lose one by mistake.

#### Acceptance Criteria

1. WHEN "Delete" is chosen in the Phrase_Actions, THE Phrases_Screen SHALL show a Confirmation_Step titled with "Delete" and the quoted Phrase, listing "Cancel" and then "Delete", with "Cancel" highlighted.
2. WHEN "Delete" is chosen in that Confirmation_Step, THE Phrases_Store SHALL remove that Phrase and SHALL keep the order of the other Phrases.
3. WHEN a Phrase has been deleted, THE Phrases_Screen SHALL show the Edit_List with the item now at the deleted Phrase's position highlighted, and SHALL announce "Deleted" followed by the Phrase through a Live_Region.
4. WHEN "Cancel" is chosen or a Long_Hold occurs in that Confirmation_Step, THE Phrases_Screen SHALL show the Phrase_Actions with "Delete" highlighted and SHALL leave the Phrase_List unchanged.

### Requirement 10: Restore defaults

**User Story:** As a helper, I want to restore the default phrases, with a check first, so that a muddled list can be fixed.

#### Acceptance Criteria

1. WHEN "Restore defaults" is chosen in the Edit_List, THE Phrases_Screen SHALL show a Confirmation_Step titled "Restore the default phrases? Phrases you added will be removed.", listing "Cancel" and then "Restore defaults", with "Cancel" highlighted.
2. WHEN "Restore defaults" is chosen in that Confirmation_Step, THE Phrases_Store SHALL replace the Phrase_List with the Default_Phrases.
3. WHEN the defaults have been restored, THE Phrases_Screen SHALL show the Edit_List with the first item highlighted and SHALL announce "Default phrases restored" through a Live_Region.
4. WHEN "Cancel" is chosen or a Long_Hold occurs in that Confirmation_Step, THE Phrases_Screen SHALL show the Edit_List with "Restore defaults" highlighted and SHALL leave the Phrase_List unchanged.

### Requirement 11: Phrase list operations

**User Story:** As a maintainer, I want the phrase list rules in pure functions, so that they can be proved with properties.

#### Acceptance Criteria

1. THE Phrase_Ops SHALL be pure functions with no React, DOM, storage, clock or randomness, and SHALL return a new Phrase_List without changing the input.
2. WHEN add is applied with a text whose normalised form is a valid Phrase, whose Phrase_Key matches no Phrase in the list, and the list holds fewer than 30 Phrases, THE Phrase_Ops SHALL return the list with the normalised text appended at the end.
3. IF add is applied with a text that is empty after trimming, longer than 120 characters after normalising, a duplicate by Phrase_Key, or to a list of 30 Phrases, THEN THE Phrase_Ops SHALL return the list unchanged together with the reason.
4. WHEN move up is applied at position 1 or at a position outside the list, THE Phrase_Ops SHALL return the list unchanged.
5. IF delete is applied at a position outside the list, THEN THE Phrase_Ops SHALL return the list unchanged.
6. FOR ALL sequences of add, move up and delete operations starting from the Default_Phrases, THE Phrase_Ops SHALL produce a Phrase_List in which no two Phrases share a Phrase_Key.
7. FOR ALL Phrase_Lists and positions, move up SHALL return a list holding exactly the same Phrases as its input, in a possibly different order.
8. FOR ALL sequences of add, move up and delete operations, THE Phrase_Ops SHALL change the list length only on an accepted add (by +1) and on a delete at a valid position (by −1).
9. FOR ALL Phrase_Lists, restore defaults SHALL return a list equal to the Default_Phrases.
10. FOR ALL sequences of operations, every Phrase in the resulting list SHALL be non-empty, at most 120 characters, free of leading, trailing and repeated spaces, and the list SHALL hold at most 30 Phrases.

### Requirement 12: Phrase persistence

**User Story:** As a helper, I want the phrases kept on the device, so that the operator's list is there next time.

#### Acceptance Criteria

1. THE Phrases_Store SHALL persist the Phrase_List to localStorage under the key `sounder:v1:phrases`, with a version number and a migration function.
2. WHEN the Phrase_List changes, THE Phrases_Store SHALL write the new Phrase_List to localStorage.
3. WHEN no stored Phrase_List exists, THE Phrases_Store SHALL start with the Default_Phrases.
4. WHEN a stored Phrase_List is an empty list, THE Phrases_Store SHALL start with an empty Phrase_List.
5. IF stored entries are not strings, are empty after trimming, are longer than 120 characters, or repeat an earlier entry's Phrase_Key, THEN THE Phrases_Store SHALL drop those entries, keep the rest in order, and keep at most the first 30.
6. IF the stored value is malformed, THEN THE Phrases_Store SHALL start with the Default_Phrases.
7. IF the stored version is newer than the version the Phrases_Store knows, THEN THE Phrases_Store SHALL use the Default_Phrases in memory and SHALL leave the stored value unchanged.
8. IF writing to localStorage fails, THEN THE Phrases_Store SHALL keep the Phrase_List in memory, and THE Phrases_Screen SHALL show a visible, persistent line saying that phrases cannot be saved on this device and will be lost when the page closes.
9. FOR ALL valid Phrase_Lists, serialising then parsing SHALL produce an equal Phrase_List (round trip).
10. FOR ALL stored values, parsing SHALL return a Phrase_List that meets Requirement 11.10 and SHALL not throw.
11. THE Phrases_Store SHALL import no code from `src/ui` and SHALL be used by other code through its interface.

### Requirement 13: Raising the alarm

**User Story:** As an operator, I want SOS or the Alarm item to call a carer, so that I can get help in an emergency.

#### Acceptance Criteria

1. WHEN the Compose_Controller reports an alarm request from the keyed `...---...` sequence, THE App SHALL raise the Alarm.
2. THE Menu_Item_Registry SHALL provide an Alarm item labelled "Alarm" with the `cmd:alarm` hint, at order 900, after Clear learned words and before Close.
3. WHEN the Alarm item is chosen, THE Compose_Controller SHALL close the Action_Menu and THE App SHALL raise the Alarm.
4. WHEN the Alarm is raised from keyed SOS, THE Composer SHALL leave the Message unchanged, with no character and no space appended.
5. WHEN the Alarm is raised, THE Compose_Controller SHALL discard any pending Keyer sequence and armed word space.
6. WHEN the Alarm is raised from keyed SOS, THE Learned_Vocabulary SHALL stay unchanged.
7. WHILE the Alarm is active, WHEN another alarm request arrives, THE Alarm_Machine SHALL keep the one active Alarm and SHALL start no second Alarm_Sound and no second announcement.
8. THE App SHALL render the Alarm_Overlay above whichever screen is shown, for each of the screen values welcome, compose, learn, phrases, settings and about.
9. THE App SHALL expose one way to raise the Alarm that any screen can call.

### Requirement 14: Alarm overlay

**User Story:** As a carer, I want an unmistakable full-screen message, so that I know at once that the operator needs help.

#### Acceptance Criteria

1. WHILE the Alarm is active, THE Alarm_Overlay SHALL cover the whole viewport above every screen element, with an `--ink` background.
2. THE Alarm_Overlay SHALL show the heading "Help needed" in `--alarm`, in Atkinson Hyperlegible, at no less than 64 px on a phone viewport and no less than 120 px on a desktop viewport.
3. THE Alarm_Overlay SHALL wrap the heading between words when it does not fit on one line and SHALL show it without truncation at a 360 pixel wide viewport.
4. THE Alarm_Overlay SHALL show one line in `--paper`, reading "To stop the alarm, long hold the switch or press Stop alarm."
5. THE Alarm_Overlay SHALL show the Stop_Button with the visible text label "Stop alarm", at least 48 by 48 CSS pixels, at the top of the overlay.
6. THE Alarm_Overlay SHALL be exposed as a modal `alertdialog` named by the "Help needed" heading, and SHALL make the screen beneath inert and hidden from assistive technology while the Alarm is active.
7. WHEN the Alarm is raised, THE Alarm_Overlay SHALL move focus into the overlay.
8. THE Alarm_Overlay SHALL meet WCAG 2.2 AA colour contrast in each Theme.
9. THE Alarm_Overlay SHALL use colour tokens from `src/ui/theme.css`, with `--alarm` used for the alarm heading and alarm indicators only.

### Requirement 15: Alarm sound

**User Story:** As a carer, I want a loud, slow, two-tone alarm, so that I hear it from another room.

#### Acceptance Criteria

1. WHEN the Alarm is raised, THE Sound_Service SHALL start the Alarm_Sound.
2. THE Alarm_Sound SHALL alternate a high tone between 800 Hz and 1000 Hz with a low tone at least 200 Hz lower, each tone lasting 500 ms ± 50 ms, for a full cycle of 1000 ms ± 100 ms.
3. THE Alarm_Sound SHALL play at the Sound_Service's full output gain of 1.0 for every Sound_Mode, including `off`.
4. THE Alarm_Sound SHALL ramp its gain over at least 5 ms at each tone change, start and stop, so that it produces no clicks.
5. WHILE the Alarm is active, THE Sound_Service SHALL repeat the Alarm_Sound cycle until the Alarm is stopped.
6. WHEN the Alarm is raised, THE Sound_Service SHALL stop any sidetone that is playing.
7. WHILE the Alarm is active, THE Sound_Service SHALL play no sidetone, no sounder click and no Cue.
8. THE Sound_Service SHALL time the Alarm_Sound with the audio context's own clock and SHALL not call `setTimeout`, `setInterval`, `Date.now()` or `performance.now()`.
9. THE Sound_Service SHALL report the Alarm_Sound_Status to subscribers.

### Requirement 16: Alarm speech

**User Story:** As an operator, I want the device to say "I need help" when the alarm starts, so that a carer nearby knows what is wrong.

#### Acceptance Criteria

1. WHEN the Alarm is raised and `isAvailable()` of the Speaker is true, THE App SHALL call `speak("I need help")` on the Speaker once, after the Alarm_Overlay has been shown.
2. WHILE the Alarm is active, THE App SHALL make no further call to `speak`.
3. WHEN the Alarm is stopped, THE App SHALL call `cancel()` on the Speaker.
4. WHEN the Alarm speaks "I need help", THE Conversation_Log SHALL stay unchanged.

### Requirement 17: The switch during the alarm

**User Story:** As an operator in distress, I want only a deliberate long hold to stop the alarm, so that pressing again and again does not stop it by accident.

#### Acceptance Criteria

1. WHILE the Alarm is active, THE App SHALL deliver no switch event to the screen beneath the Alarm_Overlay.
2. WHILE the Alarm is active, WHEN a Press that began while the Alarm was active has been held for the Effective_Long_Hold of its source, THE Alarm_Machine SHALL stop the Alarm while the switch is still down.
3. WHILE the Alarm is active, WHEN a Press ends before reaching the Effective_Long_Hold, THE Alarm_Machine SHALL keep the Alarm active.
4. IF a Pre_Alarm_Press is in progress when the Alarm is raised, THEN THE Alarm_Machine SHALL ignore that Press for its whole length, including its "up" event, whatever its duration.
5. WHEN the "up" event that ends the Press that stopped the Alarm arrives, THE App SHALL ignore the event, and the screen beneath SHALL not receive it.
6. WHILE the Alarm is active, THE App SHALL leave the per-source adaptive state unchanged.
7. WHILE the Alarm is active and the switch is down for a Press that began during the Alarm, THE Alarm_Overlay SHALL show the Stop_Meter filling toward the Effective_Long_Hold, with the text "Keep holding to stop".
8. WHILE the switch is down during the Alarm, THE App SHALL schedule the checks that detect the Effective_Long_Hold through the injected Scheduler and take their timestamps from the injected Clock.
9. WHILE the keying mode is two-switch, THE Alarm_Machine SHALL stop the Alarm on a Long_Hold of either switch.
10. WHILE the Alarm is active, THE Alarm_Overlay outside the Stop_Button SHALL be a pointer switch target, so that a pointer operator can long hold anywhere on the overlay.
11. WHEN a switch down arrives during the Alarm, THE Sound_Service SHALL try to resume the audio context.
12. IF the window loses focus or the tab is hidden while the switch is down during the Alarm, THEN THE Alarm_Machine SHALL treat the Press as ended without stopping the Alarm.

### Requirement 18: The Stop_Button

**User Story:** As a carer, I want a clearly labelled button to stop the alarm, so that I can silence it once I am there.

#### Acceptance Criteria

1. WHEN the Stop_Button is activated by a pointer click or the Enter key, THE Alarm_Machine SHALL stop the Alarm.
2. THE App SHALL keep every key assigned to the switch from activating the Stop_Button.
3. WHEN the Stop_Button stops the Alarm while a Press is in progress, THE App SHALL ignore the "up" event that ends that Press.

### Requirement 19: Stopping the alarm

**User Story:** As an operator, I want to return to what I was doing once help has come, so that I can tell the carer what I need.

#### Acceptance Criteria

1. WHEN the Alarm is stopped, THE Sound_Service SHALL stop the Alarm_Sound within 50 ms, with the release ramp of Requirement 15.4.
2. WHEN the Alarm is stopped, THE App SHALL hide the Alarm_Overlay and SHALL show the screen that was shown when the Alarm was raised.
3. WHEN the Alarm is stopped, THE App SHALL keep the Message and the Conversation_Log unchanged.
4. WHEN the Alarm is stopped and the Compose_Screen is shown, THE Compose_Controller SHALL start from an initial Keyer state with the Action_Menu closed.
5. WHEN the Alarm is stopped, THE App SHALL announce "Alarm stopped" through a Live_Region.
6. THE Alarm SHALL stay active until a Long_Hold or the Stop_Button stops it, with no timer that stops it or hides the Alarm_Overlay.

### Requirement 20: Alarm when sound or speech is missing

**User Story:** As a carer, I want the screen to say when the alarm cannot sound or speak, so that I know to look rather than listen.

#### Acceptance Criteria

1. WHEN the Alarm is raised, THE Sound_Service SHALL create the audio context if needed and SHALL try to resume it if suspended.
2. IF the Alarm_Sound_Status is `unavailable`, THEN THE Alarm_Overlay SHALL show the line "This device cannot play the alarm sound. Show this screen to someone nearby."
3. IF the Alarm_Sound_Status is `blocked`, THEN THE Alarm_Overlay SHALL show the line "The alarm sound is not playing yet. Tap the switch once to start it."
4. WHEN the Alarm_Sound_Status changes to `playing`, THE Alarm_Overlay SHALL remove the line of criterion 2 or 3.
5. IF `isAvailable()` of the Speaker is false when the Alarm is raised, THEN THE Alarm_Overlay SHALL show the line "This device cannot speak aloud."
6. WHILE the Alarm_Sound_Status is `unavailable` or `blocked`, THE Alarm_Overlay SHALL keep the heading, the instruction line and the Stop_Button shown, and the Alarm SHALL stay active.

### Requirement 21: Alarm motion and flashing

**User Story:** As an operator or carer sensitive to flashing, I want the alarm to be safe to look at, so that it does not cause harm.

#### Acceptance Criteria

1. THE Alarm_Overlay SHALL change no visual state more than three times in any one second.
2. WHILE Reduced_Motion is off, THE Alarm_Overlay SHALL limit any pulse to a border band whose opacity changes at most once per second, and SHALL keep the full-screen background colour constant.
3. WHILE Reduced_Motion is on, THE Alarm_Overlay SHALL show no pulse, no glow and no animation, and the Stop_Meter SHALL fill in discrete steps.

### Requirement 22: Alarm state machine

**User Story:** As a maintainer, I want the alarm rules in a pure reducer, so that they can be tested on virtual time.

#### Acceptance Criteria

1. THE Alarm_Machine SHALL be a pure reducer over the events raise, down, up, tick, cancel-press and stop-button, each carrying a timestamp, with no React, DOM, clock, timer or randomness.
2. THE Alarm_Machine SHALL return a valid state for any event in any state, including an "up" with no matching "down", repeated downs, and events while idle.
3. WHEN the Alarm_Machine is idle, THE Alarm_Machine SHALL ignore down, up, tick, cancel-press and stop-button events.
4. WHEN the Alarm_Machine raises or stops the Alarm, THE Alarm_Machine SHALL report the change as an output, so that the App starts or stops the Alarm_Sound, speech and announcements exactly once per change.
5. THE Alarm_Machine SHALL take the Effective_Long_Hold of each Press's source as an input with the down event, and SHALL hold no timing value of its own.

### Requirement 23: Layering and constraints

**User Story:** As a maintainer, I want the dependency rules kept, so that the code stays testable and private.

#### Acceptance Criteria

1. THE Phrases_Screen and the Alarm_Overlay SHALL contain no Morse decoding and no timing logic, and SHALL read decoded and timing values from their controllers and the engine.
2. THE Phrase_Ops, the Alarm_Machine and the Phrases_Controller logic SHALL take every timestamp and frame through injected parameters and SHALL not call `Date.now()`, `performance.now()` or `setTimeout`.
3. THE implementation SHALL keep the layering of `structure.md`, with imports pointing only from `app` to `ui` to `compose` to `input` to `engine`, and `speech` and `state` used through their interfaces.
4. THE implementation SHALL make no network request at runtime.
5. THE implementation SHALL use named exports and SHALL add no runtime dependency without a one-line justification in design.md.
6. THE implementation SHALL use no browser dialog (`alert`, `confirm`, `prompt`) and no file picker.
7. THE implementation SHALL leave the behaviour and the public API of `src/engine` and `src/input` unchanged, apart from adding new exports.

### Requirement 24: Tests

**User Story:** As a maintainer, I want automated tests that use the switch alone, so that a break of the one-switch rule fails the build.

#### Acceptance Criteria

1. THE test suite SHALL include fast-check properties in a `*.property.test.ts` file next to the Phrase_Ops covering Requirement 11.6 to 11.10.
2. THE test suite SHALL include fast-check properties for the Phrases_Store parser covering Requirement 12.9 and 12.10.
3. THE test suite SHALL include example tests for the Alarm_Machine covering: raise then a Long_Hold stops; taps and holds shorter than the Effective_Long_Hold do not stop; a Pre_Alarm_Press held past the Effective_Long_Hold does not stop; the "up" after a stopping Long_Hold is consumed; a second raise while active does nothing; the stop-button stops; cancel-press during a hold does not stop; and events while idle do nothing.
4. THE test suite SHALL include a Sound_Service test with a fake audio context checking the Alarm_Sound frequencies, tone lengths, full gain in each Sound_Mode, gain ramps, and the `blocked` and `unavailable` statuses.
5. THE test suite SHALL include an App test that raises the Alarm with each screen value and checks that the Alarm_Overlay is shown above it.
6. THE test suite SHALL include Playwright tests in `tests/e2e/` that use only Space keydown and keyup events, the Fake_Clock, the Fake_Speech and the existing `PRESS` timings, with no use of `SAFE_PAUSE`.
7. WHEN the Playwright test opens the Action_Menu with a Long_Hold, scans to Phrases, chooses it, taps twice and holds, THE Fake_Speech SHALL have received "Thank you", and after a Long_Hold back to Compose THE Conversation_Log SHALL show "Thank you".
8. WHEN the Playwright test keys a message, adds it with "Add current message", moves it up, deletes it with the Confirmation_Step and restores defaults with the Confirmation_Step, THE Phrases_Screen SHALL show the expected Phrase_List after each step.
9. WHEN the Playwright test keys `...---...` in Compose, THE Alarm_Overlay SHALL appear, THE Fake_Speech SHALL have received "I need help", and the Message SHALL be unchanged.
10. WHEN the Playwright test taps and holds during the Alarm, THE Alarm_Overlay SHALL stay shown, and WHEN the test then makes a Long_Hold, THE Alarm_Overlay SHALL disappear and the Compose_Screen SHALL show the Message unchanged.
11. WHEN the Playwright test chooses Alarm in the Action_Menu, THE Alarm_Overlay SHALL appear and stay shown after the choosing press ends, until a Long_Hold stops it.
12. THE Playwright test suite SHALL run `@axe-core/playwright` with colour contrast enabled on the Phrases_Screen, the Edit_List, a Confirmation_Step and the Alarm_Overlay in each Theme, and SHALL find no violations.
13. THE implementation SHALL keep each shrunk counter-example from a failing property as a regression test, and SHALL not weaken or delete an existing test to make a task pass.
14. WHEN the work is complete, THE project SHALL pass `npm run check` and `npm run test:e2e`.

### Requirement 25: Task records and documentation

**User Story:** As a reviewer, I want a record of what each task changed, so that I can follow the build.

#### Acceptance Criteria

1. WHEN a task in tasks.md is finished, THE implementer SHALL mark the task as done in tasks.md.
2. WHEN a task is finished, THE implementer SHALL append one line to `docs/build-log.md` with the date, what changed and anything surprising, including any property counter-example found.
3. WHEN the feature is complete, THE implementer SHALL update `README.md` where it describes features, structure or tests.
4. THE implementer SHALL not create a git commit.
