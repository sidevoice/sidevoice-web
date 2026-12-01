import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Button, SPINNER_AFTER_MS, SPINNER_MIN_MS } from "./Button";

/* The button's busy state (R1 §2.7): busy at once for assistive tech and for presses, a spinner only once the wait has lasted
 * 150ms, and a spinner shown stays 400ms from when it showed, so a quick action never flashes one and a slow one never
 * blinks; its words stay its name. And the side of an icon after its words (Continue →), which the stylesheet cannot see. */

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
  wait(SPINNER_AFTER_MS);
  expect(spinner()).not.toBeNull();
  expect(button).toHaveAttribute("data-loading");
  // Its words stay in the button, faded by the stylesheet, not removed: still its name.
  expect(button).toHaveAccessibleName("Save");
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

test("a press does nothing while it is busy, nor while its spinner is still held", () => {
  const onClick = vi.fn();
  const { rerender } = render(<Button variant="primary" loading onClick={onClick}>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  fireEvent.click(button);
  wait(SPINNER_AFTER_MS);
  rerender(<Button variant="primary" onClick={onClick}>Save</Button>);
  fireEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
  wait(SPINNER_MIN_MS);
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);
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
