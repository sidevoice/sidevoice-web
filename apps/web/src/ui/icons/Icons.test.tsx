import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { ComponentType } from "react";
import * as Icons from "./Icons";
import { CaptionsOffIcon, ReadTicksIcon, StateGlyph, type StateGlyphKind } from "./Icons";
import DRAWINGS from "./sets/tabler";
import { ICON_KEYS, type IconKey } from "./sets/map";

afterEach(cleanup);

/* The set (Tabler, at its own line) and the one place that says which drawing each meaning, and each state, wears. */

const KINDS: StateGlyphKind[] = ["listening", "transcribing", "speaking", "working", "muted", "holding", "offline"];
const componentName = (key: IconKey) => key[0].toUpperCase() + key.slice(1) + "Icon";

test("every state has an icon of its own, hidden from assistive tech, and the class its colour hangs on", () => {
  const seen = new Set<string>();
  for (const kind of KINDS) {
    const { container, unmount } = render(<StateGlyph kind={kind} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveClass("state-glyph", "state-glyph-" + kind);
    expect(svg).toHaveAttribute("aria-hidden", "true");
    // The line of the whole set: 2, round caps and joins, never a fill of its own.
    expect(svg).toHaveAttribute("stroke-width", "2");
    expect(svg).toHaveAttribute("stroke-linecap", "round");
    expect(svg).toHaveAttribute("stroke-linejoin", "round");
    expect(svg).toHaveAttribute("fill", "none");
    seen.add(svg.innerHTML);
    unmount();
  }
  // Seven states, seven drawings.
  expect(seen.size).toBe(KINDS.length);
});

test("the icon's size is the caller's, its own default otherwise", () => {
  const { container } = render(<><StateGlyph kind="holding" /><StateGlyph kind="holding" size={11} /><CaptionsOffIcon /></>);
  const [a, b, c] = [...container.querySelectorAll("svg")];
  expect([a.getAttribute("width"), b.getAttribute("width"), c.getAttribute("width")]).toEqual(["16", "11", "22"]);
});

test("every meaning has its component, which draws the set's drawing for it and names the meaning", () => {
  for (const key of ICON_KEYS) {
    const Icon = (Icons as unknown as Record<string, ComponentType>)[componentName(key)];
    expect(Icon, componentName(key)).toBeTypeOf("function");
    const { container, unmount } = render(<Icon />);
    const svg = container.querySelector("svg")!;
    expect(svg, key).toHaveAttribute("data-icon-key", key);
    expect(svg.getAttribute("viewBox"), key).toBe("0 0 24 24");
    // As the generator wrote it, parsed and serialised as the page has it.
    const expected = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    expected.innerHTML = DRAWINGS.icons[key];
    expect(svg.innerHTML, key).toBe(expected.innerHTML);
    unmount();
  }
});

test("a box wider than tall keeps the square drawing at its height: the read ticks, 15 by 10, and at a size, its width", () => {
  const { container } = render(<><ReadTicksIcon /><ReadTicksIcon size={30} /></>);
  const [a, b] = [...container.querySelectorAll("svg")];
  expect([a.getAttribute("width"), a.getAttribute("height")]).toEqual(["15", "10"]);
  expect([b.getAttribute("width"), b.getAttribute("height")]).toEqual(["30", "20"]);
});

test("turning captions off is the set's own struck drawing, not one the room cuts", () => {
  const { container } = render(<CaptionsOffIcon />);
  expect(container.querySelector("mask")).toBeNull();
  expect(container.querySelector("svg")).toHaveAttribute("data-icon-key", "captionsOff");
});
