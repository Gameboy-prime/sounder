import type { TapeEntry } from "../../compose";
import { MessageLine } from "../compose/MessageLine";
import { MorseTree } from "../compose/MorseTree";
import { SuggestionStrip } from "../compose/SuggestionStrip";
import { Tape } from "../compose/Tape";
import { BrassKey } from "./BrassKey";
import { HoldMeter } from "./HoldMeter";
import type { SceneFrame, ScenePart } from "./demo-timeline";
import { SCENE_TIMING } from "./scene-timing";
import "./scene.css";

/** The switches Sounder accepts, named in words, for the first tour card. */
const SWITCH_NAMES = [
  "Space bar",
  "A touch on the screen",
  "A game controller",
  "An accessibility switch",
] as const;

/** The commands in the menu picture; the highlighted one comes from the frame. */
const MENU_LABELS = ["Space", "Delete", "Speak", "Phrases", "Close"] as const;

/**
 * What a picture's empty tape says. Short on purpose: the picture's tape is 48 px high on a
 * phone, one line under the guide, and the screen already says what to press.
 */
const SCENE_TAPE_CAPTION = "Your dots print here.";

interface SceneViewProps {
  readonly frame: SceneFrame;
  /** What the scene draws, in order; the same in every frame so nothing moves. */
  readonly parts: readonly ScenePart[];
  /** The one sentence a screen reader hears in place of the picture. */
  readonly label: string;
  readonly reducedMotion: boolean;
  /** "row" puts the key beside the other parts; "stack" puts every part in one column. */
  readonly layout?: "row" | "stack";
  readonly emptyMessageText?: string;
}

/** The tape entries a frame's groups stand for, all inside the tape's window at time 0. */
function tapeEntries(frame: SceneFrame): TapeEntry[] {
  return frame.tape.flatMap((group): TapeEntry[] => [
    ...group.elements.map((element, i): TapeEntry => ({
      kind: "element",
      element,
      position: i + 1,
      timestamp: 0,
    })),
    ...(group.letter === undefined
      ? []
      : [{ kind: "letter", letter: group.letter, timestamp: 0 } satisfies TapeEntry]),
  ]);
}

/**
 * A scene: a small picture made of the app's real components (the paper tape, the message
 * line, the hold meter, the Morse tree, the suggestion row and the brass key), fed one frame
 * of a timeline. It is a picture only: no part of it is a switch target, a button or a scan
 * position, it makes no sound and no speech, and a screen reader hears one sentence instead.
 * A visible caption says it is a demonstration, so nobody mistakes it for the real controls.
 *
 * Switch path: none. Scan position: none.
 */
export function SceneView({
  frame,
  parts,
  label,
  reducedMotion,
  layout = "stack",
  emptyMessageText = "Your message",
}: SceneViewProps) {
  const has = (part: ScenePart) => parts.includes(part);
  return (
    <figure className="scene-figure" data-testid="scene">
      <figcaption className="scene-figure__caption">Demonstration</figcaption>
      <div
        role="img"
        aria-label={label}
        className={`scene scene--${layout}${reducedMotion ? " reduced-motion" : ""}`}
      >
        {has("switches") ? (
          <ul className="scene__switches">
            {SWITCH_NAMES.map((name) => (
              <li key={name} className="scene__switch">
                {name}
              </li>
            ))}
          </ul>
        ) : null}
        {has("tree") ? (
          <div className="scene__tree">
            <MorseTree sequence={frame.treePath ?? []} />
          </div>
        ) : null}
        {has("meter") ? (
          <div className="scene__meter">
            <HoldMeter
              timing={SCENE_TIMING}
              pressStartedAt={frame.holdMs === null ? null : 0}
              now={frame.holdMs ?? 0}
              reducedMotion={reducedMotion}
            />
          </div>
        ) : null}
        {has("tape") ? (
          <div className="scene__tape">
            <Tape
              entries={tapeEntries(frame)}
              now={0}
              reducedMotion={reducedMotion}
              emptyText={SCENE_TAPE_CAPTION}
            />
          </div>
        ) : null}
        {has("message") ? (
          <div className="scene__message">
            <MessageLine message={frame.message} emptyText={emptyMessageText} />
          </div>
        ) : null}
        {has("suggestion") ? (
          <div className="scene__suggestion">
            <SuggestionStrip suggestions={frame.suggestion === null ? [] : [frame.suggestion]} />
          </div>
        ) : null}
        {has("menu") ? (
          <ul className="scene__menu">
            {MENU_LABELS.map((menuLabel) => (
              <li
                key={menuLabel}
                className={`scene__menu-item${menuLabel === frame.menuHighlight ? " is-highlighted" : ""}`}
              >
                {menuLabel}
              </li>
            ))}
          </ul>
        ) : null}
        {has("spoken") ? (
          <p className="scene__spoken">
            {frame.spokenLine === null ? null : (
              <>
                <span className="scene__spoken-label">Spoken</span>
                <span className="scene__spoken-line">{frame.spokenLine}</span>
              </>
            )}
          </p>
        ) : null}
        {has("key") ? (
          <div className="scene__key">
            <BrassKey pressed={frame.keyPressed} activeSource={null} decorative />
          </div>
        ) : null}
      </div>
    </figure>
  );
}
