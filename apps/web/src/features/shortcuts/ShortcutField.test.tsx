import { afterEach, beforeEach, expect, test } from "vitest";
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ShortcutField } from "@sidevoice/ui/composites";
import { startInputModality } from "@sidevoice/ui";
import { useShortcutRecorder } from "./use-shortcut-recorder";

/* The field (the module's ShortcutField) with the room's recorder hearing the keys. A field pressed to record keeps no focus ring, not even once keys are typed into it (Chromium rings a pressed button as
 * soon as a key reaches it; ui/styles/components.css hides every ring while the root says data-input="pointer", lib/input-modality.ts). A
 * test's events are all made up, so the tracker is told to take them. */
let stop: () => void = () => {};
const input = () => document.documentElement.dataset.input;
beforeEach(() => { stop = startInputModality(document, { trusted: () => true }); });
afterEach(() => stop());

const props = { label: "Mute", recordingText: "Press the keys", placeholder: "Record shortcut", escLabel: "Esc", clearLabel: "Clear" };

/** A field as Settings' rows have it: the page's own recorder hears the keys. */
function RecordedField() {
  const [recording, setRecording] = useState(false);
  const [combo, setCombo] = useState<string | null>("⌃⌥M");
  useShortcutRecorder(recording, {
    singles: [],
    onCaptured: ({ combo: pressed }) => { setCombo(pressed!.key.toUpperCase()); setRecording(false); return null; },
    onRefused: () => {},
    onCancel: () => setRecording(false),
    onClear: () => { setCombo(null); setRecording(false); },
  });
  return <ShortcutField {...props} combo={combo} recording={recording} onToggle={() => setRecording(!recording)} />;
}

test("recorded after a press: the keys typed into it are not the keyboard moving around, so no ring shows", async () => {
  render(<RecordedField />);
  const field = screen.getByRole("button", { name: /^Mute/ });
  expect(field).not.toHaveAttribute("data-takes-keys");
  fireEvent.pointerDown(field);
  await act(async () => { field.focus(); fireEvent.click(field); });
  expect(field).toHaveAttribute("aria-pressed", "true");
  expect(field).toHaveAttribute("data-takes-keys");
  // At the field (Chromium focused it on the press) or at the page (Safari focuses no button): neither is a move.
  await act(async () => { fireEvent.keyDown(field, { key: "k" }); });
  expect(field).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: "Mute: K" })).toBe(field);
  expect(input()).toBe("pointer");
  // Again from a press, then Escape at the page: the recorder takes it before the page hears it.
  fireEvent.pointerDown(field);
  await act(async () => { fireEvent.click(field); });
  await act(async () => { fireEvent.keyDown(document.body, { key: "Escape" }); });
  expect(field).toHaveAttribute("aria-pressed", "false");
  expect(field).not.toHaveAttribute("data-takes-keys");
  expect(input()).toBe("pointer");
  // The next key that moves around is the keyboard's: Enter on it, and its ring shows.
  fireEvent.keyDown(field, { key: "Enter" });
  expect(input()).toBe("keyboard");
});

test("recorded by the desktop app (its own capture, no recorder on the page): a key that reaches the field is still typed into it", () => {
  render(<ShortcutField {...props} combo={null} recording onToggle={() => {}} />);
  const field = screen.getByRole("button", { name: /^Mute/ });
  fireEvent.pointerDown(field);
  fireEvent.keyDown(field, { key: "F10" });
  expect(input()).toBe("pointer");
});
