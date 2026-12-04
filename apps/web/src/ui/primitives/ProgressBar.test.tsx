import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ANNOUNCED_MS, ProgressBar } from "./ProgressBar";

/* How far something has got, the same everywhere: its label and its value text in a head over the track, a real
 * progressbar for assistive technology, the status colours by state, and a polite word at each quarter — never at every
 * figure. */

afterEach(() => { vi.useRealTimers(); });

const bar = () => screen.getByRole("progressbar");
const fillOf = (container: HTMLElement) => container.querySelector<HTMLElement>(".ui-progress-fill");
const region = (container: HTMLElement) => container.querySelector("[aria-live=polite]")!;

test("indeterminate: a segment that moves, no figure for assistive technology, named by its visible label", () => {
  const { container } = render(<ProgressBar value={null} label="Checking the model…" />);
  expect(bar()).toHaveAccessibleName("Checking the model…");
  expect(bar().hasAttribute("aria-valuenow")).toBe(false);
  expect(bar().hasAttribute("aria-valuetext")).toBe(false);
  expect(container.querySelector(".ui-progress")).toHaveAttribute("data-indeterminate");
  expect(container.querySelector(".ui-progress-segment")).not.toBeNull();
  expect(fillOf(container)).toBeNull();
  expect(container.querySelector(".ui-progress-value")).toBeNull();
});

test("determinate: label at the head's start, the percentage at its end (hidden: the bar's aria-valuetext says it)", () => {
  const { container } = render(<ProgressBar value={0.42} label="Downloading" />);
  expect(container.querySelector(".ui-progress-label")).toHaveTextContent(/^Downloading$/);
  const value = container.querySelector(".ui-progress-value")!;
  expect(value).toHaveTextContent(/^42%$/);
  expect(value).toHaveAttribute("aria-hidden", "true");
  expect(bar()).toHaveAttribute("aria-valuemin", "0");
  expect(bar()).toHaveAttribute("aria-valuemax", "100");
  expect(bar()).toHaveAttribute("aria-valuenow", "42");
  expect(bar()).toHaveAttribute("aria-valuetext", "42%");
  expect(fillOf(container)!.style.getPropertyValue("--p")).toBe("0.42");
});

test("bytes: the value and the total in bytes, said as megabytes or gigabytes of the whole; the bar still a percentage", () => {
  const { rerender } = render(<ProgressBar value={120e6} max={480e6} units="bytes" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "120 MB of 480 MB");
  expect(bar()).toHaveAttribute("aria-valuenow", "25");
  rerender(<ProgressBar value={1.2e9} max={2.4e9} units="bytes" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "1.2 GB of 2.4 GB");
  rerender(<ProgressBar value={0} max={480e6} units="bytes" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "0 MB of 480 MB");
});

