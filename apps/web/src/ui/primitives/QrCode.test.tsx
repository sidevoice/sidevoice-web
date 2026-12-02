import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { encode } from "uqr";
import { QR_ACCENT, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_LOOKS, nestedRadius, qrLayout, QR_LOOK_TUNING, QR_MARK_CORNER, QR_MARK_GAP, QR_MARK_MAX_SHARE, QR_MODULE_SHAPES,
  QR_QUIET_ZONE, QrCode, QrEyeSwatch, qrMarkBudget, type QrEcc, type QrEyeFrame, type QrEyePupil, type QrModuleShape } from "./QrCode";
import { SidevoiceTile } from "../icons/Icons";
import { flatten, inside, type Polygons } from "../../test/svg-raster";

/* The symbol is the connector's (`pair-device` draws its terminal QR with qrcodegen 1.8, `QrCode::encode_text(code,
 * QrCodeEcc::Low)`): the references below are that crate's output for these codes, each module 1 for dark, rows joined by
 * commas. A different encoder, or a different error correction by default, fails here. They were made with a few lines
 * of Rust against `qrcodegen = "=1.8.0"`: for each code, `QrCode::encode_text(code, QrCodeEcc::Low)`, then each row's
 * `get_module(x, y)` as 1 or 0. */

/** A pairing code as `npx sidevoice pair-device` prints it (some 300 characters). */
const PAIRING = "SV1.eyJ2IjoxLCJmcCI6IlEydjduVzF4WWs4cFJ6M3NUYjZ1SGMwZExmNWdKbTlhRW80aVhxMnlWd04iLCJob3N0IjoiV29ya3N0YXRpb24iLCJ1cmxzIjpbImh0dHBzOi8vMTkyLjE2OC4xLjIwOjEwODI5IiwiaHR0cHM6Ly8xMDAuNjQuMC45OjEwODI5IiwiaHR0cDovLzEyNy4wLjAuMToxMDgyOSJdLCJzZWNyZXQiOiJjMlZqY21WMExXOXVaUzEwYVcxbExYQmhhWEpwYm1jdGMyVmpjbVYwIiwiZXhwIjoxNzY0NTkwMDAwfQ";
/** qrcodegen's 65 modules for PAIRING at L, as a SHA-256 of its rows. */
const PAIRING_SYMBOL = { modules: 65, sha256: "de0a87c16884ada94ce3d33529ca29703ad35f62d74c04775530cc2ebd6b5eb1" };
/** qrcodegen's symbol for the smallest code: asked at L, it fits at M in the same 21 modules, and M is what it uses. */
const SMALL = "SV1.eyJ2IjoxfQ";
const SMALL_SYMBOL = [
  "111111100110001111111", "100000100100101000001", "101110101110001011101", "101110101101101011101", "101110101000101011101",
  "100000101110101000001", "111111101010101111111", "000000001101100000000", "101111100000101111100", "100111011111100011110",
  "101001101101101100010", "100010000110010110111", "011010111111100111000", "000000001000001100110", "111111100101110001110",
  "100000101010110000101", "101110101100001110011", "101110101011001011000", "101110101011101000000", "100000100111010001100",
  "111111101011001000010",
];

/** The tile's modules as drawn, in any shape, back to rows of 0 and 1 without the quiet zone (`zone` modules); and the
 *  viewBox's side. Square draws a rectangle per run along a row (`M x y h w v1 h-w z`); rounded, a shape per run from the
 *  middle of its left side, clockwise, its top and bottom straight across the modules inside it and each of its four corners
 *  round exactly where neither side it joins has a drawn module (the run's end, nothing above or below it there), checked
 *  against the modules drawn; dots (the editor's), a dot per module from its left, its radius 0.45. All draw the finder
 *  patterns apart, in the looks' rounded eyes: each a frame (`.ui-qr-eyes`: its ring's outside and inside) and a pupil
 *  (`.ui-qr-pupils`), rounded rectangles 7, 5 and 3 modules wide, each a module inside the last; they are put back as the
 *  pattern they stand for. What is wrong is collected and asserted once (a symbol has thousands of modules). */
function drawn(tile: Element, zone = QR_QUIET_ZONE) {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const modules = side - 2 * zone;
  const grid = Array.from({ length: modules }, () => Array<string>(modules).fill("0"));
  const look = tile.getAttribute("data-modules") as QrModuleShape;
  const d = svg.querySelector(".ui-qr-modules")!.getAttribute("d")!;
  const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  const wrong: string[] = [];
  const set = (x: number, y: number) => {
    if (!(x >= 0 && y >= 0 && x < modules && y < modules)) wrong.push(`module ${x},${y} outside the symbol`);
    else if (grid[y][x] === "1") wrong.push(`module ${x},${y} drawn twice`);
    else grid[y][x] = "1";
  };
  const Z = zone;
  if (look === "square") {
    if (runs.map(([run]) => run).join("") !== d) wrong.push("something other than runs in the path");
    for (const [, x, y, width, back] of runs) {
      if (back !== width) wrong.push(`run at ${x},${y} does not close`);
      for (let i = 0; i < Number(width); i++) set(Number(x) - Z + i, Number(y) - Z);
    }
  } else if (look === "dots") {
    for (const shape of d.split("M").slice(1)) {
      const [, x, y] = shape.match(/^(\d+)\.05 (\d+)\.5a\.45 \.45 0 1 0 \.9 0a\.45 \.45 0 1 0 -\.9 0z$/) ?? [];
      if (x === undefined) wrong.push(`not a dot: M${shape}`);
      else set(Number(x) - Z, Number(y) - Z);
    }
  } else {
    const shapes = d.split("M").slice(1).map((shape) => {
      const [, x, y, inner] = shape.match(/^(\d+) (\d+)\.5(?:a\.5 \.5 0 0 1 \.5-\.5|v-\.5h\.5)h(\d+)/) ?? [];
      if (x === undefined) wrong.push(`not a run: M${shape.slice(0, 40)}`);
      return { shape, x: Number(x) - Z, y: Number(y) - Z, width: Number(inner) + 1 };
    });
    for (const { x, y, width } of shapes) for (let i = 0; i < width; i++) set(x + i, y);
    // Every shape is the run it should be, given the modules drawn round it.
    const at = (x: number, y: number) => grid[y]?.[x] === "1";
    for (const { shape, x, y, width } of shapes) {
      const last = x + width - 1, inner = width - 1;
      const expected = `${x + Z} ${y + Z}.5`
        + (!at(x, y - 1) ? "a.5 .5 0 0 1 .5-.5" : "v-.5h.5") + `h${inner}`
        + (!at(last, y - 1) ? "a.5 .5 0 0 1 .5 .5" : "h.5v.5")
        + (!at(last, y + 1) ? "a.5 .5 0 0 1-.5 .5" : "v.5h-.5") + `h${-inner}`
        + (!at(x, y + 1) ? "a.5 .5 0 0 1-.5-.5" : "h-.5v-.5") + "z";
      if (shape !== expected) wrong.push(`run at ${x},${y}: M${shape} is not M${expected}`);
      if (at(x - 1, y) || at(last + 1, y)) wrong.push(`run at ${x},${y} stops short of a module next to it`);
    }
  }
  const corners: [number, number][] = [];
  {
    const rectsOf = (selector: string) => [...[...svg.querySelectorAll(selector)].map((path) => path.getAttribute("d")).join("").matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)a/g)].map(([, x, y, h]) => ({ x: Number(x), y: Number(y), h: Number(h) }));
    const frames = rectsOf(".ui-qr-eyes"), pupils = rectsOf(".ui-qr-pupils");
    expect(frames).toHaveLength(6);
    expect(pupils).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      // Each rectangle starts after its top-left corner's radius: its width less its straight top, halved.
      const [ring, inside, centre] = ([[7, frames[2 * k]], [5, frames[2 * k + 1]], [3, pupils[k]]] as const).map(([wide, rect]) => ({ ...rect, left: rect.x - (wide - rect.h) / 2 }));
      expect(inside.left).toBeCloseTo(ring.left + 1, 6);
      expect(inside.y).toBe(ring.y + 1);
      expect(centre.left).toBeCloseTo(ring.left + 2, 6);
      expect(centre.y).toBe(ring.y + 2);
      corners.push([Math.round(ring.left) - Z, ring.y - Z]);
    }
    expect(corners).toEqual([[0, 0], [modules - 7, 0], [0, modules - 7]]);
    for (const [cx, cy] of corners) for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const ring = x === 0 || y === 0 || x === 6 || y === 6, centre = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      if (ring || centre) set(cx + x, cy + y);
    }
  }
  expect(wrong.slice(0, 5)).toEqual([]);
  return { side, modules, rows: grid.map((row) => row.join("")), runs, look };
}
const sha256 = (rows: string[]) => createHash("sha256").update(rows.join(",")).digest("hex");
const tile = () => screen.getByRole("img");

