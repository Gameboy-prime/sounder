import { ScanList } from "../shared/ScanList";
import { SwitchScreenFrame } from "../shared/SwitchScreenFrame";
import { useReducedMotion } from "../shared/useReducedMotion";
import { NumberEditor } from "./NumberEditor";
import type { SettingsControllerDeps } from "./settings-controller";
import type { SettingsItem } from "./settings-model";
import type { SettingsSnapshot } from "./settings-snapshot";
import {
  CANNOT_SAVE,
  EDITOR_KEY_HINT,
  EDITOR_ZONES,
  LIST_KEY_HINT,
  LIST_ZONES,
  NO_VOICES,
  TIMING_NOTE,
} from "./settings-text";
import { Swatch } from "./Swatch";
import { useSettingsController } from "./useSettingsController";
import "./settings.css";

interface SettingsScreenProps {
  /** Must be stable between renders. The App shell builds it once. */
  readonly deps: SettingsControllerDeps;
  /** Called on a long hold, or Back, in the group list. The App shows Compose. */
  readonly onLeave?: () => void;
}

/** The persistent lines a view shows under its title. */
function notices(snapshot: SettingsSnapshot): string[] {
  const lines: string[] = [];
  const group = snapshot.view.kind === "group" ? snapshot.view.group : null;
  if (group === "timing") lines.push(TIMING_NOTE);
  if (group === "voice" && snapshot.speechUnavailable) lines.push(NO_VOICES);
  if (snapshot.persistence === "memory-only") lines.push(CANNOT_SAVE);
  return lines;
}

const renderSwatch = (item: SettingsItem) => (item.swatch ? <Swatch theme={item.swatch} /> : null);

/**
 * The Settings screen: grouped scan lists for every setting, a number editor that steps a value
 * on a ruler, live theme swatches, a text size sample and a timing preview.
 *
 * Switch path (one-switch.md):
 *   - Reach: in Compose, long hold opens the menu; tap to More, hold; Settings is first, hold.
 *   - Move: tap moves to the next item and wraps. Hold chooses. In the number editor tap steps
 *     the value, hold confirms and long hold cancels.
 *   - Leave: long hold goes back one level from every view, and to Compose from the group list.
 *     Every list ends with Back, or starts with Cancel.
 *
 * Scan order: the one scan list, top to bottom, is the only focus order, with one highlighted
 * item; the number editor replaces it while open. The brass key has no scan position. Nothing
 * here moves on a timer. The component renders the snapshot and holds no settings logic.
 */
export function SettingsScreen({ deps, onLeave }: SettingsScreenProps) {
  const snapshot = useSettingsController(deps, onLeave);
  const reducedMotion = useReducedMotion();
  const editing = snapshot.editor !== null;

  return (
    <SwitchScreenFrame
      testId="settings"
      screenName="Settings"
      title={snapshot.title}
      titleId="settings-title"
      eyebrow={snapshot.subtitle ?? "Settings"}
      activeSource={snapshot.activeSource}
      timing={snapshot.timing}
      now={snapshot.now}
      pressStartedAt={snapshot.pressStartedAt}
      reducedMotion={reducedMotion}
      zoneNames={editing ? EDITOR_ZONES : LIST_ZONES}
      keyHint={editing ? EDITOR_KEY_HINT : LIST_KEY_HINT}
      announcement={snapshot.announcement}
      notices={notices(snapshot)}
      dataView={snapshot.view.kind}
    >
      {snapshot.editor ? (
        <NumberEditor editor={snapshot.editor} reducedMotion={reducedMotion} />
      ) : (
        <ScanList
          titleId="settings-title"
          items={snapshot.items}
          index={snapshot.index}
          reducedMotion={reducedMotion}
          renderExtra={renderSwatch}
        />
      )}
    </SwitchScreenFrame>
  );
}
