import { switchTargetProps } from "../../input";
import { BrassKey } from "./BrassKey";
import { SceneView } from "./SceneView";
import { welcomePrompt } from "./keyboard-detection";
import { BAR_WIDTH, DOT_RADIUS, MARK_HEIGHT, layoutMorseWord } from "./morse-word-layout";
import { StrayKeyLiveRegion } from "./StrayKeyLiveRegion";
import { useReducedMotion } from "./useReducedMotion";
import { usePressControl, useStrayKeyNotice } from "./usePressControl";
import { useWelcomeController } from "./useWelcomeController";
import type { WelcomeControllerDeps } from "./welcome-controller";
import "../compose/compose.css";
import "./desktop-layout.css";
import "./welcome.css";

/** The word written in Morse on the Welcome screen. */
const WORDMARK = "SOUNDER";
const WORD_LAYOUT = layoutMorseWord(WORDMARK);

const DEMONSTRATION_LABEL = "Demonstration: four taps and two taps write HI, and Sounder says it";
const DEMONSTRATION_PARTS = ["tape", "message", "spoken", "key"] as const;

/** The Welcome screen needs nothing beyond its controller: what to press comes from the page. */
export type WelcomeScreenDeps = WelcomeControllerDeps;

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
  // The words follow the device, not the source of the first press: that press ends this
  // screen, and the prompt must not change length under the operator's finger.
  const prompt = welcomePrompt(usePressControl(null));
  const stray = useStrayKeyNotice();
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
            aria-label="Sounder in Morse code"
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
              aria-hidden={stray ? "true" : undefined}
            >
              {stray?.text ?? prompt}
            </p>
            <BrassKey
              pressed={snapshot.pressStartedAt !== null}
              activeSource={snapshot.activeSource}
              hint={prompt}
              pressLine={null}
            />
          </div>
        </div>
      </div>
      <StrayKeyLiveRegion />
    </main>
  );
}