test("a pairing code draws the symbol the connector prints for it, at L by default, in the square look", () => {
  render(<QrCode value={PAIRING} />);
  expect(tile()).toHaveAttribute("data-look", "square");
  const symbol = drawn(tile());
  expect(symbol.modules).toBe(PAIRING_SYMBOL.modules);
  expect(sha256(symbol.rows)).toBe(PAIRING_SYMBOL.sha256);
});

test.each(QR_LOOKS)("the %s look draws exactly the connector's modules: each once, none more", (look) => {
  render(<QrCode value={PAIRING} look={look} />);
  expect(tile()).toHaveAttribute("data-look", look);
  expect(tile()).toHaveAttribute("data-modules", QR_LOOK_TUNING[look].modules);
  expect(sha256(drawn(tile()).rows)).toBe(PAIRING_SYMBOL.sha256);
  // The finder patterns apart, rounded, in both looks.
  expect(tile().querySelector(".ui-qr-eyes")).not.toBeNull();
});

test("the error correction is raised where it fits in the same size, as qrcodegen's encode_text does", () => {
  render(<QrCode value={SMALL} />);
  expect(drawn(tile()).rows).toEqual(SMALL_SYMBOL);
});

test("four modules of quiet zone all round; square modules sharp, curves smooth", () => {
  const { rerender } = render(<QrCode value={PAIRING} />);
  const { side, modules, runs } = drawn(tile());
  expect(side).toBe(modules + 8);
  for (const [, x, y, width] of runs) {
    expect(Number(x)).toBeGreaterThanOrEqual(4);
    expect(Number(y)).toBeGreaterThanOrEqual(4);
    expect(Number(x) + Number(width)).toBeLessThanOrEqual(side - 4);
    expect(Number(y) + 1).toBeLessThanOrEqual(side - 4);
  }
  // The tile's radius stops at the quiet zone (styles/components.css): its width, as a share of the side.
  expect(tile().style.getPropertyValue("--ui-qr-zone")).toBe(`${(4 / side) * 100}%`);
  for (const look of QR_LOOKS) {
    rerender(<QrCode value={PAIRING} look={look} ecc="Q" mark={<svg />} />);
    const svg = tile().querySelector("svg")!;
    // Square modules land on whole pixels (a whole number per module) and stay sharp; rounded ones and the eyes are
    // curves, antialiased.
    expect(svg.querySelector(".ui-qr-modules")!.getAttribute("shape-rendering")).toBe(look === "square" ? "crispEdges" : null);
    expect(svg.getAttribute("shape-rendering")).toBeNull();
    expect(svg.querySelector(".ui-qr-eyes")).not.toHaveAttribute("shape-rendering");
  }
});

