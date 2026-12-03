/**
 * What the About_Screen says (settings-and-learn Requirement 22). The version and licence come
 * from package.json at build time (Vite keeps only the two named fields); the credits repeat
 * NOTICE.md, which `about-content.test.ts` keeps in step.
 */

import { license, version } from "../../../package.json";

export const ABOUT_TITLE = "About Sounder";
export const APP_VERSION: string = version;
export const APP_LICENCE: string = license;

export const STORY: readonly string[] = [
  "Morse code left maritime service in 1999.",
  "It is still the only way of writing that needs just one button.",
  "Sounder brings it back as a voice.",
];

export interface TimelineMark {
  readonly year: string;
  readonly caption: string;
}

export const TIMELINE: readonly TimelineMark[] = [
  {
    year: "1844",
    caption: "Samuel Morse sends “What hath God wrought” from Washington to Baltimore.",
  },
  { year: "1999", caption: "Morse leaves maritime distress service." },
  { year: "Today", caption: "Sounder." },
];

export const DISCLAIMER =
  "Sounder is not a medical device. Do not rely on it as the only way to call for help.";
export const PRIVACY =
  "Everything you write stays on this device. Sounder sends nothing over the network.";

export interface Credit {
  readonly name: string;
  readonly use: string;
  readonly source: string;
  readonly licence: string;
}

export const CREDITS: readonly Credit[] = [
  {
    name: "Atkinson Hyperlegible",
    use: "Body text",
    source: "Braille Institute of America",
    licence: "Atkinson Hyperlegible Font Licence 1.0",
  },
  {
    name: "IBM Plex Mono",
    use: "Tape, code and values",
    source: "IBM",
    licence: "SIL Open Font Licence 1.1",
  },
  {
    name: "Fraunces",
    use: "Titles",
    source: "Undercase Type",
    licence: "SIL Open Font Licence 1.1",
  },
  {
    name: "Word list",
    use: "Suggestions",
    source: "orgtre, google-books-ngram-frequency",
    licence: "CC BY 3.0",
  },
  {
    name: "Blocklist",
    use: "Words never suggested",
    source: "Shutterstock, List of Dirty, Naughty, Obscene, and Otherwise Bad Words",
    licence: "CC BY 4.0",
  },
];

export type AboutSectionId =
  "story" | "timeline" | "disclaimer" | "privacy" | "credits" | "version";

/** The scan items of the About_Screen, in order, before Back (Requirement 22.8). */
export const ABOUT_SECTIONS: readonly { readonly id: AboutSectionId; readonly heading: string }[] =
  [
    { id: "story", heading: "Story" },
    { id: "timeline", heading: "Timeline" },
    { id: "disclaimer", heading: "Not a medical device" },
    { id: "privacy", heading: "Privacy" },
    { id: "credits", heading: "Licence and credits" },
    { id: "version", heading: "Version" },
  ];
