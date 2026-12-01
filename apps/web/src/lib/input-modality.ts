import { typesText } from "./text-field";

/* Focus rings are for the keyboard (operator, 2026-12-01): after a press or a tap no ring shows, wherever focus lands —
 * the control pressed, where a script moves focus next (a dialog's first control, back to what opened a sheet or a menu),
 * and what a browser rings on its own: Safari focuses no button on a click, so it rings the one a script focuses after a
 * tap; Chromium rings a pressed button as soon as a key is typed into it, as into a shortcut being recorded.
 *
 * The root says which the person used last: `data-input="pointer"` from a press until the next key that moves around the
 * page, `"keyboard"` from then; neither until the first. The stylesheet turns every ring off under "pointer" (ui.css, "Rings
 * are for the keyboard"); under "keyboard", and before either, the browser's own `:focus-visible` decides.
 *
 * A key moves around unless it only types:
 *  - into a text field, where arrows move the caret and Enter sends (Tab leaves it, and counts);
 *  - into a control that is taking keys (`data-takes-keys`: ShortcutField while it records); a recorder that hears keys
 *    itself takes them on the window, before they reach the page (use-shortcut-recorder.ts), and this listens on the
 *    document, after it;
 *  - with ⌘, Ctrl or Alt held (a shortcut: ⌘C, the room's ⌃⌥M), or alone as a modifier, a dead key or a composition.
 * Synthetic events (a menu that closes itself with a made-up Escape) are not the person. */

export type Input = "pointer" | "keyboard";

const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "OS", "Super", "Hyper", "CapsLock", "Fn", "FnLock", "NumLock", "ScrollLock"]);

/** Whether a key pressed moves around the page (see above), rather than typing or being a shortcut. */
export function movesAround(event: KeyboardEvent): boolean {
  if (event.isComposing || event.key === "Process" || event.key === "Unidentified" || event.key === "Dead" || MODIFIERS.has(event.key)) return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  if (event.key === "Tab") return true;
  const target = event.target;
  return !typesText(target) && !(target instanceof Element && target.closest("[data-takes-keys]"));
}

/** Whether focus on `element` is the keyboard's, the one a ring shows for (and what opens a tooltip on focus): the browser's
 *  `:focus-visible`, unless the person last pressed or tapped. An engine without `:focus-visible` counts any focus. */
export function keyboardFocus(element: Element): boolean {
  if (element.ownerDocument.documentElement.getAttribute("data-input") === "pointer") return false;
  try { return element.matches(":focus-visible"); } catch { return true; }
}

export interface InputModalityOptions {
  /** Whether an event is the person's: `isTrusted` (a test, whose events are all made up, says otherwise). */
  trusted?(event: Event): boolean;
}

/** Follows the person's input on `doc`'s root (`data-input`); the returned function stops it and clears it. */
export function startInputModality(doc: Document = document, { trusted = (event) => event.isTrusted }: InputModalityOptions = {}): () => void {
  const root = doc.documentElement;
  const mark = (input: Input) => { if (root.dataset.input !== input) root.dataset.input = input; };
  const press = (event: Event) => { if (trusted(event)) mark("pointer"); };
  const key = (event: KeyboardEvent) => { if (trusted(event) && movesAround(event)) mark("keyboard"); };
  doc.addEventListener("pointerdown", press, true);
  doc.addEventListener("keydown", key, true);
  return () => {
    doc.removeEventListener("pointerdown", press, true);
    doc.removeEventListener("keydown", key, true);
    delete root.dataset.input;
  };
}
