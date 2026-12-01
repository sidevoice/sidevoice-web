import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Button, SPINNER_AFTER_MS, SPINNER_MIN_MS } from "./Button";

/* The button's busy state (R1 §2.7): busy at once for assistive tech and for presses, a spinner only once the wait has lasted
 * 150ms, and a spinner shown stays 400ms from when it showed — for the eye only — so a quick action never flashes one and a
 * slow one never blinks; its words fade, staying its name. And the side of an icon after its words (Continue →), which the
 * stylesheet cannot see. */

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const spinner = () => document.querySelector(".ui-spinner");

test("a quick action shows no spinner at all, and its words never fade", () => {
  const { rerender } = render(<Button variant="primary" loading>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  expect(button).toHaveAttribute("aria-busy", "true");
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).not.toHaveAttribute("data-loading");
  wait(SPINNER_AFTER_MS - 10);
  rerender(<Button variant="primary">Save</Button>);
  wait(SPINNER_AFTER_MS + SPINNER_MIN_MS);
  expect(spinner()).toBeNull();
  expect(button).not.toHaveAttribute("data-loading");
  expect(button).not.toHaveAttribute("aria-busy");
  expect(button).not.toHaveAttribute("aria-disabled");
});

test("a slow one shows its spinner after 150ms and keeps it 400ms from then, though the wait ends sooner", () => {
  const { rerender } = render(<Button variant="primary" loading>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  // There from the press, unseen (the stylesheet shows it with data-loading).
  expect(spinner()).not.toBeNull();
  wait(SPINNER_AFTER_MS - 1);
  expect(button).not.toHaveAttribute("data-loading");
  wait(1);
  expect(button).toHaveAttribute("data-loading");
  wait(50);
  rerender(<Button variant="primary">Save</Button>);
  expect(button).not.toHaveAttribute("aria-busy");
  wait(SPINNER_MIN_MS - 50 - 1);
  expect(spinner()).not.toBeNull();
  wait(1);
  expect(spinner()).toBeNull();
  expect(button).not.toHaveAttribute("data-loading");
  expect(button).not.toHaveAttribute("aria-disabled");
});

test("a wait longer than the hold ends with the wait; busy again while held keeps the one spinner", () => {
  const { rerender } = render(<Button variant="tonal" loading>Connect</Button>);
  wait(SPINNER_AFTER_MS + SPINNER_MIN_MS + 100);
  rerender(<Button variant="tonal">Connect</Button>);
  expect(spinner()).toBeNull();
  rerender(<Button variant="tonal" loading>Connect</Button>);
  wait(SPINNER_AFTER_MS);
  const first = spinner();
  rerender(<Button variant="tonal">Connect</Button>);
  wait(100);
  rerender(<Button variant="tonal" loading>Connect</Button>);
  wait(SPINNER_MIN_MS);
  expect(spinner()).toBe(first);
});

test("a press does nothing while it is busy; once the wait is over it counts, though the spinner still shows", () => {
  const onClick = vi.fn();
  const { rerender } = render(<Button variant="primary" loading onClick={onClick}>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  fireEvent.click(button);
  wait(SPINNER_AFTER_MS);
  fireEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
  rerender(<Button variant="primary" onClick={onClick}>Save</Button>);
  expect(button).toHaveAttribute("data-loading");
  expect(button).not.toHaveAttribute("aria-disabled");
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test("the stylesheet fades the words under the spinner (never hides them: they are the name) and shows it only with data-loading", () => {
  const css = readFileSync(resolve(process.cwd(), "src/ui/styles/components.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css).toContain(".ui-button[data-loading] .ui-button-content { opacity: 0; }");
  expect(css).not.toMatch(/\.ui-button-content \{[^}]*visibility/);
  expect(css).toMatch(/\.ui-button > \.ui-spinner \{ opacity: 0;/);
  expect(css).toContain(".ui-button[data-loading] > .ui-spinner { opacity: 1; }");
  // A busy button keeps its own colours: the disabled look leaves it out.
  expect(css).toContain(`.ui-button:is(:disabled, [aria-disabled="true"]):not([aria-busy="true"], [data-loading]) {`);
  // The icon after the words takes the end's 2px.
  expect(css).toMatch(/\.ui-button\[data-icon-end\]:not\(\.ui-button--icon, \.ui-button--link\):has\(> \.ui-button-content > :is\(svg, \.ui-swap--icon\):last-child\) \{ padding-inline-end: calc\(var\(--b-pad\) - 2px\); \}/);
});

test("blocked by a reason, it stays focusable, reads the reason and a press asks where it is blocked", () => {
  const onBlocked = vi.fn();
  const onClick = vi.fn();
  render(<><Button variant="primary" disabled blockedBy="why" onBlocked={onBlocked} onClick={onClick}>Continue</Button><p id="why">Allow the microphone first.</p></>);
  const button = screen.getByRole("button", { name: "Continue" });
  expect(button).not.toBeDisabled();
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).toHaveAccessibleDescription("Allow the microphone first.");
  fireEvent.click(button);
  expect(onBlocked).toHaveBeenCalledTimes(1);
  expect(onClick).not.toHaveBeenCalled();
});

test("an icon after the words, and none before, is told to the stylesheet; one before them is not", () => {
  const Icon = () => <svg aria-hidden />;
  const { rerender } = render(<Button variant="primary">Continue<Icon /></Button>);
  const button = screen.getByRole("button");
  expect(button).toHaveAttribute("data-icon-end");
  rerender(<Button variant="primary"><Icon />Download</Button>);
  expect(button).not.toHaveAttribute("data-icon-end");
  rerender(<Button variant="primary">{"Continue"}{" "}{false}<Icon /></Button>);
  expect(button).toHaveAttribute("data-icon-end");
  rerender(<Button variant="primary">Continue</Button>);
  expect(button).not.toHaveAttribute("data-icon-end");
});
