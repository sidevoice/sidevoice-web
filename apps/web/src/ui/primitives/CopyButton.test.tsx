import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { COPY_FEEDBACK_MS, CopyButton, type CopyFeedback } from "./CopyButton";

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

/** The older way to copy (execCommand), answering `works`, and what it saw as it copied. */
function legacy(works = true) {
  const seen: { selected?: string; holder?: Element | null; focused?: Element | null } = {};
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
    const selection = window.getSelection()!;
    seen.selected = selection.toString();
    // The node that holds what is selected (the hidden span), and what holds that.
    const node = selection.rangeCount ? selection.getRangeAt(0).commonAncestorContainer : null;
    seen.holder = (node instanceof Element ? node : node?.parentElement)?.parentElement;
    seen.focused = document.activeElement;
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
  // Nothing of it stays in the page, and the person's own selection is back.
  expect(document.querySelectorAll(".holder span[aria-hidden]")).toHaveLength(0);
  expect(window.getSelection()!.toString()).toBe("Connect");
  expect(button).toHaveAttribute("data-state", "copied");
  window.getSelection()!.removeAllRanges();
});

test("a clipboard that refuses later (asynchronously) falls back the same way: no focus moves, no name tooltip opens", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { await Promise.resolve(); throw new Error("denied"); }) } });
  const seen = legacy();
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  act(() => button.focus());
  await act(async () => { fireEvent.click(button); });
  expect(seen.selected).toBe(PHRASE);
  expect(button).toHaveFocus();
  expect(tooltip()).toHaveTextContent(/^Copied/);
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(tooltip()).toBeNull();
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
