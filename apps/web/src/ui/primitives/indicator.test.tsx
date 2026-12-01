import { afterEach, beforeEach, expect, test } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { currentEntry, glide, useIndicator } from "./indicator";

/* The sliding indicator's measure (indicator.ts), on a layout stood in for jsdom's, which lays nothing out: each element's
 * box comes from its data-x / data-y / data-w / data-h, its offsetParent is the nearest [data-positioned] above it, and one
 * marked data-gone is not drawn (no offsetParent, as display: none). */

const LAYOUT = ["offsetParent", "offsetLeft", "offsetTop", "offsetWidth", "offsetHeight"] as const;
const saved = new Map<string, PropertyDescriptor | undefined>();
const num = (element: HTMLElement, key: string) => Number(element.dataset[key] ?? 0);

beforeEach(() => {
  for (const name of LAYOUT) saved.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
  const define = (name: string, get: (this: HTMLElement) => unknown) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  define("offsetParent", function () { return this.closest("[data-gone]") ? null : this.parentElement?.closest("[data-positioned]") ?? null; });
  define("offsetLeft", function () { return num(this, "x"); });
  define("offsetTop", function () { return num(this, "y"); });
  define("offsetWidth", function () { return num(this, "w"); });
  define("offsetHeight", function () { return num(this, "h"); });
});
afterEach(() => {
  for (const [name, descriptor] of saved) if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
});

type Entry = { id: string; x: number; y: number; w: number; h: number; nested?: boolean; gone?: boolean };
const ENTRIES: Entry[] = [
  { id: "general", x: 12, y: 12, w: 216, h: 40 },
  { id: "machines", x: 12, y: 54, w: 216, h: 40 },
  // A sub-entry in a list that is not positioned itself: its offset is from the nav.
  { id: "nuc", x: 40, y: 96, w: 188, h: 34, nested: true },
  { id: "hidden", x: 12, y: 140, w: 216, h: 40, gone: true },
];

