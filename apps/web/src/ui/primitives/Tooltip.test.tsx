import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Tooltip } from "./Tooltip";

/* A tooltip opens on hover and on focus the browser shows (`:focus-visible`: a key moved it there), never on focus a
 * script put there — a dialog or a notice closing used to land focus on the stage's model chips and open theirs. */

/** jsdom counts any focus as visible: whether the last focus was a key's is the test's to say. */
let keyboard = false;
const matches = Element.prototype.matches;
beforeEach(() => {
  keyboard = false;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === ":focus-visible" ? keyboard && document.activeElement === this : matches.call(this, selector);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function chip() {
  render(<Tooltip content="whisper-base · on this device · ready"><span className="voice-chip" tabIndex={0}>whisper-base</span></Tooltip>);
  return document.querySelector<HTMLElement>(".voice-chip")!;
}
/** Past the tooltip's delay. */
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 600)));

test("focus a script puts on it opens no tooltip", async () => {
  const element = chip();
  act(() => { element.focus(); });
  expect(element).toHaveFocus();
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("focus a key moves there opens it", async () => {
  const element = chip();
  keyboard = true;
  act(() => { element.focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("whisper-base · on this device · ready");
});

test("focus given back after a tap opens none, though the browser would ring it (Safari rings what a script focuses after a tap)", async () => {
  const element = chip();
  keyboard = true;
  document.documentElement.setAttribute("data-input", "pointer");
  try {
    act(() => { element.focus(); });
    await wait();
    expect(screen.queryByRole("tooltip")).toBeNull();
  } finally { document.documentElement.removeAttribute("data-input"); }
});

test("hovering it opens it", async () => {
  const element = chip();
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  await wait();
  expect(screen.getByRole("tooltip")).toHaveTextContent("whisper-base · on this device · ready");
});

test("turned off it opens nothing and keeps its trigger the same element; turned on it opens as any does", async () => {
  const tip = (enabled: boolean) => <Tooltip content={enabled ? "GPU · Apple M3 Max (40-core) · Metal" : undefined} enabled={enabled}>
    <span className="cut-chip" tabIndex={0}>GPU · Apple…</span></Tooltip>;
  const { rerender } = render(tip(false));
  const element = document.querySelector<HTMLElement>(".cut-chip")!;
  // Off, Radix is not asked: no "tooltip.open" goes out to close another tooltip or skip the next one's delay.
  const opened = vi.fn();
  document.addEventListener("tooltip.open", opened);
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  keyboard = true;
  act(() => { element.focus(); });
  await wait();
  document.removeEventListener("tooltip.open", opened);
  expect(opened).not.toHaveBeenCalled();
  expect(screen.queryByRole("tooltip")).toBeNull();
  rerender(tip(true));
  expect(document.querySelector(".cut-chip")).toBe(element);
  act(() => { element.blur(); element.focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("GPU · Apple M3 Max (40-core) · Metal");
  // Off while open, it closes; on again, it stays closed until something opens it.
  rerender(tip(false));
  expect(screen.queryByRole("tooltip")).toBeNull();
  act(() => { element.blur(); });
  rerender(tip(true));
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
});

/* WCAG 1.4.13, content on hover or focus: hoverable, persistent, dismissable. jsdom has no PointerEvent: a mouse event of
 * that type carries the coordinates Radix reads to keep the way from the trigger to the bubble open. */
if (!("PointerEvent" in window)) {
  Object.assign(window, { PointerEvent: class extends MouseEvent {
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerType = init.pointerType ?? "mouse"; }
  } });
}

function hovered() {
  render(<Tooltip content="Plays while the agent works, so a silence never reads as a dropped call."><span className="hint" tabIndex={0}>Thinking sound</span></Tooltip>);
  const element = document.querySelector<HTMLElement>(".hint")!;
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  return element;
}

test("the pointer can leave the trigger for the bubble and it stays open; off both, it closes", async () => {
  const element = hovered();
  await wait();
  const bubble = screen.getByRole("tooltip");
  // Out of the trigger towards the bubble, then onto it.
  fireEvent.pointerLeave(element, { pointerType: "mouse", clientX: 10, clientY: 0 });
  fireEvent.pointerMove(bubble, { pointerType: "mouse", clientX: 10, clientY: -10 });
  await wait();
  expect(screen.getByRole("tooltip")).toBeInTheDocument();
  // Off the bubble, and far from both.
  fireEvent.pointerLeave(bubble, { pointerType: "mouse", clientX: 10, clientY: -20 });
  fireEvent.pointerMove(document.body, { pointerType: "mouse", clientX: 400, clientY: 400 });
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("hovered, it stays open with no timer of its own", async () => {
  hovered();
  await wait();
  await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));
  expect(screen.getByRole("tooltip")).toBeInTheDocument();
});

test("Escape puts it away while hovered, and focus stays where it was", async () => {
  const other = document.createElement("button");
  document.body.appendChild(other);
  try {
    other.focus();
    hovered();
    await wait();
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(other).toHaveFocus();
  } finally { other.remove(); }
});

test("pinned, it is open at once, and stays open as another opens (the catalogue's specimens, side by side)", async () => {
  render(<>
    <Tooltip pinned content="Settings"><button type="button" className="one">⚙</button></Tooltip>
    <Tooltip content="Copy"><button type="button" className="two">⧉</button></Tooltip>
  </>);
  expect(await screen.findByRole("tooltip")).toHaveTextContent("Settings");
  fireEvent.pointerMove(document.querySelector(".two")!, { pointerType: "mouse" });
  await wait();
  expect(screen.getAllByRole("tooltip").map((tip) => tip.textContent)).toEqual(["Settings", "Copy"]);
});

/* A control whose press is bound outside React (`element.onclick`) keeps that handler: React resets
 * `onclick` on any element it renders a press handler on, and a tooltip opening renders its trigger again. */
test("a trigger whose press is bound outside React keeps its handler as its tooltip opens, and a press still puts the tooltip away", async () => {
  render(<Tooltip action boundClick content="Close connection statistics"><button type="button" id="bound-close">×</button></Tooltip>);
  const button = document.getElementById("bound-close") as HTMLButtonElement;
  const closed = vi.fn();
  button.onclick = closed;
  fireEvent.pointerMove(button, { pointerType: "mouse" });
  await wait();
  expect(screen.getByRole("tooltip")).toHaveTextContent("Close connection statistics");
  expect(button.onclick).toBe(closed);
  fireEvent.click(button);
  expect(closed).toHaveBeenCalledTimes(1);
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(button.onclick).toBe(closed);
});

test("lazy, nothing of it is set up until the pointer first comes over; then it opens on hover as any does", async () => {
  render(<Tooltip lazy content="1 December 2026, 12:34:56"><time className="when">12:34</time></Tooltip>);
  const opened = vi.fn();
  document.addEventListener("tooltip.open", opened);
  fireEvent.pointerMove(document.querySelector(".when")!, { pointerType: "mouse" });
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.pointerOver(document.querySelector(".when")!, { pointerType: "mouse" });
  // Drawn anew once, now a trigger.
  fireEvent.pointerMove(document.querySelector(".when")!, { pointerType: "mouse" });
  await wait();
  document.removeEventListener("tooltip.open", opened);
  expect(screen.getByRole("tooltip")).toHaveTextContent("1 December 2026, 12:34:56");
  expect(opened).toHaveBeenCalledTimes(1);
});

test("opened by the pointer, it closes as the pointer leaves the window, and as the window is put behind another", async () => {
  hovered();
  await wait();
  expect(screen.getByRole("tooltip")).toBeInTheDocument();
  // Out of the page: a mouseout with nowhere it went to.
  fireEvent.mouseOut(document.querySelector(".hint")!, { relatedTarget: null });
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  expect(screen.queryByRole("tooltip")).toBeNull();
  cleanup();
  hovered();
  await wait();
  expect(screen.getByRole("tooltip")).toBeInTheDocument();
  act(() => { window.dispatchEvent(new Event("blur")); });
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("a note shown from its first draw inside an open modal dialog is drawn in that dialog, not beneath it in the page", async () => {
  // A modal dialog is in the top layer: what is drawn outside it is beneath it, unseen. The trigger is not in the page yet
  // as a tooltip shown from its first draw renders, so where it is drawn is found once it is (and kept).
  render(<dialog open><Tooltip action content="Copy" note="Copied"><button type="button">Copy</button></Tooltip></dialog>);
  await act(async () => {});
  const note = screen.getByRole("tooltip").closest(".ui-tooltip");
  expect(note).toHaveTextContent(/^Copied/);
  expect(note?.closest("dialog")).toBe(document.querySelector("dialog"));
});

test("a note is never hidden for its trigger sitting at the screen's edge, inside its safe-area margin", async () => {
  // jsdom lays everything out at 0,0 with no size: the trigger is inside the collision padding, as a button at an edge or
  // under a phone's notch is. A note is what a press just did there; it shows.
  render(<Tooltip action content="Copy" note="Copied"><button type="button">Copy</button></Tooltip>);
  for (let step = 0; step < 3; step++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  const wrapper = document.querySelector<HTMLElement>("[data-radix-popper-content-wrapper]");
  expect(wrapper).not.toBeNull();
  expect(wrapper!.style.visibility).not.toBe("hidden");
});
