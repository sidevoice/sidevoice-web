import { createRef, useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Nav, NavItem } from "./Nav";

/* Nav: a page's sections as a named <nav>, its current entry said (aria-current) and worn by the sliding indicator
 * (indicator.ts, measured here on a layout stood in for jsdom's: each element's box from its data-x/-y/-w/-h, its offsetParent
 * the nearest [data-positioned] above it). */

const LAYOUT = ["offsetParent", "offsetLeft", "offsetTop", "offsetWidth", "offsetHeight"] as const;
const saved = new Map<string, PropertyDescriptor | undefined>();
const num = (element: HTMLElement, key: string) => Number(element.dataset[key] ?? 0);
beforeEach(() => {
  for (const name of LAYOUT) saved.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
  const define = (name: string, get: (this: HTMLElement) => unknown) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  define("offsetParent", function () { return this.parentElement?.closest("[data-positioned]") ?? null; });
  define("offsetLeft", function () { return num(this, "x"); });
  define("offsetTop", function () { return num(this, "y"); });
  define("offsetWidth", function () { return num(this, "w"); });
  define("offsetHeight", function () { return num(this, "h"); });
});
afterEach(() => {
  for (const [name, descriptor] of saved) if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
});

const box = (nav: HTMLElement) => ["--ind-x", "--ind-y", "--ind-w", "--ind-h"].map((name) => nav.style.getPropertyValue(name));

function Sections({ initial = "general", machine = null as string | null, indicator = true }) {
  const [current, setCurrent] = useState(initial);
  return <Nav label="Settings sections" indicator={indicator} currentKey={`${current}/${machine}`} data-positioned className="settings-nav">
    <NavItem id="general" icon={<svg />} current={current === "general"} onClick={() => setCurrent("general")} data-x={12} data-y={12} data-w={216} data-h={40}>General</NavItem>
    <NavItem id="machines" current={current === "machines" ? (machine ? "parent" : true) : false} onClick={() => setCurrent("machines")}
      data-x={12} data-y={54} data-w={216} data-h={40} end={<span className="ui-badge">2</span>}>Machines</NavItem>
    <div className="machine-nav">
      <NavItem id="nuc" sub current={current === "machines" && machine === "nuc"} data-x={40} data-y={96} data-w={188} data-h={34}>nuc</NavItem>
    </div>
  </Nav>;
}

test("a navigation landmark by its name, holding its entries as buttons, with whatever it is given", () => {
  const ref = createRef<HTMLElement>();
  render(<Nav ref={ref} label="Settings sections" hidden={false}><NavItem>General</NavItem></Nav>);
  const nav = screen.getByRole("navigation", { name: "Settings sections" });
  expect(ref.current).toBe(nav);
  expect(nav).toHaveClass("ui-nav");
  expect(screen.getByRole("button", { name: "General" })).toHaveAttribute("type", "button");
});

test("an entry: its icon, its label (the part that gives way), its marks after; sub-entries smaller", () => {
  render(<Sections />);
  const machines = screen.getByRole("button", { name: "Machines 2" });
  expect(machines).toHaveClass("ui-nav-item");
  expect([...machines.children].map((child) => child.tagName + (child.className ? "." + child.className : ""))).toEqual(["SPAN", "SPAN.ui-badge"]);
  expect(screen.getByRole("button", { name: "General" }).firstElementChild!.tagName).toBe("svg");
  expect(screen.getByRole("button", { name: "nuc" })).toHaveClass("ui-nav-item", "ui-nav-item--sub");
});

test("the current entry says so; the one holding a current sub-entry says it holds it", () => {
  const { rerender } = render(<Sections />);
  expect(screen.getByRole("button", { name: "General" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("button", { name: "Machines 2" })).not.toHaveAttribute("aria-current");
  rerender(<Sections initial="machines" machine="nuc" key="nuc" />);
  expect(screen.getByRole("button", { name: "Machines 2" })).toHaveAttribute("aria-current", "true");
  expect(screen.getByRole("button", { name: "nuc" })).toHaveAttribute("aria-current", "page");
});

test("its indicator takes the current entry's box, at once the first time, then glides to the next current one", async () => {
  render(<Sections />);
  const nav = screen.getByRole("navigation");
  expect(nav.querySelector(":scope > .ui-nav-indicator")).toHaveAttribute("aria-hidden", "true");
  expect(box(nav)).toEqual(["12px", "12px", "216px", "40px"]);
  expect(nav).not.toHaveAttribute("data-indicator-ready");
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  fireEvent.click(screen.getByRole("button", { name: "Machines 2" }));
  expect(box(nav)).toEqual(["12px", "54px", "216px", "40px"]);
  // A glide, not a jump: it stays ready, with the time the move takes.
  expect(nav).toHaveAttribute("data-indicator-ready");
  expect(nav.style.getPropertyValue("--ind-dur")).toMatch(/^\d+ms$/);
});

test("to a current sub-entry, under the entry that holds it", () => {
  render(<Sections initial="machines" machine="nuc" />);
  expect(box(screen.getByRole("navigation"))).toEqual(["40px", "96px", "188px", "34px"]);
});

test("without an indicator, nothing slides: no shape, no place (the current entry fills itself)", () => {
  render(<Sections indicator={false} />);
  const nav = screen.getByRole("navigation");
  expect(nav.querySelector(".ui-nav-indicator")).toBeNull();
  expect(nav).not.toHaveAttribute("data-indicator-placed");
  expect(screen.getByRole("button", { name: "General" })).toHaveAttribute("aria-current", "page");
});

test("without a key of the caller's, a new current entry drawn still glides the indicator to it", async () => {
  function Keyless() {
    const [current, setCurrent] = useState("a");
    return <Nav label="Sections" data-positioned>
      <NavItem current={current === "a"} onClick={() => setCurrent("a")} data-x={12} data-y={12} data-w={216} data-h={40}>A</NavItem>
      <NavItem current={current === "b"} onClick={() => setCurrent("b")} data-x={12} data-y={54} data-w={216} data-h={40}>B</NavItem>
    </Nav>;
  }
  render(<Keyless />);
  const nav = screen.getByRole("navigation");
  await waitFor(() => expect(nav).toHaveAttribute("data-indicator-ready"));
  fireEvent.click(screen.getByRole("button", { name: "B" }));
  expect(box(nav)).toEqual(["12px", "54px", "216px", "40px"]);
  expect(nav).toHaveAttribute("data-indicator-ready");
});

test("not current, an entry keeps an aria-current of its caller's", () => {
  render(<Nav label="Steps"><NavItem aria-current="step">Pair</NavItem><NavItem aria-current="step" current>Ready</NavItem></Nav>);
  expect(screen.getByRole("button", { name: "Pair" })).toHaveAttribute("aria-current", "step");
  expect(screen.getByRole("button", { name: "Ready" })).toHaveAttribute("aria-current", "page");
});

test("an entry's press is its caller's", () => {
  const pressed = vi.fn();
  render(<Nav label="Sections"><NavItem onClick={pressed}>Voice</NavItem></Nav>);
  fireEvent.click(screen.getByRole("button", { name: "Voice" }));
  expect(pressed).toHaveBeenCalledTimes(1);
});