test("a value out of range is held to it, one that is not a number is none; a valueText says it in other words", () => {
  const { container, rerender } = render(<ProgressBar value={1.4} label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuenow", "100");
  rerender(<ProgressBar value={-3} label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuenow", "0");
  rerender(<ProgressBar value={Number.NaN} label="Downloading" />);
  expect(bar().hasAttribute("aria-valuenow")).toBe(false);
  expect(container.querySelector(".ui-progress-segment")).not.toBeNull();
  rerender(<ProgressBar value={0.002} label="Downloading" />);
  // Above 0, at least a dot of the track; the figure as it is.
  expect(fillOf(container)!.style.getPropertyValue("--p")).toBe("0.015");
  expect(bar()).toHaveAttribute("aria-valuenow", "0");
  rerender(<ProgressBar value={3000} max={15000} valueText="12 s left" label="Try" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "12 s left");
  expect(bar()).toHaveAttribute("aria-valuenow", "20");
});

test("states: paused and failed hold their figure and say so first, done is the whole of it; each with its icon", () => {
  const { container, rerender } = render(<ProgressBar value={0.3} state="paused" label="Downloading" />);
  const root = () => container.querySelector(".ui-progress")!;
  expect(root()).toHaveAttribute("data-state", "paused");
  expect(bar()).toHaveAttribute("aria-valuetext", "Paused · 30%");
  expect(container.querySelector(".ui-progress-icon")).not.toBeNull();
  rerender(<ProgressBar value={0.3} state="paused" stateText="No data is arriving" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "No data is arriving · 30%");
  rerender(<ProgressBar value={0.3} state="failed" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "Failed · 30%");
  expect(bar()).toHaveAttribute("aria-valuenow", "30");
  rerender(<ProgressBar value={0.3} state="done" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuetext", "Done");
  expect(bar()).toHaveAttribute("aria-valuenow", "100");
  expect(container.querySelector(".ui-progress-value")).toHaveTextContent(/^Done$/);
  // Done with no figure is done all the same.
  rerender(<ProgressBar value={null} state="done" label="Downloading" />);
  expect(bar()).toHaveAttribute("aria-valuenow", "100");
});

test("the waiting segment and the fill are two elements; from the first figure on the fill is one, so it moves", () => {
  const { container, rerender } = render(<ProgressBar value={null} label="Downloading" />);
  const waiting = container.querySelector(".ui-progress-segment");
  rerender(<ProgressBar value={0.02} label="Downloading" />);
  const first = fillOf(container)!;
  expect(container.querySelector(".ui-progress-segment")).toBeNull();
  expect(first).not.toBe(waiting);
  rerender(<ProgressBar value={0.5} label="Downloading" />);
  expect(fillOf(container)).toBe(first);
  expect(first.style.getPropertyValue("--p")).toBe("0.5");
});

test("a figure lower than the last jumps rather than running the fill back; the next higher one moves again", () => {
  const { container, rerender } = render(<ProgressBar value={0.6} label="Downloading" />);
  expect(fillOf(container)).not.toHaveAttribute("data-back");
  rerender(<ProgressBar value={0.2} label="Downloading" />);
  expect(fillOf(container)).toHaveAttribute("data-back");
  rerender(<ProgressBar value={0.3} label="Downloading" />);
  expect(fillOf(container)).not.toHaveAttribute("data-back");
  // Nothing done yet: no fill to see.
  rerender(<ProgressBar value={0} label="Downloading" />);
  expect(fillOf(container)).toHaveAttribute("data-empty");
});

test("a screen reader hears each quarter reached and each change of state, politely — never every figure, nor the first", () => {
  vi.useFakeTimers();
  const { container, rerender } = render(<ProgressBar value={0.1} label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^$/);
  expect(region(container)).toHaveAttribute("aria-atomic", "true");
  // Not a status role: the bar's region never stands in for the page's own.
  expect(region(container)).not.toHaveAttribute("role");
  rerender(<ProgressBar value={0.2} label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^$/);
  rerender(<ProgressBar value={0.26} label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^Downloading, 26%$/);
  rerender(<ProgressBar value={0.4} label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^Downloading, 26%$/);
  rerender(<ProgressBar value={0.4} state="paused" label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^Downloading, Paused · 40%$/);
  // Said, it goes after a while: nothing stale to come upon later.
  act(() => { vi.advanceTimersByTime(ANNOUNCED_MS); });
  expect(region(container)).toHaveTextContent(/^$/);
  rerender(<ProgressBar value={1} state="done" label="Downloading" />);
  expect(region(container)).toHaveTextContent(/^Downloading, Done$/);
});

test("in its own region, the next step is said too: its label, with its figure if it has one", () => {
  const { container, rerender } = render(<ProgressBar value={0.9} label="Downloading" />);
  rerender(<ProgressBar value={null} label="Checking the model…" />);
  expect(region(container)).toHaveTextContent(/^Checking the model…$/);
});

test("enclosing: no region of its own; its quarters and states written as plain text for its caller's region, without the label it says", () => {
  vi.useFakeTimers();
  const { container, rerender } = render(<div role="status"><ProgressBar value={0.1} label="Downloading…" announce="enclosing" /></div>);
  const said = () => container.querySelector(".ui-progress > .sr-only:last-child")!;
  expect(container.querySelector(".ui-progress [aria-live]")).toBeNull();
  rerender(<div role="status"><ProgressBar value={0.3} label="Downloading…" announce="enclosing" /></div>);
  expect(said()).toHaveTextContent(/^30%$/);
  rerender(<div role="status"><ProgressBar value={0.3} state="paused" stateText="No data is arriving" label="Downloading…" announce="enclosing" /></div>);
  expect(said()).toHaveTextContent(/^No data is arriving · 30%$/);
  // The next step: the caller's region says its label; what was said of the last goes.
  rerender(<div role="status"><ProgressBar value={null} label="Checking the model…" announce="enclosing" /></div>);
  expect(said()).toHaveTextContent(/^$/);
});

test("announce off: no region at all", () => {
  const { container } = render(<ProgressBar value={0.1} label="Try" announce={false} />);
  expect(container.querySelector("[aria-live]")).toBeNull();
});

test("hideLabel keeps the name for assistive technology and the value in sight; compact is the track alone", () => {
  const { container, rerender } = render(<ProgressBar value={0.5} valueText="7 s left" label="Try" hideLabel />);
  expect(bar()).toHaveAccessibleName("Try");
  expect(container.querySelector(".ui-progress-label")).toHaveClass("sr-only");
  expect(container.querySelector(".ui-progress-value")).toHaveTextContent(/^7 s left$/);
  // Nothing in sight to say yet: the head keeps its line, empty, so nothing below moves when a figure comes.
  rerender(<ProgressBar value={null} label="Updating…" hideLabel />);
  expect(container.querySelector(".ui-progress-head")).not.toBeNull();
  expect(container.querySelector(".ui-progress-value")).toBeNull();
  expect(bar()).toHaveAccessibleName("Updating…");
  rerender(<ProgressBar value={0.5} label="Transcription" compact size="sm" />);
  expect(container.querySelector(".ui-progress-head")).toBeNull();
  expect(container.querySelector(".ui-progress")).toHaveAttribute("data-size", "sm");
  expect(bar()).toHaveAccessibleName("Transcription");
  expect(bar()).toHaveAttribute("aria-valuetext", "50%");
});

test("labelId names the label, so something else can be described by it", () => {
  render(<><ProgressBar value={0.5} label="Sidevoice 0.4.0 · Downloading…" labelId="row-copy" /><button aria-describedby="row-copy">Cancel</button></>);
  expect(screen.getByRole("button")).toHaveAccessibleDescription("Sidevoice 0.4.0 · Downloading…");
  expect(bar()).toHaveAccessibleName("Sidevoice 0.4.0 · Downloading…");
});