test("the modules are filled by the tile's own gradient, its id this tile's alone; nothing is drawn behind the mark", () => {
  render(<><QrCode value={PAIRING} ecc="Q" mark={<svg />} /><QrCode value={PAIRING} ecc="Q" mark={<svg />} /></>);
  const [one, two] = screen.getAllByRole("img").map((tile) => tile.querySelector("svg")!);
  for (const svg of [one, two]) {
    const fill = svg.querySelector(".ui-qr-modules")!.getAttribute("fill")!;
    const id = fill.match(/^url\(#([\w-]+)\)$/)![1];
    expect(svg.querySelector(`radialGradient#${id}`)).not.toBeNull();
    // The modules and the eyes, and nothing else: the mark brings its own ground.
    expect([...svg.children].filter((child) => child.tagName !== "defs").map((child) => child.getAttribute("class"))).toEqual(["ui-qr-modules", "ui-qr-eyes", "ui-qr-pupils", "ui-qr-eyes", "ui-qr-pupils", "ui-qr-eyes", "ui-qr-pupils"]);
    expect(svg.querySelectorAll("linearGradient, circle")).toHaveLength(0);
  }
  expect(one.querySelector("radialGradient")!.id).not.toBe(two.querySelector("radialGradient")!.id);
  // Its colours are the tile's (styles/components.css): noche to berenjena.
  expect([...one.querySelectorAll("radialGradient stop")].map((stop) => (stop as HTMLElement).style.stopColor)).toEqual(["var(--ui-qr-deep)", "var(--ui-qr-edge)"]);
});

/* The catalogue's QR editor sets each part through `tuning` (Primitives/QrCode › Editor); the app never does. */

test.each(QR_MODULE_SHAPES)("tuned to %s modules, it still draws exactly the connector's modules", (modules) => {
  render(<QrCode value={PAIRING} tuning={{ modules }} />);
  expect(tile()).toHaveAttribute("data-modules", modules);
  expect(sha256(drawn(tile()).rows)).toBe(PAIRING_SYMBOL.sha256);
});

test("tuned: the quiet zone, the eyes' radii, and the colours over the tile's own", () => {
  const { rerender } = render(<QrCode value={PAIRING} tuning={{ quietZone: 1, eyeRing: 3.5, eyeCentre: 1.5 }} />);
  const symbol = drawn(tile(), 1);
  expect(symbol.side).toBe(PAIRING_SYMBOL.modules + 2);
  expect(sha256(symbol.rows)).toBe(PAIRING_SYMBOL.sha256);
  expect(tile().style.getPropertyValue("--ui-qr-zone")).toBe(`${(1 / symbol.side) * 100}%`);
  // The eyes' ring round (3.5, its inside 2.5) and their centre a dot (1.5): the first eye's three radii.
  const radii = (selector: string) => [...tile().querySelector(selector)!.getAttribute("d")!.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r));
  expect([radii(".ui-qr-eyes")[0], radii(".ui-qr-eyes")[4], radii(".ui-qr-pupils")[0]]).toEqual([3.5, 2.5, 1.5]);
  // No colours of its own by default: the stylesheet's.
  rerender(<QrCode value={PAIRING} />);
  for (const name of ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye", "--ui-qr-pupil"]) expect(tile().style.getPropertyValue(name)).toBe("");
  rerender(<QrCode value={PAIRING} tuning={{ centre: "#1b1d24", edge: "#4a2f6b", eye: "#2a1a40", pupil: "#e0a82e" }} />);
  expect(["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye", "--ui-qr-pupil"].map((name) => tile().style.getPropertyValue(name))).toEqual(["#1b1d24", "#4a2f6b", "#2a1a40", "#e0a82e"]);
  // No gradient: the centre's colour at the edge too.
  rerender(<QrCode value={PAIRING} tuning={{ gradient: false, edge: "#4a2f6b" }} />);
  expect(tile().style.getPropertyValue("--ui-qr-edge")).toBe("var(--ui-qr-deep)");
});

/* The finder patterns' shapes (T49): the looks' as they were, every other shape within the finder's modules. */

test.each(QR_LOOKS)("the %s look's eyes are as they were before eye shapes: the same rings and centres, in one colour", (look) => {
  // How every eye was drawn until T49: three rounded rectangles each, the ring's radius r (its inside r - 1) and the centre's.
  const n = (v: number) => String(Math.round(v * 1000) / 1000).replace(/^(-?)0\./, "$1.");
  const before = (x: number, y: number, w: number, r: number) => {
    const a = (dx: number, dy: number) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
    return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${a(r, r)}v${n(w - 2 * r)}${a(-r, r)}h${n(2 * r - w)}${a(-r, -r)}v${n(2 * r - w)}${a(r, -r)}z`;
  };
  render(<QrCode value={PAIRING} look={look} />);
  const { eyeRing: ring, eyeCentre: centre } = QR_LOOK_TUNING[look];
  const corners = [[4, 4], [4 + 65 - 7, 4], [4, 4 + 65 - 7]];
  const svg = tile().querySelector("svg")!;
  const all = (selector: string) => [...svg.querySelectorAll(selector)].map((path) => path.getAttribute("d")).join("");
  expect(all(".ui-qr-eyes")).toBe(corners.map(([x, y]) => before(x, y, 7, ring) + before(x + 1, y + 1, 5, ring - 1)).join(""));
  expect(all(".ui-qr-pupils")).toBe(corners.map(([x, y]) => before(x + 2, y + 2, 3, centre)).join(""));
  expect(svg.querySelector(".ui-qr-accent")).toBeNull();
  expect(tile()).toHaveAttribute("data-eye-frame", "rounded");
  expect(tile()).toHaveAttribute("data-eye-pupil", "rounded");
  // The pupils in the frames' colour unless set (styles/components.css: --ui-qr-pupil is --ui-qr-eye).
  expect(tile().style.getPropertyValue("--ui-qr-pupil")).toBe("");
});

/** An eye's paths, split by eye: the polygons whose first point lies in each eye's 7 modules. */
function eyesOf(svg: Element, zone: number, modules: number) {
  const corners = [[0, 0], [modules - 7, 0], [0, modules - 7]].map(([x, y]) => [x + zone, y + zone] as const);
  const of = (selector: string) => flatten([...svg.querySelectorAll(selector)].map((path) => path.getAttribute("d")).join(""));
  const frames = of(".ui-qr-eyes"), pupils = of(".ui-qr-pupils"), accent = of(".ui-qr-accent");
  const mine = (polygons: Polygons, [x, y]: readonly [number, number]) => polygons.filter(([[px, py]]) => px >= x - 1e-9 && px <= x + 7 + 1e-9 && py >= y - 1e-9 && py <= y + 7 + 1e-9);
  // Each eye's frame is a path of its own, filled by its own rule (even-odd but the dotted ring's dots).
  const rules = [...svg.querySelectorAll(".ui-qr-eyes")].map((path) => (path.getAttribute("fill-rule") === "nonzero" ? "nonzero" : "evenodd") as "nonzero" | "evenodd");
  return corners.map((corner, k) => ({ corner, rule: rules[k] ?? "evenodd", frames: mine(frames, corner), pupils: mine(pupils, corner), accent: mine(accent, corner) }));
}

/** Whether a point of an eye is dark: in its frame (even-odd), its pupil, or what of it is in the accent. */
const darkAt = (eye: ReturnType<typeof eyesOf>[number], x: number, y: number) =>
  inside(eye.frames, x, y, eye.rule) || inside(eye.pupils, x, y) || inside(eye.accent, x, y, "evenodd");

/** What is wrong with an eye drawn with these: anything of it outside the finder's 7 modules or its pupil outside the 3×3,
 *  and, across the middle row and down the middle column (every fiftieth of a module), anything but dark for the ring's
 *  width, light to the pupil, dark for three, light, dark — light no wider than the double ring's (a fifth of the ring)
 *  taken as the ring's, and none wider than the bars' (0.15) as the pupil's: a reader's pixels close them. The logo
 *  pupil's row is the one exception (its own test below). */
function footprint(eyeFrame: QrEyeFrame, eyePupil: QrEyePupil, eyeStroke = 1) {
  const { unmount } = render(<QrCode value={PAIRING} tuning={{ eyeFrame, eyePupil, eyeStroke }} />);
  const eyes = eyesOf(tile().querySelector("svg")!, QR_QUIET_ZONE, PAIRING_SYMBOL.modules);
  const wrong: string[] = [];
  const w = eyeStroke;
  // Within a thousandth of a module: the path's own precision (an arc's ends are rounded to it, and so is its centre).
  const out = (v: number, low: number, high: number) => v < low - 1e-3 || v > high + 1e-3;
  for (const [k, eye] of eyes.entries()) {
    const [x0, y0] = eye.corner;
    if (!eye.frames.length || !(eye.pupils.length || eye.accent.length)) wrong.push(`eye ${k}: nothing drawn`);
    for (const [x, y] of eye.frames.flat()) if (out(x, x0, x0 + 7) || out(y, y0, y0 + 7)) wrong.push(`eye ${k}: frame at ${x},${y}`);
    for (const [x, y] of [...eye.pupils, ...eye.accent].flat()) if (out(x, x0 + 2, x0 + 5) || out(y, y0 + 2, y0 + 5)) wrong.push(`eye ${k}: pupil at ${x},${y}`);
    for (const across of [true, false]) {
      const runs: { dark: boolean; from: number; to: number }[] = [];
      for (let i = 0; i < 350; i++) {
        const t = (i + 0.5) / 50, sample = across ? darkAt(eye, x0 + t, y0 + 3.5) : darkAt(eye, x0 + 3.5, y0 + t);
        const last = runs.at(-1);
        if (last?.dark === sample) last.to = t; else runs.push({ dark: sample, from: t, to: t });
      }
      const merged: typeof runs = [];
      for (const run of runs) {
        const inRing = (run.from > 0 && run.to < w) || (run.from > 7 - w && run.to < 7), inPupil = run.from > 2 && run.to < 5;
        const dark = run.dark || (inRing && run.to - run.from <= 0.2 * w) || (inPupil && run.to - run.from <= 0.15);
        const last = merged.at(-1);
        if (last?.dark === dark) last.to = run.to; else merged.push({ ...run, dark });
      }
      const said = merged.map((run) => `${run.dark ? "dark" : "light"} ${run.from.toFixed(2)}–${run.to.toFixed(2)}`).join(", ");
      const near = (a: number, b: number) => Math.abs(a - b) < 0.03;
      const frameAndRing = merged.length >= 5 && merged[0].dark && near(merged[0].from, 0.01) && near(merged[0].to, w - 0.01) && !merged[1].dark && near(merged[1].to, 1.99)
        && merged.at(-1)!.dark && near(merged.at(-1)!.from, 7 - w + 0.01) && near(merged.at(-1)!.to, 6.99) && !merged.at(-2)!.dark && near(merged.at(-2)!.from, 5.01);
      const pupilWhole = merged.length === 5 && merged[2].dark && near(merged[2].from, 2.01) && near(merged[2].to, 4.99);
      if (!frameAndRing) wrong.push(`eye ${k} ${across ? "row" : "column"}: frame and light ring: ${said}`);
      if (!pupilWhole && !(eyePupil === "logo" && across)) wrong.push(`eye ${k} ${across ? "row" : "column"}: pupil: ${said}`);
    }
  }
  unmount();
  return wrong;
}

test.each(QR_EYE_FRAMES.flatMap((frame) => QR_EYE_PUPILS.map((pupil) => [frame, pupil] as const)))("a %s frame round a %s pupil stays within the finder's modules, and its middle row and column read 1:1:3:1:1 (the logo pupil's row apart)", (eyeFrame, eyePupil) => {
  expect(footprint(eyeFrame, eyePupil)).toEqual([]);
});

test.each(QR_EYE_FRAMES.flatMap((frame) => [0.6, 1.4].map((stroke) => [frame, stroke] as const)))("a %s frame with a ring %s modules wide keeps its 7 modules and its pupil, the ring that wide and the light the rest", (eyeFrame, eyeStroke) => {
  expect(footprint(eyeFrame, "rounded", eyeStroke)).toEqual([]);
});

test("the logo pupil's row is broken by light wider than a reader closes: why no decoder finds it (Eye shapes)", () => {
  render(<QrCode value={PAIRING} tuning={{ eyePupil: "logo" }} />);
  const [eye] = eyesOf(tile().querySelector("svg")!, QR_QUIET_ZONE, PAIRING_SYMBOL.modules);
  const [x0, y0] = eye.corner;
  // Across the pupil's middle row, every hundredth of a module: the widest stretch of light between its bars.
  let widest = 0, light = 0;
  for (let i = 0; i < 300; i++) {
    light = darkAt(eye, x0 + 2 + (i + 0.5) / 100, y0 + 3.5) ? 0 : light + 0.01;
    widest = Math.max(widest, light);
  }
  // The tile's bars are 2.16 wide on a pitch of 3.24 in 24: scaled into the 3×3, about 0.21 of a module apart.
  expect(widest).toBeGreaterThan(0.18);
  expect(widest).toBeLessThan(0.24);
});

test("square frames and pupils are sharp, as square modules are; every other shape a curve, antialiased", () => {
  const { rerender } = render(<QrCode value={PAIRING} tuning={{ eyeFrame: "square", eyePupil: "square" }} />);
  const rendering = () => [".ui-qr-eyes", ".ui-qr-pupils"].map((selector) => tile().querySelector(selector)!.getAttribute("shape-rendering"));
  expect(rendering()).toEqual(["crispEdges", "crispEdges"]);
  rerender(<QrCode value={PAIRING} tuning={{ eyeFrame: "circle", eyePupil: "square" }} />);
  expect(rendering()).toEqual([null, "crispEdges"]);
  rerender(<QrCode value={PAIRING} tuning={{ eyeFrame: "square", eyePupil: "logo" }} />);
  expect(rendering()).toEqual(["crispEdges", null]);
});

test.each([1.2, 1.4])("a dotted ring %s modules wide: its dots overlap and stay dark where they do (filled nonzero, every other frame even-odd)", (eyeStroke) => {
  const { rerender } = render(<QrCode value={PAIRING} tuning={{ eyeFrame: "dotted", eyeStroke }} />);
  const [eye] = eyesOf(tile().querySelector("svg")!, QR_QUIET_ZONE, PAIRING_SYMBOL.modules);
  expect(eye.rule).toBe("nonzero");
  // Midway between the first two dots of the top side, on the ring's middle line: where they overlap.
  const step = (7 - eyeStroke) / 6, [x0, y0] = eye.corner;
  expect(darkAt(eye, x0 + eyeStroke / 2 + step / 2, y0 + eyeStroke / 2)).toBe(true);
  rerender(<QrCode value={PAIRING} tuning={{ eyeFrame: "double" }} />);
  expect([...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("fill-rule"))).toEqual(["evenodd", "evenodd", "evenodd"]);
});

test("a drop's sharp corner faces the symbol's centre, per eye; a shield's point too (down for the top eyes, up for the bottom one)", () => {
  const { rerender } = render(<QrCode value={PAIRING} tuning={{ eyeFrame: "drop" }} />);
  const outsides = () => [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => [...path.getAttribute("d")!.split("M")[1].matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  // Each outside's corners as a path goes round: top-right, bottom-right, bottom-left, top-left.
  expect(outsides()).toEqual([[3.5, 0, 3.5, 3.5], [3.5, 3.5, 0, 3.5], [0, 3.5, 3.5, 3.5]]);
  rerender(<QrCode value={PAIRING} tuning={{ eyeFrame: "shield" }} />);
  const starts = [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("d")!.match(/^M([\d.]+) ([\d.]+)/)!.slice(1).map(Number));
  // Each starts on its flat side, a module in from its outer edge: the top for the top eyes, the bottom for the bottom one.
  const far = 4 + PAIRING_SYMBOL.modules - 7;
  expect(starts).toEqual([[5, 4], [far + 1, 4], [5, far + 7]]);
  for (const eye of [0, 1, 2] as const) expect(qrLayout(PAIRING, "L", { eyeFrame: "shield" })!.eyes[eye]).toBe(1);
});

test("a mark with no corner and no white ring still loses what is under it: the budget no wider than with a hair of either", () => {
  const none = qrMarkBudget(PAIRING, "Q", { markCorner: 0, markGap: 0 })!, hair = qrMarkBudget(PAIRING, "Q", { markCorner: 0.01, markGap: 0 })!;
  expect(none.largest).toBeLessThanOrEqual(hair.largest + 2);
  expect(none.largest).toBeLessThan(PAIRING_SYMBOL.modules / 2);
});

test("a leaf points at the symbol's centre and away from it: sharp at the eye's outer corner and the one facing the centre", () => {
  render(<QrCode value={PAIRING} tuning={{ eyeFrame: "leaf", eyePupil: "leaf" }} />);
  const d = [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("d")).join("");
  // Each rectangle's four corners' radii, top-right, bottom-right, bottom-left, top-left (the order a path goes round).
  const radii = d.split("M").slice(1).map((shape) => [...shape.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  expect(radii).toEqual([[3.5, 0, 3.5, 0], [2.5, 0, 2.5, 0], [0, 3.5, 0, 3.5], [0, 2.5, 0, 2.5], [0, 3.5, 0, 3.5], [0, 2.5, 0, 2.5]]);
  const pupils = [...tile().querySelectorAll(".ui-qr-pupils")].map((path) => path.getAttribute("d")).join("").split("M").slice(1).map((shape) => [...shape.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  expect(pupils).toEqual([[1.5, 0, 1.5, 0], [0, 1.5, 0, 1.5], [0, 1.5, 0, 1.5]]);
});

test("one eye's frame or pupil in a colour of its own; the logo pupil's fourth bar in the accent, the tile's own mustard; neither in the looks", () => {
  expect(QR_ACCENT).toBe("#e0a82e");
  const { rerender } = render(<QrCode value={PAIRING} tuning={{ eyePupil: "logo" }} />);
  const svg = () => tile().querySelector("svg")!;
  const shapes = (selector: string) => [...svg().querySelectorAll(selector)].map((path) => path.getAttribute("d")).join("").split("M").length - 1;
  // Five bars an eye: four in the pupils' colour, the fourth in the accent.
  expect([shapes(".ui-qr-pupils"), shapes(".ui-qr-accent")]).toEqual([12, 3]);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
  rerender(<QrCode value={PAIRING} tuning={{ eyePupil: "logo", accent: "" }} />);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
  rerender(<QrCode value={PAIRING} tuning={{ eyePupil: "logo", accent: "#123456" }} />);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", "#123456");
  // One pupil mustard, one eye's frame and pupil their own: a style over the stylesheet's colours, on those paths alone.
  rerender(<QrCode value={PAIRING} tuning={{ eyeColours: { "top-right": { pupil: "#e0a82e" }, "bottom-left": { frame: "#1b1d24", pupil: "#2a1a40" } } }} />);
  const fills = (selector: string) => [...svg().querySelectorAll<SVGElement>(selector)].map((path) => path.style.fill);
  const rgb = (hex: string) => { const v = parseInt(hex.slice(1), 16); return [`rgb(${v >> 16}, ${(v >> 8) & 255}, ${v & 255})`, hex]; };
  expect(fills(".ui-qr-eyes").map((fill, i) => fill === "" || rgb(["", "", "#1b1d24"][i]).includes(fill))).toEqual([true, true, true]);
  expect(fills(".ui-qr-eyes")[2]).not.toBe("");
  expect(fills(".ui-qr-pupils").map((fill, i) => (i === 0 ? fill === "" : rgb(["", "#e0a82e", "#2a1a40"][i]).includes(fill)))).toEqual([true, true, true]);
  expect(svg().querySelector(".ui-qr-accent")).toBeNull();
  for (const look of QR_LOOKS) {
    rerender(<QrCode value={PAIRING} look={look} ecc="Q" mark={<SidevoiceTile />} />);
    expect(svg().querySelector(".ui-qr-accent")).toBeNull();
    expect(fills(".ui-qr-eyes").concat(fills(".ui-qr-pupils"))).toEqual(["", "", "", "", "", ""]);
  }
});

test("the nested card: each corner concentric with what sits in it, the quiet zone away; the looks keep theirs", () => {
  expect(nestedRadius(2, 4)).toBe(6);
  expect(nestedRadius(2, 4, 0.5)).toBe(6.5);
  const { rerender } = render(<QrCode value={PAIRING} />);
  expect(tile().style.getPropertyValue("--ui-qr-radius")).toBe("");
  const radii = (zone: number) => tile().style.getPropertyValue("--ui-qr-radius").split(" ").map((share) => Math.round(parseFloat(share) / 100 * (PAIRING_SYMBOL.modules + 2 * zone) * 1000) / 1000);
  // A circle's corner (3.5) at the eyes' three, the data's square one at the bottom right: each + the quiet zone.
  rerender(<QrCode value={PAIRING} tuning={{ card: "nested", eyeFrame: "circle", quietZone: 6 }} />);
  expect(radii(6)).toEqual([9.5, 9.5, 6, 9.5]);
  // The looks' rounded eyes (eyeRing), and a leaf's sharp outer corner: the quiet zone alone.
  rerender(<QrCode value={PAIRING} tuning={{ card: "nested", eyeRing: 2.5, quietZone: 8 }} />);
  expect(radii(8)).toEqual([10.5, 10.5, 8, 10.5]);
  rerender(<QrCode value={PAIRING} tuning={{ card: "nested", eyeFrame: "leaf" }} />);
  expect(radii(4)).toEqual([4, 4, 4, 4]);
  // Where a frame has no circle's quarter at its corner, the largest that still holds its outline (the next test measures it).
  expect(qrLayout(PAIRING, "L", { eyeFrame: "squircle" })!.eyes[0]).toBeGreaterThan(1.8);
  expect(qrLayout(PAIRING, "L", { eyeFrame: "pill" })!.eyes[0]).toBeCloseTo(2.25, 3);
  expect([qrLayout(PAIRING, "L", { eyeFrame: "cut" })!.eyes[0], qrLayout(PAIRING, "L", { eyeFrame: "notched" })!.eyes[0]].map((r) => Math.round(r * 1000) / 1000)).toEqual([1.6, 1.4]);
  expect(qrLayout(PAIRING, "L", { eyeFrame: "circle", quietZone: 6 })!.tile).toEqual([9.5, 9.5, 6, 9.5]);
});

test.each(QR_EYE_FRAMES.flatMap((frame) => [[frame, 1, 8], [frame, 0.6, 4], [frame, 1.4, 1]] as const))("the nested card round a %s frame (ring %s, quiet zone %s) is never nearer it than the quiet zone, and touches it", (eyeFrame, eyeStroke, quietZone) => {
  render(<QrCode value={PAIRING} tuning={{ eyeFrame, eyeStroke, quietZone, card: "nested" }} />);
  const side = PAIRING_SYMBOL.modules + 2 * quietZone;
  const tileRadii = tile().style.getPropertyValue("--ui-qr-radius").split(" ").map((share) => (parseFloat(share) / 100) * side);
  const paths = [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => flatten(path.getAttribute("d")!));
  const wrong: string[] = [];
  // Each eye in its own corner's terms (mirrored so its outer corner is the top-left), its tile corner's radius round it.
  for (const [eye, corner] of [[0, 0], [1, 1], [2, 3]] as const) {
    const R = tileRadii[corner], c = R;
    let nearest = Infinity;
    for (const [x0, y0] of paths[eye].flat()) {
      const x = eye === 1 ? side - x0 : x0, y = eye === 2 ? side - y0 : y0;
      nearest = Math.min(nearest, x < c && y < c ? R - Math.hypot(x - c, y - c) : Math.min(x, y));
    }
    if (Math.abs(nearest - quietZone) > 1e-3) wrong.push(`eye ${eye}: nearest ${nearest} to the tile's edge, not the quiet zone`);
  }
  // The bottom-right corner, round the data's square corner: the quiet zone itself.
  if (Math.abs(tileRadii[2] - quietZone) > 1e-9) wrong.push(`bottom-right ${tileRadii[2]}`);
  expect(wrong).toEqual([]);
});

test("the smooth badge: a white rounded square nested round the mark (its corner + markGap) over the modules it cuts, only those wholly under it left out", () => {
  const gap = 2;
  render(<QrCode value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markEdge: "smooth", markGap: gap }} />);
  const layout = qrLayout(PAIRING, "Q", { markEdge: "smooth", markGap: gap })!;
  const { side: mark, corner } = layout.mark!;
  const svg = tile().querySelector("svg")!;
  const d = svg.querySelector(".ui-qr-badge")!.getAttribute("d")!;
  expect(svg.querySelector(".ui-qr-badge")).toHaveAttribute("fill", "#ffffff");
  // Its corners' radius: the mark's corner + the gap; its side: the mark's + the gap each side.
  expect(Number(d.match(/a([\d.]+) /)![1])).toBeCloseTo(nestedRadius(corner, gap), 3);
  expect(layout.mark!.ring).toBeCloseTo(nestedRadius(mark * QR_MARK_CORNER, gap), 6);
  const modules = layout.modules, c = modules / 2, half = mark / 2 + gap, straight = mark / 2 - corner, r = nestedRadius(corner, gap);
  const under = (px: number, py: number) => Math.abs(px - c) <= half && Math.abs(py - c) <= half && Math.max(Math.abs(px - c) - straight, 0) ** 2 + Math.max(Math.abs(py - c) - straight, 0) ** 2 <= r * r;
  const { data } = encode(PAIRING, { ecc: "Q", boostEcc: true, border: 0 });
  // The modules drawn: every dark one outside the eyes but those wholly under the ring; some drawn only partly out of it.
  const rows = drawn(tile()).rows;
  const inEye = (x: number, y: number) => (x < 7 || x >= modules - 7) && (y < 7 || y >= modules - 7) && !(x >= modules - 7 && y >= modules - 7);
  let cut = 0;
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) {
    if (inEye(x, y)) continue;
    const wholly = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].every(([px, py]) => under(px, py));
    const partly = !wholly && [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].some(([px, py]) => under(px, py));
    expect([x, y, rows[y][x]]).toEqual([x, y, data[y][x] && !wholly ? "1" : "0"]);
    if (partly && data[y][x]) cut++;
  }
  expect(cut).toBeGreaterThan(0);
});

