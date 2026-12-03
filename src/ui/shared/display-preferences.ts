/**
 * Which theme and motion are in force: the Settings choice, or the system's preference while
 * the operator has not chosen (design-language.md, Requirement 10.3). Pure.
 */

import type { ReducedMotionSetting, Theme } from "../../state";

export interface SystemPreferences {
  readonly moreContrast: boolean;
  readonly light: boolean;
  readonly reducedMotion: boolean;
}

/** High contrast when the system asks for more contrast, otherwise Paper in a light scheme, otherwise Telegraph. */
export function resolveTheme(setting: Theme | null, system: SystemPreferences): Theme {
  if (setting !== null) return setting;
  if (system.moreContrast) return "high-contrast";
  return system.light ? "paper" : "telegraph";
}

export function resolveReducedMotion(
  setting: ReducedMotionSetting,
  system: SystemPreferences,
): boolean {
  if (setting === "on") return true;
  if (setting === "off") return false;
  return system.reducedMotion;
}

/** The class on the document root for each theme; Telegraph is the default and needs none. */
export const THEME_CLASS: Readonly<Record<Theme, string | null>> = {
  telegraph: null,
  "high-contrast": "theme-high-contrast",
  paper: "theme-paper",
};

export const THEME_LABEL: Readonly<Record<Theme, string>> = {
  telegraph: "Telegraph",
  "high-contrast": "High contrast",
  paper: "Paper",
};
