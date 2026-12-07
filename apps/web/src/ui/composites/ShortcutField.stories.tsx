import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { ShortcutField } from "./ShortcutField";

/* The field a shortcut is recorded in: always the same composition of Keys, a restore icon button with its tooltip, a
 * clear × and the field's error (Primitives › Keys). Click to record, press keys, Esc or another click to stop; Backspace
 * clears. The field only shows: the keys are heard by what owns the shortcut (in the room, Settings' rows and their
 * recorder, features/shortcuts; here a stand-in that hears them the same way). A press leaves no focus ring, not even after
 * the keys; Tab to it and the ring shows. */
const meta = {
  title: "Composites/ShortcutField",
  component: ShortcutField,
  args: { label: "Mute", combo: "⌃⌥M", recording: false, recordingText: "Press the keys", placeholder: "Record shortcut", escLabel: "Esc", clearLabel: "Clear", onToggle: () => {} },
} satisfies Meta<typeof ShortcutField>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A shortcut: a key and its modifiers. */
type Binding = { key: string; ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean };

/** The default the story restores: Ctrl+Option+M. */
const MUTE: Binding = { key: "M", ctrl: true, alt: true };
/** Written as a Mac writes keys (⌃⌥⇧⌘, then the key). */
const keys = (bound: Binding) => `${bound.ctrl ? "⌃" : ""}${bound.alt ? "⌥" : ""}${bound.shift ? "⇧" : ""}${bound.meta ? "⌘" : ""}${bound.key}`;
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph"]);

/** The keys heard while recording, before the page hears them: Escape stops, Backspace clears, a key (with what is held)
 *  is the shortcut. A stand-in for the room's recorder, which also refuses keys and knows the system's names for them. */
function useKeysWhileRecording(recording: boolean, heard: { captured(bound: Binding): void; cancel(): void; clear(): void }) {
  useEffect(() => {
    if (!recording) return;
    const listen = (event: KeyboardEvent) => {
      if (MODIFIERS.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") return heard.cancel();
      if (event.key === "Backspace") return heard.clear();
      const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : /^Digit\d$/.test(event.code) ? event.code.slice(5)
        : event.code === "Space" ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
      heard.captured({ key, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, meta: event.metaKey });
    };
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [recording, heard]);
}

function Field({ initial, error, disabled }: { initial: Binding | null; error?: string; disabled?: boolean }) {
  const [recording, setRecording] = useState(false);
  const [bound, setBound] = useState(initial);
  const [heard] = useState(() => ({
    captured: (pressed: Binding) => { setBound(pressed); setRecording(false); },
    cancel: () => setRecording(false),
    clear: () => { setBound(null); setRecording(false); },
  }));
  useKeysWhileRecording(recording, heard);
  return (
    <ShortcutField label="Mute or unmute" combo={bound && keys(bound)} recording={recording} recordingText="Press keys…"
      placeholder="Record shortcut" escLabel="Esc" onToggle={() => setRecording(!recording)}
      clearLabel="Clear" onClear={bound ? () => setBound(null) : undefined}
      onRestore={!bound || keys(bound) !== keys(MUTE) ? () => setBound(MUTE) : undefined} restoreLabel={`Restore default: ${keys(MUTE)}`}
      error={error} errorId="ds-shortcut-error" disabled={disabled} />
  );
}

/** Set, set to another shortcut (with its restore), empty, refused, and disabled. */
export const States: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 320 }}>
      <Field initial={MUTE} />
      <Field initial={{ key: "K", meta: true }} />
      <Field initial={null} />
      <Field initial={{ key: "M" }} error="A single letter would type into every text box." />
      <Field initial={MUTE} disabled />
    </div>
  ),
};