test("the editor's guides: none unless asked; asked, over the tile in its units, each corner's own quarter and the tile's nested round it, and the mark's", () => {
  const { rerender } = render(<QrCode value={PAIRING} ecc="Q" mark={<svg />} tuning={{ card: "nested", eyeFrame: "circle" }} />);
  const guides = () => [...tile().children].filter((child) => child.tagName.toLowerCase() === "svg").slice(1);
  expect(guides()).toEqual([]);
  rerender(<QrCode value={PAIRING} ecc="Q" mark={<svg />} tuning={{ card: "nested", eyeFrame: "circle" }} guides />);
  const [overlay] = guides();
  const layout = qrLayout(PAIRING, "Q", { card: "nested", eyeFrame: "circle" })!;
  expect(overlay.getAttribute("viewBox")).toBe(`0 0 ${layout.side} ${layout.side}`);
  const [inner, outer] = [...overlay.querySelectorAll("path")].map((path) => [...path.getAttribute("d")!.matchAll(/A([\d.]+) /g)].map(([, r]) => Number(r)));
  // The eyes' three quarters (3.5), the data corner's dot (no arc), the mark's four; round them the tile's and the ring's.
  expect(inner).toEqual([3.5, 3.5, 3.5, ...Array(4).fill(Math.round(layout.mark!.corner * 1000) / 1000)]);
  expect(outer).toEqual([...layout.tile.map((r) => Math.round(r * 1000) / 1000), ...Array(4).fill(Math.round(layout.mark!.ring * 1000) / 1000)]);
});

