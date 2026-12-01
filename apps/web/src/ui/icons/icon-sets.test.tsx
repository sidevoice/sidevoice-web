import { act, cleanup, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, expect, test } from "vitest";
import * as Icons from "./index";
import { CallIcon, CaptionsOffIcon, CantReceiveIcon, MicrophoneIcon, ReadTicksIcon, RestoreIcon, StateGlyph, type StateGlyphKind } from "./Icons";
import { ICON_SETS, IconSetScope, applyIconSet, loadIconSet, type IconLine, type IconSet } from "./icon-sets";
import { CANDIDATES, ICON_KEYS } from "./sets/map";
import tabler from "./sets/tabler";

/* The icon-set switch (V2): today's set unless the page's root, or a scope, asks for a candidate; each candidate in the same
 * box as today's drawing, at its own line or the room's. */

const root = () => document.documentElement;
afterEach(() => { cleanup(); applyIconSet(root(), "current"); });

/** Asks the root for `set` and waits for its drawings (and the redraw they cause). */
async function pick(set: IconSet, line: IconLine = "set") {
  await act(async () => { applyIconSet(root(), set, line); await loadIconSet(set, line); });
}

test("with nothing asked for, every icon is today's drawing", () => {
  const { container } = render(<><RestoreIcon /><MicrophoneIcon /></>);
  for (const svg of container.querySelectorAll("svg")) expect(svg).not.toHaveAttribute("data-icon-set");
  expect(root().hasAttribute("data-sv-icons")).toBe(false);
});

test("the root's set redraws every icon on the page in the candidate's drawing, in the same box, and back", async () => {
  const { container } = render(<><RestoreIcon /><RestoreIcon size={20} className="mine" /></>);
  await pick("phosphor");
  const [small, big] = [...container.querySelectorAll("svg")];
  expect(small).toHaveAttribute("data-icon-set", "phosphor");
  expect(small).toHaveAttribute("viewBox", "0 0 256 256");
  // Today's RestoreIcon is 12 by default; a size is the caller's; the class stays.
  expect([small.getAttribute("width"), big.getAttribute("width")]).toEqual(["12", "20"]);
  expect(big).toHaveClass("mine");
  // Filled outlines: no line of their own.
  expect(small).toHaveAttribute("fill", "currentColor");
  expect(small).not.toHaveAttribute("stroke");
  expect(small).toHaveAttribute("aria-hidden", "true");
  await act(async () => { applyIconSet(root(), "current"); });
  expect(container.querySelector("svg")).not.toHaveAttribute("data-icon-set");
});

test("a line set wears its own line, or the room's; Phosphor's room line is its bold drawing", async () => {
  const { container } = render(<MicrophoneIcon />);
  await pick("tabler");
  expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "2");
  await pick("tabler", "room");
  expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "2.2");
  await pick("hugeicons");
  expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "1.5");
  await pick("phosphor");
  const regular = container.querySelector("svg")!.innerHTML;
  await pick("phosphor", "room");
  expect(container.querySelector("svg")!.innerHTML).not.toBe(regular);
});

test("a scope draws what it holds in its own set, whatever the root asks", async () => {
  await pick("phosphor");
  const { container } = render(<>
    <IconSetScope set="current"><CallIcon /></IconSetScope>
    <IconSetScope set="tabler" line="room"><CallIcon /></IconSetScope>
    <CallIcon />
  </>);
  await act(async () => { await loadIconSet("tabler", "room"); });
  const [today, tabler, page] = [...container.querySelectorAll("svg")];
  expect(today).not.toHaveAttribute("data-icon-set");
  expect(tabler).toHaveAttribute("data-icon-set", "tabler");
  expect(tabler).toHaveAttribute("stroke-width", "2.2");
  expect(page).toHaveAttribute("data-icon-set", "phosphor");
});

test("a box wider than tall keeps the candidate's square drawing at its height", async () => {
  const { container } = render(<><ReadTicksIcon /><ReadTicksIcon size={30} /></>);
  await pick("hugeicons");
  const [own, sized] = [...container.querySelectorAll("svg")];
  expect([own.getAttribute("width"), own.getAttribute("height")]).toEqual(["15", "10"]);
  expect([sized.getAttribute("width"), sized.getAttribute("height")]).toEqual(["30", "20"]);
  expect(own).toHaveAttribute("viewBox", "0 0 24 24");
});

