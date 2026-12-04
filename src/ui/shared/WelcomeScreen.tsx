import { useMemo } from "react";
import { switchTargetProps } from "../../input";
import type { SettingsStore } from "../../state";
import { BrassKey } from "./BrassKey";
import { SceneView } from "./SceneView";
import { hasPhysicalKeyboard, welcomePrompt } from "./keyboard-detection";
import { BAR_WIDTH, DOT_RADIUS, MARK_HEIGHT, layoutMorseWord } from "./morse-word-layout";
import { useReducedMotion } from "./useReducedMotion";
import { useWelcomeController } from "./useWelcomeController";
import type { WelcomeControllerDeps } from "./welcome-controller";
import "../compose/compose.css";
import "./desktop-layout.css";
import "./welcome.css";

/** The word written in Morse on the Welcome screen. */
const WORDMARK = "SOUNDER";
const WORD_LAYOUT = layoutMorseWord(WORDMARK);

const DEMONSTRATION_LABEL = "Demonstration: four taps and two taps write HI, and Sounder says it";
const KEY_HINT = "Any press begins";
const DEMONSTRATION_PARTS = ["tape", "message", "spoken", "key"] as const;

export interface WelcomeScreenDeps extends WelcomeControllerDeps {
  readonly settings: Pick<SettingsStore, "getSettings">;
}

interface WelcomeScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: WelcomeScreenDeps;
  /** The first press ended: the App shell decides where it leads. */
  readonly onWake: () => void;
}

/**
 * WelcomeScreen
 *
 * Switch path: any press of any switch, of any length, on the brass key or anywhere on the
 * screen, wakes the app, and so does the operator's switch key. The press ends the
 * demonstration and is never keyed; its release shows the tour (a new device) or Compose (a
 * returning one). There is no scan list: every press means "begin".
 *
 * Scan order: none. The brass key is the one switch target and the only focusable control; the
 * surface behind the page forwards pointer presses to the same switch for anyone who does not
 * aim.
 *
 * Top to bottom: the wordmark, the story, the demonstration (a loop of the real tape, message
 * line and a picture of the key, still under reduced motion), the prompt and the key. From
 * 1024 px the wordmark and story are on the left, and the demonstration, prompt and key on the
 * right, the key where it is on Compose.
 */
export function WelcomeScreen({ deps, onWake }: WelcomeScreenProps) {
  const snapshot = useWelcomeController(deps, onWake);
  const reducedMotion = useReducedMotion();
  const prompt = useMemo(
    () => welcomePrompt(hasPhysicalKeyboard(), deps.settings.getSettings().keyboardKeys.primary),
    [deps],
  );
  const { marks, width } = WORD_LAYOUT;
  const height = MARK_HEIGHT;

  return (
    <main
      className={`screen welcome-screen${reducedMotion ? " reduced-motion" : ""}`}
      aria-label="Welcome to Sounder"
      data-testid="welcome-screen"
    >
      <div className="welcome-lamp" aria-hidden="true" data-testid="welcome-lamp" />
      {/* Behind the page: pointer presses anywhere are the switch, so nobody has to aim. */}
      <div
        {...switchTargetProps()}
        className="welcome-key-target"
        aria-hidden="true"
        data-testid="welcome-key-target"
      />
      <div className="screen__page">
        <div className="screen__col screen__col--left welcome-content">
          <h1 className="welcome-title welcome-reveal">Sounder</h1>
          <div
            className="welcome-rule welcome-reveal"
            aria-hidden="true"
            data-testid="welcome-rule"
          />
          <svg
            className="welcome-morse welcome-reveal"
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            role="img"
            aria-label="SOUNDER in Morse code"
            data-testid="welcome-morse"
          >
            {marks.map((mark, i) =>
              mark.element === "dot" ? (
                <circle
                  key={i}
                  cx={mark.x + DOT_RADIUS}
                  cy={height / 2}
                  r={DOT_RADIUS}
                  data-mark="dot"
                />
              ) : (
                <rect
                  key={i}
                  x={mark.x}
                  y={0}
                  width={BAR_WIDTH}
                  height={height}
                  rx={height / 2}
                  data-mark="dash"
                />
              ),
            )}
          </svg>
          <p className="welcome-story welcome-reveal welcome-reveal--late">
            The key fell silent in 1999.
            <br />
            Press anything to wake it.
          </p>
        </div>
        <div className="screen__col screen__col--right welcome-right">
          <div className="welcome-demo welcome-reveal welcome-reveal--late">
            <SceneView
              frame={snapshot.frame}
              parts={DEMONSTRATION_PARTS}
              label={DEMONSTRATION_LABEL}
              reducedMotion={reducedMotion}
              layout="row"
              emptyMessageText="Your message"
            />
          </div>
          <div className="screen__controls">
            <p
              className="welcome-prompt welcome-reveal welcome-reveal--late"
              data-testid="welcome-prompt"
            >
              {prompt}
            </p>
            <BrassKey
              pressed={snapshot.pressStartedAt !== null}
              activeSource={snapshot.activeSource}
              hint={KEY_HINT}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
