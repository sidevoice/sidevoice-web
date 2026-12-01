import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { COPY_FAILED_MS, COPY_FEEDBACK_MS, CopyButton, type CopyFeedback } from "./CopyButton";

/* The copy button alone, beside text drawn its own way (the new conversation's phrase). */

const previousClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (previousClipboard) Object.defineProperty(navigator, "clipboard", previousClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(document, "execCommand");
});

function Phrase({ feedback }: { feedback?: CopyFeedback }) {
  const target = useRef<HTMLParagraphElement>(null);
  return <div className="holder"><p ref={target}>Connect this conversation to Sidevoice.</p>
    <CopyButton text="Connect this conversation to Sidevoice." label="Copy the message" feedback={feedback} target={target} /></div>;
}
const tooltip = () => document.querySelector<HTMLElement>(".ui-tooltip");
const PHRASE = "Connect this conversation to Sidevoice.";

/** Radix keeps a closing tooltip in the page while its exit animation runs; jsdom runs none and computes no style from
 *  styles/components.css: a tooltip here says it fades out once closed (styles/components.css .ui-tooltip[data-state="closed"]), so it stays to be read. */
function exitAnimations() {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (!(element instanceof HTMLElement) || !element.classList.contains("ui-tooltip")) return style;
    return new Proxy(style, { get: (target, key) => {
      if (key === "animationName") return element.dataset.state === "closed" ? "ui-fade-out" : "ui-tip-in";
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    } });
  });
}

test("copied, its tooltip says Copied over it while the check shows, then goes; the name stays what it does", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  exitAnimations();
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  expect(tooltip()).toBeNull();
  await act(async () => { fireEvent.click(button); });
  expect(button).toHaveAttribute("data-state", "copied");
  // In sight, where the eye is, marked as a note (styles/components.css: it scales in from the button, or fades in under reduced motion).
  expect(tooltip()).toHaveTextContent(/^Copied/);
  expect(tooltip()).toHaveAttribute("data-note");
  // Said to a screen reader in the live region, as before; the button's name is still what it does.
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied$/);
  expect(button).toHaveAccessibleName("Copy the message");
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(button).not.toHaveAttribute("data-state");
  // On its way out (fading) it still says Copied, never the button's name, and is no longer a note.
  expect(tooltip()).toHaveAttribute("data-state", "closed");
  expect(tooltip()).toHaveTextContent(/^Copied/);
  expect(tooltip()).not.toHaveTextContent(/Copy the message/);
  expect(tooltip()).not.toHaveAttribute("data-note");
});

test("Escape puts the Copied tooltip away at once; the next press shows it again, even while the check still shows", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  for (const wait of [COPY_FEEDBACK_MS, 100]) {
    await act(async () => { fireEvent.click(button); });
    expect(tooltip()).toHaveAttribute("data-note");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(tooltip()?.hasAttribute("data-note") ?? false).toBe(false);
    act(() => { vi.advanceTimersByTime(wait); });
  }
  expect(button).toHaveAttribute("data-state", "copied");
  await act(async () => { fireEvent.click(button); });
  expect(tooltip()).toHaveAttribute("data-note");
});

/** What a browser's execCommand("copy") does as it copies: a copy event where the selection is, bubbling up through the
 *  page, with `clipboardData` when given. The event, to look at after. */
function raiseCopy(clipboardData?: { setData: (type: string, value: string) => void }) {
  const node = window.getSelection()!.getRangeAt(0).commonAncestorContainer;
  const event = new Event("copy", { bubbles: true, cancelable: true });
  if (clipboardData) Object.defineProperty(event, "clipboardData", { value: clipboardData });
  (node instanceof Element ? node : node.parentElement)!.dispatchEvent(event);
  return event;
}

/** The older way to copy (execCommand), answering `works` (and raising the copy event, as a browser does, when it does),
 *  and what it saw as it copied. */
function legacy(works = true) {
  const seen: { selected?: string; holder?: Element | null; focused?: Element | null } = {};
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
    const selection = window.getSelection()!;
    seen.selected = selection.toString();
    // The node that holds what is selected (the hidden span), and what holds that.
    const node = selection.rangeCount ? selection.getRangeAt(0).commonAncestorContainer : null;
    seen.holder = (node instanceof Element ? node : node?.parentElement)?.parentElement;
    seen.focused = document.activeElement;
    if (works) raiseCopy();
    return works;
  }) });
  return seen;
}

