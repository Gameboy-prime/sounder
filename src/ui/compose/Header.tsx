import type { EffectiveTiming } from "../../engine";
import type { SwitchSource } from "../../input";
import { sourceLabel } from "./source-label";
import { wordsPerMinute } from "./speed";

interface HeaderProps {
  readonly activeSource: SwitchSource | null;
  readonly timing: EffectiveTiming;
}

/**
 * The slim header: the Sounder wordmark and two quiet, read-only chips for the active
 * switch source and the current speed. It is information only.
 *
 * Switch path: none. Nothing here is a scan target or a control.
 */
export function Header({ activeSource, timing }: HeaderProps) {
  const wpm = wordsPerMinute(timing.unitMs);
  return (
    <header className="header">
      <div>
        <p className="header__wordmark" aria-hidden="true">
          Sounder
        </p>
        <h1 className="sr-only">Compose</h1>
      </div>
      <ul className="header__chips" aria-label="Status">
        <li className="chip" data-testid="chip-source">
          <span className="sr-only">Input: </span>
          {sourceLabel(activeSource)}
        </li>
        <li className="chip" data-testid="chip-speed">
          <span className="sr-only">Speed: </span>
          {wpm}
          <span aria-hidden="true">&nbsp;wpm</span>
          <span className="sr-only"> words per minute</span>
        </li>
      </ul>
    </header>
  );
}
