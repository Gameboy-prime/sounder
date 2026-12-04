import { LiveRegion } from "./LiveRegion";
import { useStrayKeyNotice } from "./usePressControl";

/**
 * Reads the stray-key notice aloud once, in a polite live region. Compose does not use it: its
 * status line is itself the live region and carries the notice.
 *
 * Switch path: none. It is information only and has no scan position.
 */
export function StrayKeyLiveRegion() {
  return <LiveRegion announcement={useStrayKeyNotice()} testId="stray-key-live-region" />;
}