test("the older way copies the text selected beside the button, inside what holds it, moving no focus at all", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  const seen = legacy();
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => button.focus());
  // Something the person had selected is selected again once it has copied (set after the focus: jsdom puts a
  // collapsed selection where an element takes the focus).
  const own = document.createRange();
  own.selectNodeContents(document.querySelector(".holder p")!.firstChild!);
  own.setEnd(own.endContainer, 7);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(own);
  expect(window.getSelection()!.toString()).toBe("Connect");
  const moved: EventTarget[] = [];
  const watch = (event: FocusEvent) => moved.push(event.target!);
  document.addEventListener("focusin", watch);
  await act(async () => { fireEvent.click(button); });
  document.removeEventListener("focusin", watch);
  expect(seen.selected).toBe(PHRASE);
  expect(seen.holder).toHaveClass("holder");
  expect(seen.focused).toBe(button);
  expect(moved).toEqual([]);
  expect(button).toHaveFocus();
  // Nothing of it stays in the page (the icon's faces not shown are IconSwap's own), and the person's own selection is back.
  expect(document.querySelectorAll(".holder span[aria-hidden]:not(.ui-swap-face)")).toHaveLength(0);
  expect(window.getSelection()!.toString()).toBe("Connect");
  expect(button).toHaveAttribute("data-state", "copied");
  window.getSelection()!.removeAllRanges();
});

test("where the older way copies, the clipboard API is never asked: no focus moves, no name tooltip opens", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { await Promise.resolve(); throw new Error("denied"); }) } });
  const seen = legacy();
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => button.focus());
  await act(async () => { fireEvent.click(button); });
  expect(seen.selected).toBe(PHRASE);
  expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  expect(button).toHaveFocus();
  expect(tooltip()).toHaveTextContent(/^Copied/);
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(tooltip()).toBeNull();
});

test("it copies in the press itself, before anything is awaited: WebKit refuses a copy tried after an await", async () => {
  // The older way first, in the press; where it cannot copy, the clipboard API is asked in the press too.
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const execCommand = vi.fn(() => { raiseCopy(); return true; });
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => { fireEvent.click(button); });
  expect(execCommand).toHaveBeenCalledWith("copy");
  expect(writeText).not.toHaveBeenCalled();
  await act(async () => {});
  expect(button).toHaveAttribute("data-state", "copied");

  execCommand.mockReturnValue(false);
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  act(() => { fireEvent.click(button); });
  expect(writeText).toHaveBeenCalledWith(PHRASE);
  await act(async () => {});
  expect(button).toHaveAttribute("data-state", "copied");
});

test("the older way puts the text on the clipboard as plain text, as it is, and no copy handler of the page hears it", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  const setData = vi.fn();
  let prevented = false;
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
    prevented = raiseCopy({ setData }).defaultPrevented;
    return true;
  }) });
  const pageCopy = vi.fn();
  document.addEventListener("copy", pageCopy);
  const holderCopy = vi.fn();
  try {
    render(<div onCopy={holderCopy}><Phrase /></div>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy the message" })); });
  } finally { document.removeEventListener("copy", pageCopy); }
  expect(setData).toHaveBeenCalledWith("text/plain", PHRASE);
  expect(prevented).toBe(true);
  expect(pageCopy).not.toHaveBeenCalled();
  expect(holderCopy).not.toHaveBeenCalled();
});

test("an execCommand that says it copied but raised no copy event is not taken at its word: the clipboard API is asked, in the press", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => true) });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => { fireEvent.click(button); });
  expect(writeText).toHaveBeenCalledWith(PHRASE);
  await act(async () => {});
  expect(button).toHaveAttribute("data-state", "copied");
});

test("an execCommand that throws is a way that did not copy: the clipboard API is asked, in the press, and the selection is given back", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => { throw new Error("SecurityError"); }) });
  render(<Phrase />);
  const own = document.createRange();
  own.selectNodeContents(document.querySelector(".holder p")!.firstChild!);
  own.setEnd(own.endContainer, 7);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(own);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => { fireEvent.click(button); });
  expect(writeText).toHaveBeenCalledWith(PHRASE);
  await act(async () => {});
  expect(button).toHaveAttribute("data-state", "copied");
  expect(window.getSelection()!.toString()).toBe("Connect");
  expect(document.querySelectorAll(".holder span[aria-hidden]:not(.ui-swap-face)")).toHaveLength(0);
  window.getSelection()!.removeAllRanges();
});

