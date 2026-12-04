import type { Theme } from "../../state";
import { THEME_LABEL } from "../shared/display-preferences";

/** The class that sets a theme's palette on an element; Telegraph needs its own inside other themes. */
const PALETTE_CLASS: Readonly<Record<Theme, string>> = {
  telegraph: "theme-telegraph",
  "high-contrast": "theme-high-contrast",
  paper: "theme-paper",
};

interface SwatchProps {
  readonly theme: Theme;
}

/**
 * A Swatch: four small chips in a theme's background, text, brass and signal colours, drawn
 * inside that theme's palette class so the colours come from theme.css whatever the current
 * theme. The signal chip is the one static use of `--signal`, because a theme cannot be shown
 * without its live colour.
 *
 * Switch path: none. It decorates a Theme option, which is the scan item; the option's label
 * names the theme, and the chips have a text alternative.
 */
export function Swatch({ theme }: SwatchProps) {
  return (
    <span
      className={`swatch ${PALETTE_CLASS[theme]}`}
      role="img"
      aria-label={`${THEME_LABEL[theme]} colours`}
      data-testid="swatch"
    >
      <span className="swatch__chip swatch__chip--background" />
      <span className="swatch__chip swatch__chip--text" />
      <span className="swatch__chip swatch__chip--brass" />
      <span className="swatch__chip swatch__chip--signal" />
    </span>
  );
}