test("an eye alone (the editor's swatch): the frame and pupil QrCode draws for it, in the tile's colours and the eye's own", () => {
  const { container } = render(<QrEyeSwatch tuning={{ eyeFrame: "leaf", eyePupil: "logo", eye: "#2a1a40", eyeColours: { "top-right": { pupil: "#e0a82e" } } }} eye="top-right" size={40} />);
  const swatch = container.querySelector(".ui-qr-tile") as HTMLElement;
  expect(swatch.style.getPropertyValue("--ui-qr-size")).toBe("40px");
  expect(swatch.style.getPropertyValue("--ui-qr-eye")).toBe("#2a1a40");
  // The top-right leaf: sharp at its top-right and bottom-left.
  expect([...swatch.querySelector(".ui-qr-eyes")!.getAttribute("d")!.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)).slice(0, 4)).toEqual([0, 3.5, 0, 3.5]);
  expect((swatch.querySelector(".ui-qr-pupils") as SVGElement).style.fill).not.toBe("");
  expect(swatch.querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
});

test("tuned: a mark of the share asked, odd and centred, even past the budget, which says so", () => {
  for (const [share, within] of [[0.2, true], [0.45, false]] as const) {
    const { unmount } = render(<QrCode value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markShare: share }} />);
    const symbol = drawn(tile());
    const { side, left } = markOf(tile(), symbol.side);
    unmount();
    expect(side % 2).toBe(1);
    expect(Math.abs(side - share * symbol.modules)).toBeLessThanOrEqual(1);
    expect(left).toBe((symbol.modules - side) / 2);
    const budget = qrMarkBudget(PAIRING, "Q", { markShare: share })!;
    expect([budget.side, budget.fits, budget.modules]).toEqual([side, within, symbol.modules]);
    // The widest the error correction affords: the app's mark, here within its share of the side.
    expect(budget.largest).toBe(qrMarkBudget(PAIRING, "Q")!.side);
  }
  // A corner and a ring of its own: the modules left out follow them (a round mark, two modules of white round it).
  const { unmount } = render(<QrCode value={PAIRING} ecc="Q" />);
  const plain = drawn(tile());
  unmount();
  render(<QrCode value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markShare: 0.2, markCorner: 0.5, markGap: 2 }} />);
  const symbol = drawn(tile());
  const { side } = markOf(tile(), symbol.side);
  const under = ringed(symbol.modules, side, 0.5, 2);
  symbol.rows.forEach((row, y) => [...row].forEach((module, x) => expect(module).toBe(under(x, y) ? "0" : plain.rows[y][x])));
  // Round: a module the square mark's ring would take, at its corner, kept.
  const corner = (symbol.modules - side) / 2 - 1;
  expect(ringed(symbol.modules, side, QR_MARK_CORNER, 2)(corner, corner) && !under(corner, corner)).toBe(true);
  expect(qrMarkBudget(PAIRING, "L")).toMatchObject({ side: 0, largest: 0 });
});

