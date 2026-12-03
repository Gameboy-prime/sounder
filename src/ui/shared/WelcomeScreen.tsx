import { switchTargetProps } from "../../input";
import { BAR_WIDTH, DOT_RADIUS, MARK_HEIGHT, layoutMorseWord } from "./morse-word-layout";

/** The word written in Morse on the Welcome screen. */
const WORDMARK = "SOUNDER";
const WORD_LAYOUT = layoutMorseWord(WORDMARK);

/**
 * WelcomeScreen
 *
 * Switch path: any tap, hold or long hold on the key (or the whole surface)
 * advances to the Compose screen. This screen has no scan list; every press
 * is equivalent to "begin".
 *
 * Scan order: single focus target: the "begin" surface that fills the viewport.
 *
 * The brass rule, the word in Morse and the knob are still pictures. Nothing here moves.
 */
export function WelcomeScreen() {
  const { marks, width } = WORD_LAYOUT;
  const height = MARK_HEIGHT;
  return (
    <main className="welcome-screen" role="main" aria-label="Welcome to Sounder">
      {/* Live region: announces state changes to screen-reader users */}
      <div aria-live="polite" aria-atomic="true" className="sr-only" />

      <div className="welcome-content">
        <h1 className="welcome-title">Sounder</h1>

        <div className="welcome-rule" aria-hidden="true" data-testid="welcome-rule" />
        <svg
          className="welcome-morse"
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

        <p className="welcome-tagline">Press any key, tap or click to begin</p>
        <span className="welcome-knob" aria-hidden="true" data-testid="welcome-knob" />

        <p className="welcome-story">
          The key fell silent in 1999.
          <br />
          Press anything to wake it.
        </p>
      </div>

      {/*
        The entire viewport is a single switch target so the operator does not
        need to aim. Visual feedback is applied to this element on pointerdown /
        keydown; interaction is wired up once the input layer exists.
      */}
      <div
        {...switchTargetProps()}
        className="welcome-key-target"
        role="button"
        tabIndex={0}
        aria-label="Begin — press the switch, tap or click"
      />

      <style>{`
        .welcome-screen {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100dvh;
          min-height: 100vh;
          background-color: var(--color-ink);
          color: var(--color-paper);
          font-family: var(--font-sans);
          overflow: hidden;
        }

        .welcome-content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: var(--space-4) var(--space-3);
          pointer-events: none;
        }

        .welcome-title {
          font-family: var(--font-display);
          font-size: clamp(3rem, 12vw, 6rem);
          font-weight: 600;
          color: var(--color-paper);
          letter-spacing: -0.02em;
          margin: 0 0 var(--space-2);
          line-height: 1;
        }

        /* A fine brass rule under the wordmark, then the word in Morse. */
        .welcome-rule {
          width: min(100%, 15rem);
          height: 1px;
          background-color: var(--color-brass);
          margin: 0 0 var(--space-2);
        }

        .welcome-morse {
          display: block;
          max-width: 100%;
          fill: var(--color-brass);
          margin: 0 0 var(--space-4);
        }

        .welcome-tagline {
          font-family: var(--font-sans);
          font-size: clamp(1.125rem, 4vw, 1.5rem);
          color: var(--color-paper);
          margin: 0 0 var(--space-2);
          line-height: 1.4;
        }

        /* A quiet hint of the key's knob, near the prompt. */
        .welcome-knob {
          display: block;
          width: 32px;
          height: 32px;
          margin: 0 0 var(--space-3);
          border-radius: 50%;
          background-image: radial-gradient(
            circle at 35% 28%,
            color-mix(in srgb, var(--color-ink) 70%, var(--color-paper)) 0%,
            var(--color-ink) 65%
          );
          box-shadow:
            0 0 0 2px var(--color-brass),
            inset 0 2px 0 color-mix(in srgb, var(--color-paper) 22%, transparent);
        }

        .welcome-story {
          font-family: var(--font-sans);
          font-size: clamp(1rem, 3vw, 1.125rem);
          color: var(--color-muted);
          margin: 0;
          line-height: 1.6;
        }

        /*
         * Invisible full-viewport press target.
         * Visible outline on focus for keyboard users.
         */
        .welcome-key-target {
          position: absolute;
          inset: 0;
          cursor: pointer;
          outline: none;
        }

        .welcome-key-target:focus-visible {
          outline: 4px solid var(--color-brass);
          outline-offset: -4px;
        }

        /* Press feedback: slight background brightening */
        .welcome-key-target:active {
          background-color: color-mix(
            in srgb,
            var(--color-signal) 6%,
            transparent
          );
        }

        /* Utility: visually hidden but announced by screen readers */
        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }
      `}</style>
    </main>
  );
}