test("a copy event with no clipboardData (an old engine) still copies, as the selection: nothing prevented, no clipboard API", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  let prevented: boolean | undefined;
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => { prevented = raiseCopy().defaultPrevented; return true; }) });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  await act(async () => { fireEvent.click(button); });
  expect(prevented).toBe(false);
  expect(writeText).not.toHaveBeenCalled();
  expect(button).toHaveAttribute("data-state", "copied");
});

test("a text whose function throws is a copy that failed, said as any other; nothing is left unhandled", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const unhandled = vi.fn();
  process.on("unhandledRejection", unhandled);
  try {
    render(<CopyButton labelled variant="ghost" label="Copy details" text={() => { throw new Error("not ready"); }} />);
    const button = screen.getByRole("button", { name: "Copy details" });
    await act(async () => { fireEvent.click(button); });
    await act(async () => { await Promise.resolve(); });
    expect(writeText).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("data-state", "failed");
    expect(screen.getByRole("status")).toHaveTextContent(/^Could not copy$/);
    expect(unhandled).not.toHaveBeenCalled();
  } finally { process.off("unhandledRejection", unhandled); }
});

test("an empty text copies nothing: the clipboard is left as it was, and it says it could not copy", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const execCommand = vi.fn(() => { raiseCopy(); return true; });
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
  render(<CopyButton labelled variant="ghost" label="Copy details" text="" />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy details" })); });
  expect(execCommand).not.toHaveBeenCalled();
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Copy details" })).toHaveAttribute("data-state", "failed");
});

test("a text given as a function is written out at the press, not on every render", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  const text = vi.fn(() => PHRASE);
  const { rerender } = render(<CopyButton text={text} label="Copy the message" />);
  rerender(<CopyButton text={text} label="Copy the message" />);
  expect(text).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy the message" })); });
  expect(text).toHaveBeenCalledOnce();
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith(PHRASE);
});

test("its own words for Copied are the ones of the press: what is said, and announced, stays what was copied", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  const lines = (n: number) => <CopyButton labelled variant="ghost" text={"line\n".repeat(n)} copied={`Copied ${n} lines.`} />;
  const { rerender } = render(lines(12));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy" })); });
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied 12 lines\.$/);
  // More lines arrive while it says so: it still says what it copied.
  rerender(lines(13));
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied 12 lines\.$/);
  expect(tooltip()).toHaveTextContent(/^Copied 12 lines\./);
});

test("failed, no Copied tooltip: Select and copy shows by the button instead", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { throw new Error("denied"); }) } });
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => false) });
  render(<Phrase />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy the message" })); });
  expect(document.querySelector(".ui-copy-failed")).toHaveTextContent("Select and copy");
  expect(tooltip()?.hasAttribute("data-note") ?? false).toBe(false);
  window.getSelection()?.removeAllRanges();
});

test("pinned in a state (the catalogue's specimens), it shows that state's look", () => {
  render(<><Phrase feedback="copied" /></>);
  expect(screen.getByRole("button", { name: "Copy the message" })).toHaveAttribute("data-state", "copied");
  expect(tooltip()).toHaveTextContent(/^Copied/);
});

/* Labelled: its name in words beside the icon, a Button of its row's role; the same behaviour. */

const DETAILS = JSON.stringify({ state: "service-failed", attempts: 2 }, null, 2);
function Details({ feedback }: { feedback?: CopyFeedback }) {
  return <div className="holder"><CopyButton labelled variant="ghost" size="sm" text={DETAILS} label="Copy details" feedback={feedback} /></div>;
}

