import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { ComponentType } from "react";
import * as Icons from "./Icons";
import { CaptionsOffIcon, ReadTicksIcon, StateGlyph, type StateGlyphKind } from "./Icons";
import DRAWINGS from "./sets/tabler";
import sidevoiceTile from "./logos/sidevoice-tile.svg?raw";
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

/** The meanings whose off face the set has no drawing for, struck through by Icons.tsx: the set's drawing under a slash. */
const STRUCK = new Set(["captionsOff"]);

test("every meaning has its component, which draws the set's drawing for it and names the meaning", () => {
  for (const key of ICON_KEYS) {
    const Icon = (Icons as unknown as Record<string, ComponentType>)[componentName(key)];
    expect(Icon, componentName(key)).toBeTypeOf("function");
    const { container, unmount } = render(<Icon />);
    const svg = container.querySelector("svg")!;
    expect(svg, key).toHaveAttribute("data-icon-key", key);
    expect(svg.getAttribute("viewBox"), key).toBe("0 0 24 24");
    // As the generator wrote it, parsed and serialised as the page has it (a struck one's, under its mask).
    const expected = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    expected.innerHTML = DRAWINGS.icons[key];
    expect((STRUCK.has(key) ? svg.querySelector(":scope > g[mask]")! : svg).innerHTML, key).toBe(expected.innerHTML);
    unmount();
  }
});

test("a box wider than tall keeps the square drawing at its height: the read ticks, 15 by 10, and at a size, its width", () => {
  const { container } = render(<><ReadTicksIcon /><ReadTicksIcon size={30} /></>);
  const [a, b] = [...container.querySelectorAll("svg")];
  expect([a.getAttribute("width"), a.getAttribute("height")]).toEqual(["15", "10"]);
  expect([b.getAttribute("width"), b.getAttribute("height")]).toEqual(["30", "20"]);
});

test("captions are the CC badge; turned off, the same badge struck through, cut back round the slash by a mask of each icon's own", () => {
  expect(DRAWINGS.icons.captionsOff).toBe(DRAWINGS.icons.captions);
  const { container } = render(<><CaptionsOffIcon /><CaptionsOffIcon size={17} /></>);
  const [a, b] = [...container.querySelectorAll("svg")];
  for (const svg of [a, b]) {
    expect(svg).toHaveAttribute("data-icon-key", "captionsOff");
    const mask = svg.querySelector(":scope > mask")!;
    // The light: the whole square white, the slash black and wider than the line, so the badge is cut back either side of it.
    expect(mask.querySelector("rect")).toHaveAttribute("fill", "#fff");
    expect(mask.querySelector("path")).toHaveAttribute("d", "M3 3l18 18");
    expect(mask.querySelector("path")).toHaveAttribute("stroke", "#000");
    expect(Number(mask.querySelector("path")!.getAttribute("stroke-width"))).toBeGreaterThan(DRAWINGS.line);
    expect(svg.querySelector(":scope > g")).toHaveAttribute("mask", `url(#${mask.id})`);
    // The slash itself, at the set's line, over the badge.
    expect(svg.lastElementChild).toHaveAttribute("d", "M3 3l18 18");
    expect(svg.lastElementChild).not.toHaveAttribute("stroke-width");
  }
  // Each its own mask: two on a page never share one.
  expect(a.querySelector("mask")!.id).not.toBe(b.querySelector("mask")!.id);
  expect(b).toHaveAttribute("width", "17");
});

