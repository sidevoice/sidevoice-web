import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ShortcutField } from "./ShortcutField";
import { useShortcutRecorder } from "../../features/shortcuts/use-shortcut-recorder";
import { translator } from "../../i18n/translator";
import { host } from "../../host";
import { bindingCombo, keyName, sameBinding, type Binding } from "../../state/shortcuts";
// ShortcutField's CSS lives in Settings' stylesheet (web#530).
import "../../features/settings/settings.css";

/* The field a shortcut is recorded in: always the same composition of Keys, a restore icon button with its tooltip, a
 * clear × and the field's error (Primitives › Keys). Click to record, press keys, Esc or another click to stop; Backspace
 * clears. The field only shows: the keys are heard by what owns the shortcut, here as Settings' rows hear them
 * (use-shortcut-recorder.ts). A press leaves no focus ring, not even after the keys; Tab to it and the ring shows. */
const meta = {
  title: "Composites/ShortcutField",
  component: ShortcutField,
  args: { label: "Mute", combo: "⌃⌥M", recording: false, recordingText: "Press the keys", placeholder: "Record shortcut", escLabel: "Esc", clearLabel: "Clear", onToggle: () => {} },
} satisfies Meta<typeof ShortcutField>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The default the story restores: Ctrl+Option+M, written as this system writes keys (⌃⌥M on a Mac, Ctrl+Alt+M elsewhere). */
const MUTE: Binding = { code: "KeyM", key: "M", ctrl: true, alt: true };

function Field({ initial, error, disabled }: { initial: Binding | null; error?: string; disabled?: boolean }) {
  const t = translator();
  const keys = (bound: Binding) => bindingCombo(bound, host().identity.shortcutModifier, t("settings.shortcuts.space"));
  const [recording, setRecording] = useState(false);
  const [bound, setBound] = useState(initial);
  useShortcutRecorder(recording, {
    singles: [],
    onCaptured: ({ combo: pressed }) => {
      const { code, key, meta, ctrl, alt, shift } = pressed!;
      setBound({ code, key: keyName(code, key), meta, ctrl, alt, shift });
      setRecording(false);
      return null;
    },
    onRefused: () => {},
    onCancel: () => setRecording(false),
    onClear: () => { setBound(null); setRecording(false); },
  });
  return (
    <ShortcutField label={t("settings.shortcuts.mute")} combo={bound && keys(bound)} recording={recording} recordingText={t("settings.shortcuts.recordingInApp")}
      placeholder={t("settings.shortcuts.record")} escLabel={t("settings.shortcuts.escape")} onToggle={() => setRecording(!recording)}
      clearLabel={t("settings.shortcuts.clear")} onClear={bound ? () => setBound(null) : undefined}
      onRestore={!sameBinding(bound, MUTE) ? () => setBound(MUTE) : undefined} restoreLabel={t("settings.shortcuts.restore", { keys: keys(MUTE) })}
      error={error} errorId="ds-shortcut-error" disabled={disabled} />
  );
}

/** Set, set to another shortcut (with its restore), empty, refused, and disabled. */
export const States: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 320 }}>
      <Field initial={MUTE} />
      <Field initial={{ code: "KeyK", key: "K", mod: true }} />
      <Field initial={null} />
      <Field initial={{ code: "KeyM", key: "M" }} error="A single letter would type into every text box." />
      <Field initial={MUTE} disabled />
    </div>
  ),
};
