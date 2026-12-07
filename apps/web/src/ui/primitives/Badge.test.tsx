import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Badge } from "./Badge";
import { CheckIcon } from "../icons/Icons";
import { STATUS_TONE, type Status } from "./status";

/* A badge says a live state by its meaning (the status table decides its colour and its dot) or a fact by its tone, on
 * one line always: cut short where its row has no room, its whole label in a Tooltip only then, and in its text. */

/** Whether a label is drawn cut short: jsdom lays nothing out, so the test says how wide a label is and what it shows. */
let cut = false;
/** jsdom counts any focus as visible: whether the last focus was a key's is the test's to say (as Tooltip.test). */
let keyboard = false;
const matches = Element.prototype.matches;
beforeEach(() => {
  cut = false;
  keyboard = false;
  // A label out of the page measures nothing, as in a browser.
  const label = (element: HTMLElement) => element.classList.contains("ui-badge-label") && element.isConnected;
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) { return label(this) && cut ? 240 : 0; });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) { return label(this) && cut ? 120 : 0; });
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === ":focus-visible" ? keyboard && document.activeElement === this : matches.call(this, selector);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const badge = () => document.querySelector<HTMLElement>(".ui-badge")!;
/** Past the tooltip's delay. */
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 600)));

test("a live state names its meaning: its tone and its dot come from the one table", () => {
  const expected: Record<Status, [string, string | null]> = {
    connected: ["positive", "connected"], disconnected: ["neutral", "disconnected"], attention: ["warning", "attention"],
    error: ["danger", "error"], pending: ["neutral", null],
  };
  for (const status of Object.keys(STATUS_TONE) as Status[]) {
    const { container, unmount } = render(<Badge status={status}>{status}</Badge>);
    const element = container.firstElementChild as HTMLElement;
    expect(element).toHaveAttribute("data-tone", expected[status][0]);
    expect(element).toHaveAttribute("data-status", status);
    // The dot is the StatusDot of the same meaning (its colour the --sv-status-* token), hidden from a screen reader.
    const dot = element.querySelector(".ui-badge-dot");
    expect(dot?.getAttribute("data-kind") ?? null).toBe(expected[status][1]);
    if (dot) expect(dot).toHaveAttribute("aria-hidden");
    unmount();
  }
});

test("the status rule: grey not connected, green connected, amber needs attention, red errors only", () => {
  expect(STATUS_TONE).toEqual({ connected: "positive", disconnected: "neutral", attention: "warning", error: "danger", pending: "neutral" });
  expect(Object.entries(STATUS_TONE).filter(([, tone]) => tone === "danger").map(([status]) => status)).toEqual(["error"]);
});

test("a status's icon takes its dot's place; a fact keeps its tone and has no dot", () => {
  render(<><Badge status="connected" icon={<CheckIcon size={12} />}>Allowed</Badge><Badge tone="accent">Recommended</Badge></>);
  const [allowed, recommended] = document.querySelectorAll<HTMLElement>(".ui-badge");
  expect(allowed.querySelector(".ui-badge-dot")).toBeNull();
  expect(allowed.querySelector("svg")).not.toBeNull();
  expect(allowed).toHaveAttribute("data-tone", "positive");
  expect(recommended).toHaveAttribute("data-tone", "accent");
  expect(recommended).not.toHaveAttribute("data-status");
  expect(recommended.querySelector(".ui-badge-dot")).toBeNull();
});

test("a label that fits is one line with no tooltip and no tab stop", async () => {
  render(<Badge tone="accent">GPU · Metal</Badge>);
  expect(badge().querySelector(".ui-badge-label")).toHaveTextContent(/^GPU · Metal$/);
  expect(badge()).not.toHaveAttribute("data-cut");
  expect(badge()).not.toHaveAttribute("tabindex");
  expect(badge()).not.toHaveAttribute("data-wrap");
});

