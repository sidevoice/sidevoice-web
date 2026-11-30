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

test("copied, its tooltip says Copied over it while the check shows, then goes; the name stays what it does", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  expect(tooltip()).toBeNull();
  await act(async () => { fireEvent.click(button); });
  expect(button).toHaveAttribute("data-state", "copied");
  // In sight, where the eye is, marked as a note (ui.css: it scales in from the button, or fades in under reduced motion).
  expect(tooltip()).toHaveTextContent(/^Copied/);
  expect(tooltip()).toHaveAttribute("data-note");
  // Said to a screen reader in the live region, as before; the button's name is still what it does.
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied$/);
  expect(button).toHaveAccessibleName("Copy the message");
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  expect(button).not.toHaveAttribute("data-state");
  // On its way out it still says Copied (never the button's name), and is no longer a note.
  expect(tooltip()?.textContent ?? "").not.toMatch(/Copy the message/);
  expect(tooltip()?.hasAttribute("data-note") ?? false).toBe(false);
});

test("Escape puts the Copied tooltip away at once, and the next copy shows it again", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  await act(async () => { fireEvent.click(button); });
  expect(tooltip()).toHaveAttribute("data-note");
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(tooltip()?.hasAttribute("data-note") ?? false).toBe(false);
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
  await act(async () => { fireEvent.click(button); });
  expect(tooltip()).toHaveAttribute("data-note");
});

test("the older way copies through a field beside the button, inside what holds it, and gives the focus back", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  // Where the field is, and what has the focus, as it copies.
  const seen: { holder?: Element | null; focused?: Element | null } = {};
  Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
    seen.holder = document.querySelector("textarea")?.parentElement;
    seen.focused = document.activeElement;
    return true;
  }) });
  // A browser focuses a field as it selects it; jsdom does not.
  const select = HTMLTextAreaElement.prototype.select;
  vi.spyOn(HTMLTextAreaElement.prototype, "select").mockImplementation(function (this: HTMLTextAreaElement) { this.focus(); select.call(this); });
  render(<Phrase />);
  const button = screen.getByRole("button", { name: "Copy the message" });
  button.focus();
  await act(async () => { fireEvent.click(button); });
  expect(seen.holder).toHaveClass("holder");
  expect(seen.focused?.tagName).toBe("TEXTAREA");
  expect(document.querySelector("textarea")).toBeNull();
  expect(button).toHaveFocus();
  expect(button).toHaveAttribute("data-state", "copied");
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