test("labelled, its name shows beside the icon and never changes; copied, the ✓ and a Copied note, said to a screen reader", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  exitAnimations();
  render(<Details />);
  const button = screen.getByRole("button", { name: "Copy details" });
  expect(button).toHaveClass("ui-button--ghost", "ui-button--sm");
  expect(button).toHaveTextContent(/^Copy details$/);
  expect(button.querySelector(".ui-copy-icons")).toHaveAttribute("data-show", "copy");
  // Its name is in sight: no tooltip says it again on hover.
  fireEvent.pointerMove(button, { pointerType: "mouse" });
  act(() => { vi.advanceTimersByTime(600); });
  expect(tooltip()).toBeNull();
  await act(async () => { fireEvent.click(button); });
  expect(writeText).toHaveBeenCalledWith(DETAILS);
  expect(button).toHaveAttribute("data-state", "copied");
  expect(button.querySelector(".ui-copy-icons")).toHaveAttribute("data-show", "copied");
  expect(button).toHaveTextContent(/^Copy details$/);
  expect(tooltip()).toHaveTextContent(/^Copied/);
  expect(tooltip()).toHaveAttribute("data-note");
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied$/);
  // Escape puts the note away at once, as the icon's does.
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(tooltip()?.hasAttribute("data-note") ?? false).toBe(false);
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(button).not.toHaveAttribute("data-state");
  // Off again: hovering it opens nothing — no tooltip open at all, empty or with its name (one closing stays in the page
  // here only because jsdom runs no exit animation).
  fireEvent.pointerMove(button, { pointerType: "mouse" });
  act(() => { vi.advanceTimersByTime(600); });
  expect(document.querySelectorAll('.ui-tooltip:not([data-state="closed"])')).toHaveLength(0);
  // The one fading out still says Copied, never an empty bubble nor the name.
  const fading = [...document.querySelectorAll(".ui-tooltip")];
  expect(fading).toHaveLength(1);
  expect(fading[0]).toHaveTextContent(/^Copied/);
});

test("labelled with nothing to select, a refusal says it could not copy in its note (never words under it, over the flow) and to a screen reader", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { throw new Error("denied"); }) } });
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => false) });
  render(<Details />);
  const button = screen.getByRole("button", { name: "Copy details" });
  await act(async () => { fireEvent.click(button); });
  expect(button).toHaveAttribute("data-state", "failed");
  expect(button.querySelector(".ui-copy-icons")).toHaveAttribute("data-show", "failed");
  expect(document.querySelector(".ui-copy-failed")).toBeNull();
  expect(tooltip()).toHaveTextContent(/^Could not copy/);
  expect(tooltip()).toHaveAttribute("data-note");
  expect(screen.getByRole("status")).toHaveTextContent(/^Could not copy$/);
  expect(window.getSelection()?.toString() ?? "").toBe("");
  // Still there past the Copied note's time: a refusal asks for something.
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(tooltip()).toHaveAttribute("data-note");
  act(() => { vi.advanceTimersByTime(COPY_FAILED_MS - COPY_FEEDBACK_MS); });
  expect(button).not.toHaveAttribute("data-state");
});

test("labelled with a target, a refusal selects its text and its note says Select and copy", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => false) });
  function Lines() {
    const target = useRef<HTMLPreElement>(null);
    return <div><pre ref={target}>{"one\ntwo"}</pre><CopyButton labelled variant="ghost" tone="neutral" text={"one\ntwo"} target={target} /></div>;
  }
  render(<Lines />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy" })); });
  expect(tooltip()).toHaveTextContent(/^Select and copy/);
  expect(screen.getByRole("status")).toHaveTextContent(/^Select and copy$/);
  expect(window.getSelection()?.toString()).toBe("one\ntwo");
  window.getSelection()?.removeAllRanges();
});

test("labelled inside an open modal dialog, its note is drawn in the dialog (the top layer), not beneath it", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  render(<dialog open><Details /></dialog>);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy details" })); });
  expect(tooltip()).toHaveTextContent(/^Copied/);
  expect(tooltip()?.closest("dialog")).toBe(document.querySelector("dialog"));
});

test("disabled outside React (a script that finds it by id), it stays disabled as it draws again", () => {
  const { rerender } = render(<CopyButton labelled variant="secondary" text="table" label="Copy as text" id="aggregates-copy" />);
  const button = document.getElementById("aggregates-copy") as HTMLButtonElement;
  button.disabled = true;
  rerender(<CopyButton labelled variant="secondary" text="table, again" label="Copy as text" id="aggregates-copy" feedback="copied" />);
  rerender(<CopyButton labelled variant="secondary" text="table, again" label="Copy as text" id="aggregates-copy" />);
  expect(button.disabled).toBe(true);
});

test("labelled, it can be disabled (nothing to copy yet) and carries the id a script finds it by", () => {
  render(<CopyButton labelled variant="secondary" text="" label="Copy as text" id="aggregates-copy" disabled />);
  const button = screen.getByRole("button", { name: "Copy as text" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("id", "aggregates-copy");
  expect(button).toHaveClass("ui-button--secondary");
});