test("where a set has no struck drawing, the room's slash is cut through its own; two never share the cut", async () => {
  const { container } = render(<><CantReceiveIcon /><CantReceiveIcon /><CaptionsOffIcon /></>);
  await pick("hugeicons");
  const svgs = [...container.querySelectorAll("svg")];
  const masks = svgs.map((svg) => svg.querySelector("mask")!.getAttribute("id"));
  expect(new Set(masks).size).toBe(3);
  for (const svg of svgs) {
    const mask = svg.querySelector("mask")!.getAttribute("id")!;
    expect(svg.querySelector("g")).toHaveAttribute("mask", `url(#${mask})`);
    // The slash at the set's line.
    expect(svg.querySelector(":scope > path")).toHaveAttribute("stroke-width", "1.5");
  }
  // Tabler has its own struck caption box: no slash added.
  await pick("tabler");
  expect(container.querySelectorAll("svg")[2].querySelector("mask")).toBeNull();
});

const KINDS: StateGlyphKind[] = ["listening", "transcribing", "speaking", "working", "muted", "holding", "offline"];

test("in every candidate, every state keeps its class (its colour) and a drawing of its own", async () => {
  for (const set of ICON_SETS.filter((s) => s !== "current")) {
    for (const line of ["set", "room"] as const) {
      const { container, unmount } = render(<>{KINDS.map((kind) => <StateGlyph key={kind} kind={kind} />)}</>);
      await pick(set, line);
      const svgs = [...container.querySelectorAll("svg")];
      svgs.forEach((svg, index) => {
        expect(svg).toHaveAttribute("data-icon-set", set);
        expect(svg).toHaveClass("state-glyph", "state-glyph-" + KINDS[index]);
        expect(svg).toHaveAttribute("width", "16");
      });
      expect(new Set(svgs.map((svg) => svg.innerHTML.replace(/id="[^"]*"|url\(#[^)]*\)/g, ""))).size).toBe(KINDS.length);
      unmount();
    }
  }
});

test("every meaning is an icon of Icons.tsx, and every icon of a set's is a meaning", async () => {
  const exported = Icons as unknown as Record<string, unknown>;
  const name = (key: string) => key[0].toUpperCase() + key.slice(1) + "Icon";
  expect(ICON_KEYS.filter((key) => typeof exported[name(key)] !== "function")).toEqual([]);
  // Each one switches: drawn once in Tabler (every meaning at once), each svg is the set's.
  const all = ICON_KEYS.map((key) => exported[name(key)] as ComponentType);
  const { container } = render(<IconSetScope set="tabler">{all.map((Icon, index) => <Icon key={index} />)}</IconSetScope>);
  await act(async () => { await loadIconSet("tabler"); });
  const svgs = [...container.querySelectorAll("svg")];
  expect(svgs).toHaveLength(ICON_KEYS.length);
  expect(svgs.filter((svg) => svg.getAttribute("data-icon-set") !== "tabler")).toEqual([]);
  // …each in the drawing its own key gives it (Tabler strikes none: every one is the drawing as written).
  const markup = (body: string) => { const box = document.createElementNS("http://www.w3.org/2000/svg", "svg"); box.innerHTML = body; return box.innerHTML; };
  expect(ICON_KEYS.filter((key, index) => svgs[index].innerHTML !== markup(tabler.icons[key]))).toEqual([]);
  // The table names a drawing for every meaning in every candidate.
  for (const candidate of Object.values(CANDIDATES)) expect(Object.keys(candidate.icons).sort()).toEqual([...ICON_KEYS].sort());
});

test("an unknown set or line on the root is today's set at the set's own line", async () => {
  const { container } = render(<MicrophoneIcon />);
  await act(async () => { root().setAttribute("data-sv-icons", "material"); });
  expect(container.querySelector("svg")).not.toHaveAttribute("data-icon-set");
  await act(async () => { root().setAttribute("data-sv-icons", "tabler"); root().setAttribute("data-sv-icon-line", "heavy"); await loadIconSet("tabler"); });
  expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "2");
});
