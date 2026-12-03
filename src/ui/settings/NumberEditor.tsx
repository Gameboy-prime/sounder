import { HoldMeter } from "../shared/HoldMeter";
import { COMPOSE_ZONE_NAMES } from "../shared/hold-meter";
import type { NumberEditorView } from "./settings-snapshot";
import { TEXT_SAMPLE } from "./settings-text";
import { ValueRuler } from "./ValueRuler";

interface NumberEditorProps {
  readonly editor: NumberEditorView;
  readonly reducedMotion: boolean;
}

/**
 * The Number_Editor: the setting's pending value in large IBM Plex Mono, its range in words,
 * the Value_Ruler, and, where it helps, a live preview of the effect: the Hold_Meter's zones at
 * the pending timing (Timing_Preview) or a sample line at the pending text size.
 *
 * Switch path: tap steps the value up and wraps at the end of its range, hold confirms, long
 * hold cancels; the controller reads every press. Scan position: none, it replaces the list
 * while open. The pending value is announced in words on every step.
 */
export function NumberEditor({ editor, reducedMotion }: NumberEditorProps) {
  return (
    <section className="number-editor" aria-labelledby="settings-title" data-testid="number-editor">
      <p className="number-editor__value" data-testid="editor-value">
        {editor.value}
      </p>
      <p className="number-editor__range" data-testid="editor-range">
        {editor.range}
      </p>
      <ValueRuler
        stepCount={editor.stepCount}
        position={editor.position}
        minLabel={editor.minLabel}
        maxLabel={editor.maxLabel}
        reducedMotion={reducedMotion}
      />
      {editor.preview ? (
        <div className="number-editor__preview" data-testid="timing-preview">
          <p className="number-editor__preview-label">At this value a press reads as</p>
          <HoldMeter
            timing={editor.preview}
            pressStartedAt={null}
            now={0}
            reducedMotion={reducedMotion}
            zoneNames={COMPOSE_ZONE_NAMES}
          />
        </div>
      ) : null}
      {editor.textScale !== null ? (
        <p
          className="number-editor__sample"
          style={{ fontSize: `calc(1.25rem * ${editor.textScale})` }}
          data-testid="text-sample"
        >
          {TEXT_SAMPLE}
        </p>
      ) : null}
    </section>
  );
}