test("the brand tile is the brand kit's file as it is; the catalogue's corner rounds its ground and nothing else", () => {
  const rects = (corner?: number) => {
    const { container, unmount } = render(<Icons.SidevoiceTile size={32} corner={corner} />);
    const svg = container.querySelector("svg")!;
    const drawn = [...svg.querySelectorAll("rect")].map((rect) => ["x", "y", "width", "height", "rx", "fill"].map((name) => rect.getAttribute(name)).join(" "));
    const box = [svg.getAttribute("viewBox"), svg.getAttribute("width"), svg.getAttribute("aria-hidden")];
    unmount();
    return { drawn, box };
  };
  // The file's own rectangles, in its order (logos/sidevoice-tile.svg, from brand-resources' logo/tile/sidevoice-tile.svg).
  const file = [...sidevoiceTile.matchAll(/<rect ([^>]*)\/>/g)].map(([, attributes]) => ["x", "y", "width", "height", "rx", "fill"]
    .map((name) => attributes.match(new RegExp(`(?:^| )${name}="([^"]*)"`))?.[1] ?? "").join(" "));
  const plain = rects();
  expect(plain.box).toEqual(["0 0 24 24", "32", "true"]);
  expect(plain.drawn).toEqual(file);
  expect(file[0]).toBe("  24 24 6 #4a2f6b");
  const round = rects(0.5);
  expect(round.drawn[0]).toBe("  24 24 12 #4a2f6b");
  expect(round.drawn.slice(1)).toEqual(file.slice(1));
});

test("the tile's bars, as its file draws them: five, left to right, lila but the fourth, mustard (the QR's logo pupil)", () => {
  const file = [...sidevoiceTile.matchAll(/<rect x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)" rx="([^"]*)" fill="([^"]*)"\/>/g)]
    .map(([, x, y, width, height, rx, fill]) => ({ x: Number(x), y: Number(y), width: Number(width), height: Number(height), rx: Number(rx), fill }));
  expect(Icons.SIDEVOICE_TILE_BARS).toEqual(file);
  expect(Icons.SIDEVOICE_TILE_BARS.map((bar) => bar.fill)).toEqual(["#c9b6ec", "#c9b6ec", "#c9b6ec", "#e0a82e", "#c9b6ec"]);
  expect(Icons.SIDEVOICE_TILE_BARS.map((bar) => bar.x)).toEqual([...Icons.SIDEVOICE_TILE_BARS.map((bar) => bar.x)].sort((a, b) => a - b));
});

/* An agent's logo comes from its connector: the app knows no agent, and draws a logo only as an image, never as markup. */

const GLYPH = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M0 0h24v24z"/></svg>`;
const COLOURED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#d97757"/></svg>`;
const PNG = "data:image/png;base64,iVBORw0KGgo=";

test("an agent's logo is drawn as an image, a one-colour glyph in the text's colour, and never put into the page", () => {
  const { container } = render(<><Icons.AgentLogo logo={COLOURED} size={14} /><Icons.AgentLogo logo={PNG} /><Icons.AgentLogo logo={GLYPH} /></>);
  const [coloured, png, glyph] = [...container.querySelectorAll(".ui-logo")] as HTMLElement[];
  expect(coloured.querySelector("img")!.getAttribute("src")).toBe("data:image/svg+xml;charset=utf-8," + encodeURIComponent(COLOURED));
  expect(coloured.querySelector("img")).toHaveAttribute("width", "14");
  expect(png.querySelector("img")!.getAttribute("src")).toBe(PNG);
  expect(glyph.querySelector("img")).toBeNull();
  expect(glyph.style.backgroundColor).toBe("currentcolor");
  // No logo's own markup reaches the page.
  expect(container.querySelector("circle, path")).toBeNull();
  for (const logo of [coloured, png, glyph]) expect(logo).toHaveAttribute("aria-hidden", "true");
});

test("an agent with no logo, or one that is not an SVG or PNG within the limit, wears the generic mark", () => {
  const generic = render(<Icons.McpLogo size={12} />).container.innerHTML;
  cleanup();
  const tooLarge = COLOURED.replace("</svg>", " ".repeat(Icons.AGENT_LOGO_LIMIT) + "</svg>");
  for (const logo of [undefined, null, "", "<script>alert(1)</script>", "data:text/html;base64,PHNjcmlwdD4=", "data:image/png;base64,\"><x", tooLarge]) {
    const { container, unmount } = render(<Icons.AgentLogo logo={logo} size={12} />);
    expect(container.innerHTML).toBe(generic);
    expect(container.querySelector("img")).toBeNull();
    unmount();
  }
});
