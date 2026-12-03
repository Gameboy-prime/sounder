import { TIMELINE } from "./about-content";

/**
 * The Timeline: a thin brass rule with three marks, each captioned (Requirement 22.3). The
 * captions are the text; the rule and marks only draw it.
 *
 * Switch path: none. It is the body of the About_Screen's Timeline section, which is the scan item.
 */
export function Timeline() {
  return (
    <ol className="timeline" data-testid="timeline">
      {TIMELINE.map((mark) => (
        <li key={mark.year} className="timeline__mark">
          <span className="timeline__dot" aria-hidden="true" />
          <span className="timeline__year">{mark.year}</span>
          <span className="timeline__caption">{mark.caption}</span>
        </li>
      ))}
    </ol>
  );
}