test("a label cut short: its whole text in a tooltip, reachable by keyboard, and whole for a screen reader", async () => {
  cut = true;
  render(<Badge tone="accent">GPU · Apple M3 Max (40-core) · Metal</Badge>);
  expect(badge()).toHaveAttribute("data-cut");
  expect(badge()).toHaveAttribute("tabindex", "0");
  // The ellipsis is drawn; the text is all there.
  expect(badge()).toHaveTextContent(/^GPU · Apple M3 Max \(40-core\) · Metal$/);
  keyboard = true;
  act(() => { badge().focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("GPU · Apple M3 Max (40-core) · Metal");
});

test("cut short inside a control, the control keeps the focus and the press", async () => {
  cut = true;
  const pressed = vi.fn();
  render(<>
    <button type="button" onClick={pressed}>Needs attention <Badge status="attention">Verbindungsstatus ist unbekannt</Badge></button>
    <label><input type="checkbox" />Recommended build <Badge tone="accent">Empfohlen für dieses Gerät</Badge></label>
  </>);
  const [inButton, inLabel] = document.querySelectorAll<HTMLElement>(".ui-badge");
  for (const element of [inButton, inLabel]) {
    expect(element).toHaveAttribute("data-cut");
    expect(element).not.toHaveAttribute("tabindex");
  }
  fireEvent.click(inButton);
  expect(pressed).toHaveBeenCalledTimes(1);
  fireEvent.click(inLabel);
  expect(screen.getByRole("checkbox")).toBeChecked();
});

test("a badge hidden from a screen reader never becomes a tab stop; one whose caller has its own tooltip adds none", async () => {
  cut = true;
  render(<><Badge aria-hidden="true" className="hidden-one">3 conversations and more</Badge><Badge tooltip={false} className="own-one">opus-4.5 · high</Badge></>);
  const hidden = document.querySelector<HTMLElement>(".hidden-one")!;
  const own = document.querySelector<HTMLElement>(".own-one")!;
  expect(hidden).not.toHaveAttribute("tabindex");
  expect(own).not.toHaveAttribute("data-cut");
  expect(own).not.toHaveAttribute("tabindex");
  keyboard = true;
  act(() => { own.setAttribute("tabindex", "0"); own.focus(); });
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("cut short or not, it is the same element: focus stays on it, nothing is drawn again, and it settles", () => {
  const { rerender } = render(<Badge status="connected" tabIndex={-1}>Allowed</Badge>);
  const before = badge();
  const label = before.querySelector(".ui-badge-label");
  act(() => { badge().focus(); });
  expect(badge()).toHaveFocus();
  cut = true;
  rerender(<Badge status="connected" tabIndex={-1}>Allowed now</Badge>);
  expect(badge()).toBe(before);
  expect(badge().querySelector(".ui-badge-label")).toBe(label);
  expect(badge()).toHaveAttribute("data-cut");
  expect(badge()).toHaveFocus();
  cut = false;
  rerender(<Badge status="connected" tabIndex={-1}>Allowed</Badge>);
  expect(badge()).toBe(before);
  expect(badge()).not.toHaveAttribute("data-cut");
  // Its own tabIndex wins: a focus target only code reaches stays one.
  expect(badge()).toHaveAttribute("tabindex", "-1");
});

test("its own colour and tab stop win over what a caller spreads", () => {
  render(<Badge status="attention" {...{ "data-tone": "danger", "data-status": "error" }}>Needs attention</Badge>);
  expect(badge()).toHaveAttribute("data-tone", "warning");
  expect(badge()).toHaveAttribute("data-status", "attention");
});

test("a count is never cut short and has no label to measure", () => {
  cut = true;
  render(<Badge tone="accent" appearance="solid" count={12} />);
  expect(badge()).toHaveTextContent(/^12$/);
  expect(badge().querySelector(".ui-badge-label")).toBeNull();
  expect(badge()).not.toHaveAttribute("data-cut");
});

test("a count past its max says max+, and is a pill; at or under it, every digit", () => {
  const { rerender } = render(<Badge appearance="solid" size="xs" count={100} max={99} />);
  expect(badge()).toHaveTextContent(/^99\+$/);
  expect(badge()).toHaveAttribute("data-count", "many");
  rerender(<Badge appearance="solid" size="xs" count={99} max={99} />);
  expect(badge()).toHaveTextContent(/^99$/);
  rerender(<Badge appearance="solid" size="xs" count={3} max={99} />);
  expect(badge()).toHaveTextContent(/^3$/);
  expect(badge()).toHaveAttribute("data-count", "one");
  // No max: the whole count, however long.
  rerender(<Badge appearance="solid" size="xs" count={1234} />);
  expect(badge()).toHaveTextContent(/^1234$/);
});

test("a count on an icon is ringed only when asked (the gear's, the conversations rail's)", () => {
  const { rerender } = render(<Badge appearance="solid" size="xs" count={3} />);
  expect(badge()).not.toHaveAttribute("data-ring");
  rerender(<Badge appearance="solid" size="xs" count={3} ring />);
  expect(badge()).toHaveAttribute("data-ring");
});
