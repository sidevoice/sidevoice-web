import { typesText } from "./text-field";

/* Focus rings are for the keyboard (operator, 2026-12-01): after a press or a tap no ring shows, wherever focus lands —
 * the control pressed, where a script moves focus next (a dialog's first control, back to what opened a sheet or a menu),
 * and what a browser rings on its own: Safari focuses no button on a click, so it rings the one a script focuses after a
 * tap; Chromium rings a pressed button as soon as a key is typed into it, as into a shortcut being recorded.
 *
 * The root says which the person used last: `data-input="pointer"` from a press until the next key that moves around the
 * page, `"keyboard"` from then; neither until the first. The stylesheet turns every ring off under "pointer" (styles/components.css, "Rings
 * are for the keyboard"); under "keyboard", and with neither, the browser's own `:focus-visible` decides. Focus that comes
 * into the page from outside it with no press (Tab from the browser's toolbar) says neither again: the browser decides.
 *
 * Tab, with any modifier (Option+Tab is how Safari reaches buttons), always moves around. Any other key does unless:
 *  - it types into a text field, where arrows move the caret and Enter sends;
 *  - a control is taking keys (`data-takes-keys`: ShortcutField while it records), wherever the key lands (Safari leaves
 *    focus on the page, not on the field pressed); a recorder that hears keys itself also takes them on the window,
 *    before this hears them on the document (use-shortcut-recorder.ts);
 *  - the page took it as a command before it reached anything (cancelled on the window: hold to talk's Space);
 *  - ⌘, Ctrl or Alt is held (a shortcut: ⌘C, the room's ⌃⌥M), it is a modifier alone, a dead key, a composition, or a
 *    held key repeating.
 * Synthetic events (a menu that closes itself with a made-up Escape) are not the person. */

export type Input = "pointer" | "keyboard";

const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "OS", "Super", "Hyper", "CapsLock", "Fn", "FnLock", "NumLock", "ScrollLock"]);

/** Whether a key pressed on `doc` moves around the page (see above), rather than typing or being a command. */
export function movesAround(event: KeyboardEvent, doc: Document = document): boolean {
  if (event.key === "Tab") return true;
  if (event.repeat || event.defaultPrevented || event.isComposing || MODIFIERS.has(event.key)) return false;
  if (event.key === "Process" || event.key === "Unidentified" || event.key === "Dead") return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  return !typesText(event.target) && !doc.querySelector("[data-takes-keys]");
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
  const view = doc.defaultView;
  const mark = (input: Input) => { if (root.dataset.input !== input) root.dataset.input = input; };
  // While the page is left (the browser's toolbar, another app), what had focus; undefined while it is not.
  let away: Element | null | undefined;
  const press = (event: Event) => { if (!trusted(event)) return; away = undefined; mark("pointer"); };
  const key = (event: KeyboardEvent) => { if (trusted(event) && movesAround(event, doc)) mark("keyboard"); };
  // The window's own blur: an element's does not bubble here, and is a node.
  const leave = (event: Event) => { if (!(event.target instanceof Node)) away = doc.activeElement; };
  // Back with no press: focus given back where it was (another app left and returned to) keeps what was said; focus that
  // lands elsewhere came by the keyboard or assistive technology, which the browser knows and this does not.
  const back = (event: FocusEvent) => {
    if (away === undefined) return;
    const was = away;
    away = undefined;
    if (event.target !== was) delete root.dataset.input;
  };
  doc.addEventListener("pointerdown", press, true);
  doc.addEventListener("keydown", key, true);
  doc.addEventListener("focusin", back, true);
  view?.addEventListener("blur", leave);
  return () => {
    doc.removeEventListener("pointerdown", press, true);
    doc.removeEventListener("keydown", key, true);
    doc.removeEventListener("focusin", back, true);
    view?.removeEventListener("blur", leave);
    delete root.dataset.input;
  };
}
