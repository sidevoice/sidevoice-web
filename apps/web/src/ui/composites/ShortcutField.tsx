import { useEffect, useRef } from "react";
import { Keys } from "../primitives/Keys";
import { RestoreIcon, WarningIcon } from "../icons/Icons";
import { Tooltip } from "../primitives/Tooltip";

/* The field a shortcut is recorded in. The whole field is the button: a click starts recording (it turns accent and says
 * what to press; Esc, or another click, stops it). Set, it holds the keys as caps, a ↺ icon button (with a tooltip that says
 * which keys it brings back) when the shortcut is not on its default, and a round quiet × that clears it; empty, it says "Record shortcut". A refused key is
 * the standard field error: a red border and the reason under the field. While it records it says so (`onRecordingChange`:
 * true as it starts, false as it stops or goes; the room takes its own keys off meanwhile), and the keys pressed are typed into it, not moving around the page: a field
 * pressed to record keeps no focus ring for them (`data-takes-keys`, lib/input-modality.ts). The field only shows: what
 * hears the keys is its caller's (use-shortcut-recorder.ts, or the desktop app's own capture). */

export interface ShortcutFieldProps {
  /** Its name for a screen reader: what it sets. */
  label: string;
  /** The keys as they read ("⌃⌥M", "Ctrl+Alt+M", "Right ⌥"); null when none is set. */
  combo: string | null;
  /** How a single key is pressed (hold, tap, double press), written small after it. */
  how?: string;
  recording: boolean;
  /** What it says while it records. */
  recordingText: string;
  placeholder: string;
  /** Why the key just pressed cannot be the shortcut. */
  error?: string | null;
  errorId?: string;
  onToggle(): void;
  /** Clears it; no × without. */
  onClear?(): void;
  clearLabel: string;
  /** Puts it back on its default; no ↺ without (the caller offers it only when the shortcut is not on its default). */
  onRestore?(): void;
  /** What ↺ says, as its tooltip and its name: "Restore default: ⌃⌥M". */
  restoreLabel?: string;
  escLabel: string;
  disabled?: boolean;
  /** Told true as recording starts and false as it stops (or the field goes): the page holds its own keys meanwhile. */
  onRecordingChange?(recording: boolean): void;
}

export function ShortcutField({ label, combo, how, recording, recordingText, placeholder, error, errorId, onToggle, onClear, clearLabel, onRestore, restoreLabel, escLabel, disabled, onRecordingChange }: ShortcutFieldProps) {
  // The latest callback, read when recording starts and stops: a new function each render neither restarts nor stops it.
  const told = useRef(onRecordingChange);
  useEffect(() => { told.current = onRecordingChange; });
  useEffect(() => {
    if (!recording) return;
    told.current?.(true);
    return () => { told.current?.(false); };
  }, [recording]);
  const state = recording ? "recording" : combo ? "set" : "empty";
  return <span className="ui-shortcut-wrap">
    <span className="ui-shortcut" data-state={state} data-invalid={error ? true : undefined}>
      <button type="button" className="ui-shortcut-field" disabled={disabled} aria-label={`${label}: ${combo ? (how ? `${combo} (${how})` : combo) : placeholder}`}
        aria-pressed={recording} data-takes-keys={recording || undefined} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} onClick={onToggle}>
        {recording
          ? <><span className="ui-shortcut-rec"><i aria-hidden />{recordingText}</span><span className="ui-shortcut-esc" aria-hidden>{escLabel}</span></>
          : combo ? <Keys combo={combo} how={how} /> : <span className="ui-shortcut-placeholder">{placeholder}</span>}
      </button>
      {!recording && onRestore && <Tooltip action content={restoreLabel}>
        <button type="button" className="ui-shortcut-restore" aria-label={restoreLabel} onClick={onRestore}><RestoreIcon size={12} /></button>
      </Tooltip>}
      {!recording && combo && onClear && <Tooltip action content={clearLabel}>
        <button type="button" className="ui-shortcut-clear" aria-label={clearLabel} onClick={onClear}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </Tooltip>}
    </span>
    {error && <span className="ui-field-error ui-shortcut-error" id={errorId} role="alert"><WarningIcon />{error}</span>}
  </span>;
}
