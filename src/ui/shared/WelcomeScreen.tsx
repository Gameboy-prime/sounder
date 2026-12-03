import { switchTargetProps } from "../../input";

/**
 * WelcomeScreen
 *
 * Switch path: any tap, hold or long hold on the key (or the whole surface)
 * advances to the Compose screen. This screen has no scan list; every press
 * is equivalent to "begin".
 *
 * Scan order: single focus target — the "begin" surface that fills the viewport.
 */
export function WelcomeScreen() {
  return (
    <main
      className="welcome-screen"
      role="main"
      aria-label="Welcome to Sounder"
    >
      {/* Live region: announces state changes to screen-reader users */}
      <div aria-live="polite" aria-atomic="true" className="sr-only" />

      <div className="welcome-content">
        <h1 className="welcome-title">Sounder</h1>

        <p className="welcome-tagline">
          Press any key, tap or click to begin
        </p>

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
          text-align: center;
          padding: 2rem 1.5rem;
          pointer-events: none;
        }

        .welcome-title {
          font-family: var(--font-display);
          font-size: clamp(3rem, 12vw, 6rem);
          font-weight: 600;
          color: var(--color-paper);
          letter-spacing: -0.02em;
          margin: 0 0 1rem;
          line-height: 1;
        }

        .welcome-tagline {
          font-family: var(--font-sans);
          font-size: clamp(1.125rem, 4vw, 1.5rem);
          color: var(--color-paper);
          margin: 0 0 2rem;
          line-height: 1.4;
        }

        .welcome-story {
          font-family: var(--font-sans);
          font-size: clamp(0.875rem, 3vw, 1.125rem);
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
