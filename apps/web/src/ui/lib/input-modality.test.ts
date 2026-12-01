import { afterEach, beforeEach, expect, test } from "vitest";
import { fireEvent } from "@testing-library/react";
import { keyboardFocus, startInputModality } from "./input-modality";

/* Focus rings are for the keyboard: the root's data-input follows the person's last input, and styles/components.css hides every ring under
 * "pointer". A test's events are all made up (jsdom has no trusted ones), so the tracker is told to take them. */
let stop: () => void = () => {};
const input = () => document.documentElement.dataset.input;
beforeEach(() => { stop = startInputModality(document, { trusted: () => true }); });
afterEach(() => { stop(); document.body.innerHTML = ""; });

function place(html: string) {
  document.body.innerHTML = html;
  return (selector: string) => document.querySelector<HTMLElement>(selector)!;
}

test("nothing is said before the first input: the browser decides", () => {
  expect(input()).toBeUndefined();
});

test("a press or a tap says pointer; a key that moves around says keyboard, Tab with any modifier too", () => {
  const $ = place(`<button>Record</button><button>Next</button>`);
  fireEvent.pointerDown($("button"));
  expect(input()).toBe("pointer");
  fireEvent.keyDown($("button"), { key: "Tab" });
  expect(input()).toBe("keyboard");
  fireEvent.pointerDown($("button"), { pointerType: "touch" });
  expect(input()).toBe("pointer");
  for (const key of ["Enter", " ", "ArrowDown", "Escape"]) {
    fireEvent.pointerDown($("button"));
    fireEvent.keyDown($("button"), { key });
    expect(input(), key).toBe("keyboard");
  }
  // Option+Tab is how Safari reaches buttons and links; Shift+Tab goes back.
  for (const init of [{ altKey: true }, { shiftKey: true }, { ctrlKey: true }]) {
    fireEvent.pointerDown($("button"));
    fireEvent.keyDown($("button"), { key: "Tab", ...init });
    expect(input(), JSON.stringify(init)).toBe("keyboard");
  }
});

test("keys that only type, or are a command, leave it as it was", () => {
  const $ = place(`<input type="text"><input type="search"><textarea></textarea><div contenteditable="true"><span>x</span></div>
    <input type="checkbox"><button>Plain</button>`);
  fireEvent.pointerDown(document.body);
  for (const target of ["input[type=text]", "input[type=search]", "textarea", "[contenteditable] span"])
    for (const key of ["a", "Enter", "ArrowLeft", "Escape", "Backspace"]) fireEvent.keyDown($(target), { key });
  // A modifier alone, a shortcut held with one, a dead key, a composition, a held key repeating: not a move.
  for (const init of [{ key: "Shift" }, { key: "Meta" }, { key: "c", metaKey: true }, { key: "d", ctrlKey: true }, { key: "m", ctrlKey: true, altKey: true }, { key: "Dead" }, { key: "Process" }, { key: "a", isComposing: true }, { key: "ArrowDown", repeat: true }])
    fireEvent.keyDown($("button"), init);
  // A key the page took as a command on the window before it reached anything: hold to talk's Space.
  const hold = (event: KeyboardEvent) => { if (event.key === " ") event.preventDefault(); };
  window.addEventListener("keydown", hold, true);
  try { fireEvent.keyDown($("button"), { key: " " }); } finally { window.removeEventListener("keydown", hold, true); }
  expect(input()).toBe("pointer");
  // Tab leaves a text field, and is the keyboard.
  fireEvent.keyDown($("input[type=text]"), { key: "Tab" });
  expect(input()).toBe("keyboard");
  // A checkbox types nothing: Space on it is the keyboard.
  fireEvent.pointerDown(document.body);
  fireEvent.keyDown($("input[type=checkbox]"), { key: " " });
  expect(input()).toBe("keyboard");
});

test("while a control takes keys (a shortcut being recorded), no key but Tab moves around, wherever it lands", () => {
  const $ = place(`<button data-takes-keys>Recording</button><button>Plain</button>`);
  fireEvent.pointerDown($("[data-takes-keys]"));
  // At the field (Chromium focuses it on a press) or at the page (Safari does not).
  for (const target of ["[data-takes-keys]", "body", "button:last-of-type"]) fireEvent.keyDown($(target), { key: "k" });
  expect(input()).toBe("pointer");
  fireEvent.keyDown(document.body, { key: "Tab" });
  expect(input()).toBe("keyboard");
  $("[data-takes-keys]").removeAttribute("data-takes-keys");
  fireEvent.pointerDown(document.body);
  fireEvent.keyDown($("button:last-of-type"), { key: "k" });
  expect(input()).toBe("keyboard");
});

test("focus that comes into the page from outside it with no press (Tab from the toolbar) leaves it to the browser", () => {
  const $ = place(`<button>Before</button><button>First</button>`);
  const [before, first] = [$("button"), $("button:last-of-type")];
  before.focus();
  fireEvent.pointerDown(before);
  expect(input()).toBe("pointer");
  // Away to another app and back: the same control gets focus back, and keeps what was said.
  fireEvent.blur(window);
  before.blur();
  before.focus();
  expect(input()).toBe("pointer");
  // Away to the toolbar, and Tab back in: focus lands elsewhere, the browser decides.
  fireEvent.blur(window);
  before.blur();
  first.focus();
  expect(input()).toBeUndefined();
  // Away and back with a press: the press says.
  fireEvent.pointerDown(first);
  fireEvent.blur(window);
  fireEvent.pointerDown(before);
  before.focus();
  expect(input()).toBe("pointer");
});

test("a made-up event is not the person (a menu that closes itself with an Escape of its own)", () => {
  stop();
  stop = startInputModality();
  fireEvent.pointerDown(document.body);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(input()).toBeUndefined();
});

test("keyboard focus is the browser's :focus-visible, but none after a press or a tap", () => {
  const $ = place(`<button>Show transcript</button>`);
  const button = $("button");
  // jsdom counts any focus as visible: as Safari does for a script's focus after a tap.
  button.focus();
  expect(keyboardFocus(button)).toBe(true);
  fireEvent.pointerDown(document.body);
  expect(keyboardFocus(button)).toBe(false);
  fireEvent.keyDown(button, { key: "Tab" });
  expect(keyboardFocus(button)).toBe(true);
  button.blur();
  expect(keyboardFocus(button)).toBe(false);
});

test("stopping it clears what it said and listens no more", () => {
  fireEvent.pointerDown(document.body);
  expect(input()).toBe("pointer");
  stop();
  expect(input()).toBeUndefined();
  fireEvent.pointerDown(document.body);
  expect(input()).toBeUndefined();
});
