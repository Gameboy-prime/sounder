/**
 * The one rule for the small label above a screen's title.
 *
 * The label names the context a screen sits in, and shows only when it adds something the title
 * does not say: a Settings group shows "Settings", a lesson shows "Learn", the Welcome choices
 * show the switch in use. A top-level screen (Settings, About, the lesson list, the tour) shows
 * none. The label is never the title again, whatever the case.
 */
export function screenLabel(title: string, context: string | null | undefined): string | null {
  if (context === null || context === undefined) return null;
  const label = context.trim();
  if (label === "" || label.toLowerCase() === title.trim().toLowerCase()) return null;
  return label;
}