/** `above`: an entry shown above the others later (a section that appears), which moves every entry down by 42. */
function Nav({ current, above = false }: { current: string | null; above?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  useIndicator(nav, () => currentEntry(nav.current), current);
  const entry = (item: Entry) => <button key={item.id} type="button" className="ui-nav-item" id={item.id} aria-current={item.id === current ? "page" : undefined}
    data-x={item.x} data-y={item.y + (above ? 42 : 0)} data-w={item.w} data-h={item.h} data-gone={item.gone || undefined}>{item.id}</button>;
  return <nav ref={nav} className="ui-nav" data-positioned>
    <span className="ui-nav-indicator" aria-hidden />
    {above && <button type="button" className="ui-nav-item" data-x={12} data-y={12} data-w={216} data-h={40}>updates</button>}
    {ENTRIES.filter((item) => !item.nested).map(entry)}
    <div className="machine-nav">{ENTRIES.filter((item) => item.nested).map(entry)}</div>
  </nav>;
}
const box = (nav: HTMLElement) => ["--ind-x", "--ind-y", "--ind-w", "--ind-h"].map((name) => nav.style.getPropertyValue(name));

test("the indicator takes the current entry's box, and moves (it does not jump) once it has been placed", async () => {
  const { container, rerender } = render(<Nav current="general" />);
  const nav = container.querySelector<HTMLElement>("nav")!;
  expect(box(nav)).toEqual(["12px", "12px", "216px", "40px"]);
  expect(nav).toHaveAttribute("data-indicator-placed");
  // The first place is taken without a transition: the CSS moves it only once it is ready, a frame later.
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  rerender(<Nav current="machines" />);
  expect(box(nav)).toEqual(["12px", "54px", "216px", "40px"]);
  expect(nav).toHaveAttribute("data-indicator-ready");
});

test("a sub-entry nested in a list is measured from the navigation, shorter and indented", () => {
  const { container } = render(<Nav current="nuc" />);
  expect(box(container.querySelector<HTMLElement>("nav")!)).toEqual(["40px", "96px", "188px", "34px"]);
});

test("with nothing current, or the current entry not drawn, it has no place and is not ready", async () => {
  const { container, rerender } = render(<Nav current="general" />);
  const nav = container.querySelector<HTMLElement>("nav")!;
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  rerender(<Nav current={null} />);
  expect(nav).not.toHaveAttribute("data-indicator-placed");
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  rerender(<Nav current="hidden" />);
  expect(nav).not.toHaveAttribute("data-indicator-placed");
  // Back to one that is drawn: placed at once, without a flight from where it last was.
  rerender(<Nav current="machines" />);
  expect(nav).toHaveAttribute("data-indicator-placed");
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  expect(box(nav)).toEqual(["12px", "54px", "216px", "40px"]);
});

test("the current entry is the deepest one (a machine), else the one that holds it", () => {
  document.body.innerHTML = `<nav><button class="ui-nav-item" id="machines" aria-current="true"></button><button class="ui-nav-item" id="nuc" aria-current="page"></button></nav>`;
  expect(currentEntry(document.querySelector("nav"))?.id).toBe("nuc");
  document.getElementById("nuc")!.removeAttribute("aria-current");
  expect(currentEntry(document.querySelector("nav"))?.id).toBe("machines");
  document.body.innerHTML = "";
});

test("an entry shown above the current one moves it at once, without a glide (only a new choice glides)", async () => {
  const { container, rerender } = render(<Nav current="machines" />);
  const nav = container.querySelector<HTMLElement>("nav")!;
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  rerender(<Nav current="machines" above />);
  // The new entry is seen by the observer (a microtask): placed again, with no transition for that frame.
  await waitFor(() => expect(box(nav)).toEqual(["12px", "96px", "216px", "40px"]));
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
});

const glideOf = (nav: HTMLElement) => ["--ind-dur", "--ind-lag-t", "--ind-lag-b", "--ind-lag-l", "--ind-lag-r"].map((name) => nav.style.getPropertyValue(name));

test("a glide takes longer for a longer way, but less than in step with it: a hop 240ms, four entries or more 280ms", () => {
  const hop = glide([12, 12, 216, 40], [12, 54, 216, 40]);
  const twoDown = glide([12, 12, 216, 40], [12, 96, 216, 40]);
  const long = glide([12, 12, 216, 40], [12, 412, 216, 40]);
  expect(hop.duration).toBe(240);
  expect(twoDown.duration).toBeGreaterThan(hop.duration);
  expect(twoDown.duration).toBeLessThan(2 * hop.duration);
  expect(long.duration).toBe(280);
  expect(glide([12, 12, 216, 40], [12, 4000, 216, 40]).duration).toBe(280);
  // With the trailing edge's lag, every glide ends within the 300ms a moving control is given.
  for (const to of [54, 96, 138, 180, 222, 412, 4000]) {
    const { duration, lag } = glide([12, 12, 216, 40], [12, to, 216, 40]);
    expect(duration + Math.max(lag.t, lag.b)).toBeLessThanOrEqual(300);
  }
});

test("the trailing edge lags (down the list the top one, up it the bottom one), so the shape stretches and settles", () => {
  const down = glide([12, 12, 216, 40], [12, 54, 216, 40]);
  expect(down.lag.b).toBe(0);
  expect(down.lag.t).toBeGreaterThanOrEqual(20);
  expect(down.lag.t).toBeLessThanOrEqual(40);
  const up = glide([12, 54, 216, 40], [12, 12, 216, 40]);
  expect(up.lag).toEqual({ t: 0, b: down.lag.t, l: 0, r: 0 });
  // A long way stretches no more than a few entries' worth: the lag shortens as the way grows.
  const long = glide([12, 12, 216, 40], [12, 412, 216, 40]);
  expect(long.lag.t).toBeGreaterThan(0);
  expect(long.lag.t).toBeLessThan(down.lag.t);
  // Into an indented sub-entry below: the start edge moves away from where it was (it trails too); the end edge stays.
  const into = glide([12, 54, 216, 40], [40, 96, 188, 34]);
  expect(into.lag.l).toBe(into.lag.t);
  expect(into.lag.r).toBe(0);
  expect(glide([12, 12, 216, 40], [12, 12, 216, 40]).lag).toEqual({ t: 0, b: 0, l: 0, r: 0 });
});

test("a new choice says how it glides; the first place, and a place the layout gives it, do not", async () => {
  const { container, rerender } = render(<Nav current="general" />);
  const nav = container.querySelector<HTMLElement>("nav")!;
  expect(glideOf(nav)).toEqual(["", "", "", "", ""]);
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  rerender(<Nav current="machines" />);
  const [duration, top, bottom] = glideOf(nav);
  expect(duration).toBe("240ms");
  expect(parseFloat(top)).toBeGreaterThan(0);
  expect(bottom).toBe("0ms");
  rerender(<Nav current="general" />);
  const back = glideOf(nav);
  expect(back.slice(1, 3)).toEqual(["0ms", top]);
  // The layout moving it (an entry shown above) is taken at once: not ready for that frame, and how it glides untouched.
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  rerender(<Nav current="general" above />);
  await waitFor(() => expect(box(nav)[1]).toBe("54px"));
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  expect(glideOf(nav)).toEqual(back);
});

test("the edges move one by one only where the engine animates a registered custom property", () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "CSS");
  try {
    Object.defineProperty(globalThis, "CSS", { configurable: true, writable: true, value: undefined });
    const plain = render(<Nav current="general" />);
    expect(plain.container.querySelector("nav")).not.toHaveAttribute("data-indicator-edges");
    plain.unmount();
    Object.defineProperty(globalThis, "CSS", { configurable: true, writable: true, value: { registerProperty: () => undefined } });
    const edges = render(<Nav current="general" />);
    expect(edges.container.querySelector("nav")).toHaveAttribute("data-indicator-edges");
  } finally {
    if (saved) Object.defineProperty(globalThis, "CSS", saved); else delete (globalThis as { CSS?: unknown }).CSS;
  }
});