test("a higher error correction takes more modules for the same text", () => {
  const { unmount } = render(<QrCode value={PAIRING} ecc="L" />);
  const low = drawn(tile()).modules;
  unmount();
  render(<QrCode value={PAIRING} ecc="H" />);
  expect(drawn(tile()).modules).toBeGreaterThan(low);
});

test("it is an image named QR code, or by its label, and the code is there as text with its copy button", () => {
  const { rerender } = render(<QrCode value={PAIRING} copyLabel="Copy code" />);
  expect(screen.getByRole("img", { name: "QR code" })).toBeInTheDocument();
  expect(document.querySelector(".ui-qr .ui-snippet code")?.textContent).toBe(PAIRING);
  expect(screen.getByRole("button", { name: "Copy code" })).toBeInTheDocument();
  // The drawing itself says nothing more to a screen reader.
  expect(tile().querySelector("svg")).toHaveAttribute("aria-hidden", "true");

  rerender(<QrCode value={PAIRING} label="Pairing code for Workstation" showValue={false} />);
  expect(screen.getByRole("img", { name: "Pairing code for Workstation" })).toBeInTheDocument();
  expect(document.querySelector(".ui-snippet")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

test("the size is about the tile's side in pixels, a whole number of them per module and never fewer than three", () => {
  const sizeOf = () => tile().style.getPropertyValue("--ui-qr-size");
  // The smallest code: 29 modules with the quiet zone. 192 by default, 7 pixels a module; 128, 4.
  const { rerender } = render(<QrCode value={SMALL} />);
  expect(sizeOf()).toBe(`${29 * 7}px`);
  rerender(<QrCode value={SMALL} size={128} />);
  expect(sizeOf()).toBe(`${29 * 4}px`);
  // A pairing code: 73 modules. 192 is 3 a module; asked smaller, it stays at 3; larger, it rounds.
  rerender(<QrCode value={PAIRING} />);
  expect(sizeOf()).toBe(`${73 * 3}px`);
  rerender(<QrCode value={PAIRING} size={96} />);
  expect(sizeOf()).toBe(`${73 * 3}px`);
  rerender(<QrCode value={PAIRING} size={300} />);
  expect(sizeOf()).toBe(`${73 * 4}px`);
});

/** The modules a mark `side` modules wide in the centre takes, its ring included: every one whose square comes nearer than
 *  QR_MARK_GAP to the mark, a square with round corners (QR_MARK_CORNER of its side). Measured here on the module's four
 *  corners and its sides, independently of QrCode's own: the shortest distance from the module's square to the mark's. */
const ringed = (modules: number, side: number, corner = QR_MARK_CORNER, gap = QR_MARK_GAP) => (x: number, y: number) => {
  const c = modules / 2, r = side * corner, straight = side / 2 - r;
  // The module's square, relative to the centre, against the mark's rounded square grown by the gap.
  const near = (low: number, high: number) => (low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high)));
  const dx = Math.max(near(x - c, x + 1 - c) - straight, 0), dy = Math.max(near(y - c, y + 1 - c) - straight, 0);
  return Math.hypot(dx, dy) - r < gap;
};

/** The mark as placed, in modules of the symbol (no quiet zone): the HTML box that holds it, as a share of the tile, back
 *  to its left, top and side. */
function markOf(tile: Element, side: number) {
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  const inModules = (percent: string) => Math.round((parseFloat(percent) / 100) * side * 1000) / 1000;
  return { box, left: inModules(box.style.left) - QR_QUIET_ZONE, top: inModules(box.style.top) - QR_QUIET_ZONE, side: inModules(box.style.width) };
}

test.each(QR_LOOKS.flatMap((look) => (["Q", "H"] as const).map((ecc) => [look, ecc] as const)))("a centre mark, %s at %s: its square centred, an odd number of modules wide, a module of white all round it", (look, ecc) => {
  const { unmount } = render(<QrCode value={PAIRING} ecc={ecc} look={look} />);
  const plain = drawn(tile());
  unmount();
  render(<QrCode value={PAIRING} ecc={ecc} look={look} mark={<svg data-testid="logo" />} />);
  const marked = drawn(tile());
  const { box, left, top, side } = markOf(tile(), marked.side);
  expect(box).toContainElement(screen.getByTestId("logo"));
  expect(box).toHaveAttribute("aria-hidden", "true");
  expect(marked.modules).toBe(plain.modules);
  // Centred on the middle module, a whole odd number of modules wide: its edges between modules.
  expect(Number.isInteger(side) && side % 2 === 1).toBe(true);
  expect(left).toBe((marked.modules - side) / 2);
  expect(top).toBe(left);
  // Ring included, no wider than its share of the side.
  expect(side + 2 * QR_MARK_GAP).toBeLessThanOrEqual(QR_MARK_MAX_SHARE * marked.modules);
  // Every module the mark or its ring touches is white; outside them, the symbol is untouched; and it did leave out dark
  // modules. The ring is exactly a module on the straight sides: the modules right next to the mark are left out, the
  // next ones not.
  const under = ringed(marked.modules, side);
  let covered = 0;
  marked.rows.forEach((row, y) => [...row].forEach((module, x) => {
    if (under(x, y)) { expect(module).toBe("0"); if (plain.rows[y][x] === "1") covered++; }
    else expect(module).toBe(plain.rows[y][x]);
  }));
  const middle = (marked.modules - 1) / 2;
  expect(under(left - 1, middle) && under(left + side, middle)).toBe(true);
  expect(under(left - 2, middle) || under(left + side + 1, middle)).toBe(false);
  expect(covered).toBeGreaterThan(side * side * 0.3);
});

test("the brand's tile goes in as it is: filling its box, nothing drawn behind it or over it", () => {
  render(<QrCode value={PAIRING} ecc="Q" mark={<SidevoiceTile />} />);
  const box = tile().querySelector(".ui-qr-mark")!;
  expect(box.children).toHaveLength(1);
  const logo = box.querySelector("svg")!;
  // The brand kit's own colours: a berenjena square with an app icon's corners, lila bars, the fourth mustard.
  const [ground, ...bars] = [...logo.querySelectorAll("rect")];
  expect([ground.getAttribute("rx"), ground.getAttribute("width"), ground.getAttribute("fill")]).toEqual([String(24 * QR_MARK_CORNER), "24", "#4a2f6b"]);
  expect(bars.map((bar) => bar.getAttribute("fill"))).toEqual(["#c9b6ec", "#c9b6ec", "#c9b6ec", "#e0a82e", "#c9b6ec"]);
});

/* What a reader must mend where the mark sits. ISO/IEC 18004's tables (table 9; qrcodegen's, which uqr's are): per version,
 * the error-correction codewords of each block and the number of blocks, at Q and at H. */
const ECC_PER_BLOCK: Record<"Q" | "H", number[]> = {
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS: Record<"Q" | "H", number[]> = {
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** The level a symbol says it is at: its format bits (the copy by the top-left finder), unmasked. */
function levelOf(data: boolean[][]): QrEcc {
  const at = [...Array.from({ length: 6 }, (_, i) => data[i][8]), data[7][8], data[8][8], data[8][7], ...Array.from({ length: 6 }, (_, i) => data[8][5 - i])];
  const bits = at.reduce((sum, dark, i) => sum | (+dark << i), 0) ^ 0x5412;
  return (["M", "L", "H", "Q"] as const)[bits >> 13];
}

/** The modules that carry codewords at a version (all but the function patterns), counted on a symbol of that version. */
const dataModules = (version: number) => encode("a", { ecc: "L", minVersion: version, maxVersion: version, border: 0 }).types.flat().filter((type) => type === 0).length;

/** The shortest text that takes version `version` at `ecc` (bytes, a pairing code's mode): one byte more than the version
 *  before holds — its data codewords, less the mode and the count (8 bits up to version 9, 16 after). */
function textOfVersion(version: number, ecc: "Q" | "H") {
  if (version === 1) return "a";
  const before = version - 1;
  const data = Math.floor(dataModules(before) / 8) - ECC_PER_BLOCK[ecc][before] * BLOCKS[ecc][before];
  return "a".repeat(Math.floor((data * 8 - 4 - (before < 10 ? 8 : 16)) / 8) + 1);
}

/** The longest text that takes version `version` at `ecc`: one byte less than the next version's shortest. Too long for
 *  the level above in the same size, so it stays at `ecc` (the shortest of a small version at Q is raised to H). */
const longestOfVersion = (version: number, ecc: "Q" | "H") => (version < 40 ? textOfVersion(version + 1, ecc).slice(1) : textOfVersion(40, ecc));

/** For a symbol and the modules counted lost (`lost(x, y)`, in modules of the symbol): the most codewords of any one block
 *  with a lost module, and what that block's error correction mends. Every codeword touching a lost module counts as
 *  wrong, whatever is drawn there (the ring's white, or the mark, dark to a camera). Codewords are
 *  placed as the standard places them (two columns at a time, up then down, right to left, skipping the timing column)
 *  over the modules that are not function patterns, then dealt to their blocks as they were interleaved; a Reed–Solomon
 *  block mends up to half its error-correction codewords, less the one kept against misreading at version 1. */
function errorBudget(value: string, ecc: QrEcc, lost: (x: number, y: number) => boolean) {
  const { data, types, version } = encode(value, { ecc, boostEcc: true, border: 0 });
  const level = levelOf(data) as "Q" | "H";
  const size = data.length;
  // What kinds of module the lost ones are: data and alignment only, never a finder, the timing, the format or the version.
  const covered = new Set<number>();
  types.forEach((row, y) => row.forEach((type, x) => { if (lost(x, y)) covered.add(type); }));
  const codewords = Math.floor(types.flat().filter((type) => type === 0).length / 8);
  const touched = new Array<boolean>(codewords).fill(false);
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (types[y][x] !== 0 || bit >= codewords * 8) continue;
      if (lost(x, y)) touched[bit >> 3] = true;
      bit++;
    }
  }
  const blocks = BLOCKS[level][version], eccLength = ECC_PER_BLOCK[level][version];
  const short = blocks - (codewords % blocks), shortLength = Math.floor(codewords / blocks);
  const owner: number[] = [];
  for (let i = 0; i <= shortLength; i++) for (let j = 0; j < blocks; j++) if (i !== shortLength - eccLength || j >= short) owner.push(j);
  const wrong = new Array<number>(blocks).fill(0);
  touched.forEach((hit, k) => { if (hit) wrong[owner[k]]++; });
  const mends = Math.floor((eccLength - (version === 1 ? 1 : 0)) / 2);
  const functionPattern = [...covered].some((type) => type !== 0 && type !== 4);
  // Within what it mends, with a third to spare (a smudge, a glare): the most any block loses is two thirds of it.
  return { version, level, codewords, owners: owner.length, functionPattern, worst: wrong.length ? Math.max(...wrong) : 0, mends, fits: !functionPattern && Math.max(...wrong) <= Math.floor((mends * 2) / 3) };
}

// Every version at both levels, ten to a test: each symbol encoded, searched and checked several times.
const SWEEP = (["Q", "H"] as const).flatMap((ecc) => [1, 11, 21, 31].map((from) => [ecc, from, from + 9] as const));
test.each(SWEEP)("at %s, on versions %i to %i, the mark is as large as the error correction affords, and no larger", { timeout: 60_000 }, (ecc, from, to) => {
  for (let version = from; version <= to; version++) {
    const value = longestOfVersion(version, ecc);
    const { unmount } = render(<QrCode value={value} ecc={ecc} mark={<svg />} showValue={false} />);
    const symbol = drawn(tile());
    // No mark only where even the smallest does not fit: version 1, 21 modules.
    const side = tile().querySelector(".ui-qr-mark") ? markOf(tile(), symbol.side).side : 0;
    unmount();
    if (!side) expect(version, "no mark").toBe(1);
    const budget = errorBudget(value, ecc, side ? ringed(symbol.modules, side) : () => false);
    expect(budget.version).toBe(version);
    expect(budget.level, `version ${version}`).toBe(ecc);
    expect(budget.owners).toBe(budget.codewords);
    expect(budget.functionPattern, `version ${version}: the mark covers a function pattern`).toBe(false);
    expect(budget.worst, `version ${version} at ${budget.level}`).toBeLessThanOrEqual(Math.floor((budget.mends * 2) / 3));
    // The next width (two modules more: still centred on the middle one; the smallest, three, where there is none) would
    // not fit, or would be wider than its share.
    const wider = side ? side + 2 : 3;
    expect(wider + 2 * QR_MARK_GAP > QR_MARK_MAX_SHARE * symbol.modules || !errorBudget(value, ecc, ringed(symbol.modules, wider)).fits, `version ${version}: a wider mark fits`).toBe(true);
    // And large enough to be worth it: past the smallest symbols (version 5 on), more than a fifth of the side wide.
    if (version >= 5) expect(side + 2 * QR_MARK_GAP, `version ${version}`).toBeGreaterThan(symbol.modules * 0.2);
  }
});

test("the budget is the symbol's own: a mark twice as wide is more than the error correction mends", () => {
  const value = textOfVersion(16, "Q");
  const { unmount } = render(<QrCode value={value} ecc="Q" mark={<svg />} showValue={false} />);
  const symbol = drawn(tile());
  const { side } = markOf(tile(), symbol.side);
  unmount();
  const budget = errorBudget(value, "Q", ringed(symbol.modules, side * 2 + 1));
  expect(budget.worst).toBeGreaterThan(budget.mends);
});

test("a mark only at Q or H, and only when there is one", () => {
  // Nothing to draw (`cond && <Logo />`): no ring, no box.
  const { unmount } = render(<QrCode value={PAIRING} ecc="H" mark={false} />);
  const plain = render(<QrCode value={PAIRING} ecc="H" />, { container: document.createElement("div") });
  expect(drawn(screen.getAllByRole("img")[0]).rows).toEqual(drawn(plain.getByRole("img")).rows);
  expect(document.querySelector(".ui-qr-mark")).toBeNull();
  plain.unmount();
  unmount();

  // Got round the types, at L: no mark, and every module drawn.
  render(<QrCode value={PAIRING} {...({ ecc: "L", mark: <svg data-testid="logo" /> } as object)} />);
  expect(screen.queryByTestId("logo")).toBeNull();
  expect(tile().querySelector(".ui-qr-mark")).toBeNull();
  expect(sha256(drawn(tile()).rows)).toBe(PAIRING_SYMBOL.sha256);
});

test("no text, nothing drawn", () => {
  const { container } = render(<QrCode value="" />);
  expect(container).toBeEmptyDOMElement();
});

test("a text too long for any QR code draws no symbol, and the text still serves", () => {
  const long = "x".repeat(3000);
  render(<QrCode value={long} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(document.querySelector(".ui-qr .ui-snippet code")?.textContent).toBe(long);
});
