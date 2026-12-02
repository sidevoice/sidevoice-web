import { expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import type { ReactElement } from "react";
import { encode } from "uqr";
import { flatten, inside, type Polygons } from "../../test/svg-raster";

/* What QrCode.test.tsx (the product's look) and QrCodeLab.test.tsx (the catalogue's editor) read a tile with, measured apart
 * from the drawing code: the modules back to rows, the eyes by their polygons, the mark's box, and the error budget by ISO's
 * own tables. */

/** A pairing code as `npx sidevoice pair-device` prints it (322 characters: 65 modules at L, 81 at Q). */
export const PAIRING = "SV1.eyJ2IjoxLCJmcCI6IlEydjduVzF4WWs4cFJ6M3NUYjZ1SGMwZExmNWdKbTlhRW80aVhxMnlWd04iLCJob3N0IjoiV29ya3N0YXRpb24iLCJ1cmxzIjpbImh0dHBzOi8vMTkyLjE2OC4xLjIwOjEwODI5IiwiaHR0cHM6Ly8xMDAuNjQuMC45OjEwODI5IiwiaHR0cDovLzEyNy4wLjAuMToxMDgyOSJdLCJzZWNyZXQiOiJjMlZqY21WMExXOXVaUzEwYVcxbExYQmhhWEpwYm1jdGMyVmpjbVYwIiwiZXhwIjoxNzY0NTkwMDAwfQ";

export const tile = () => screen.getByRole("img");
export const sha256 = (rows: string[]) => createHash("sha256").update(rows.join(",")).digest("hex");

/** The symbol uqr encodes for a text at a level (raised where a higher one fits), as rows of 0 and 1. */
export const rowsOf = (value: string, ecc: "L" | "M" | "Q" | "H") => encode(value, { ecc, boostEcc: true, border: 0 }).data.map((row) => row.map((dark) => (dark ? "1" : "0")).join(""));

/** Whether a module is in one of the three finder patterns (7×7 at three corners). */
export const inEye = (modules: number, x: number, y: number) => (x < 7 || x >= modules - 7) && (y < 7 || y >= modules - 7) && !(x >= modules - 7 && y >= modules - 7);

/** The tile's modules as drawn back to rows of 0 and 1 without the quiet zone (`zone` modules), the finder patterns put back
 *  as the patterns they stand for (their shapes are measured apart: footprint); and the viewBox's side. Square draws a
 *  rectangle per run along a row (`M x y h w v1 h-w z`); rounded, a shape per run from the middle of its left side, clockwise,
 *  its top and bottom straight across the modules inside it and each of its four corners round exactly where neither side it
 *  joins has a drawn module (the run's end, nothing above or below it there), checked against the modules drawn; dots, a dot
 *  per module from its left, its radius 0.45. What is wrong is collected and asserted once (a symbol has thousands of
 *  modules). */
export function drawn(tile: Element, zone: number, shape = tile.getAttribute("data-modules") ?? "rounded") {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const modules = side - 2 * zone;
  const grid = Array.from({ length: modules }, () => Array<string>(modules).fill("0"));
  const d = svg.querySelector(".ui-qr-modules")!.getAttribute("d")!;
  const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  const wrong: string[] = [];
  const set = (x: number, y: number) => {
    if (!(x >= 0 && y >= 0 && x < modules && y < modules)) wrong.push(`module ${x},${y} outside the symbol`);
    else if (grid[y][x] === "1") wrong.push(`module ${x},${y} drawn twice`);
    else grid[y][x] = "1";
  };
  const Z = zone;
  if (shape === "square") {
    if (runs.map(([run]) => run).join("") !== d) wrong.push("something other than runs in the path");
    for (const [, x, y, width, back] of runs) {
      if (back !== width) wrong.push(`run at ${x},${y} does not close`);
      for (let i = 0; i < Number(width); i++) set(Number(x) - Z + i, Number(y) - Z);
    }
  } else if (shape === "dots") {
    for (const part of d.split("M").slice(1)) {
      const [, x, y] = part.match(/^(\d+)\.05 (\d+)\.5a\.45 \.45 0 1 0 \.9 0a\.45 \.45 0 1 0 -\.9 0z$/) ?? [];
      if (x === undefined) wrong.push(`not a dot: M${part}`);
      else set(Number(x) - Z, Number(y) - Z);
    }
  } else {
    const shapes = d.split("M").slice(1).map((part) => {
      const [, x, y, inner] = part.match(/^(\d+) (\d+)\.5(?:a\.5 \.5 0 0 1 \.5-\.5|v-\.5h\.5)h(\d+)/) ?? [];
      if (x === undefined) wrong.push(`not a run: M${part.slice(0, 40)}`);
      return { part, x: Number(x) - Z, y: Number(y) - Z, width: Number(inner) + 1 };
    });
    for (const { x, y, width } of shapes) for (let i = 0; i < width; i++) set(x + i, y);
    // Every shape is the run it should be, given the modules drawn round it.
    const at = (x: number, y: number) => grid[y]?.[x] === "1";
    for (const { part, x, y, width } of shapes) {
      const last = x + width - 1, inner = width - 1;
      const expected = `${x + Z} ${y + Z}.5`
        + (!at(x, y - 1) ? "a.5 .5 0 0 1 .5-.5" : "v-.5h.5") + `h${inner}`
        + (!at(last, y - 1) ? "a.5 .5 0 0 1 .5 .5" : "h.5v.5")
        + (!at(last, y + 1) ? "a.5 .5 0 0 1-.5 .5" : "v.5h-.5") + `h${-inner}`
        + (!at(x, y + 1) ? "a.5 .5 0 0 1-.5-.5" : "h-.5v-.5") + "z";
      if (part !== expected) wrong.push(`run at ${x},${y}: M${part} is not M${expected}`);
      if (at(x - 1, y) || at(last + 1, y)) wrong.push(`run at ${x},${y} stops short of a module next to it`);
    }
  }
  // Nothing of the modules' path in a finder pattern (the eyes are drawn apart), then the patterns put back.
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) if (inEye(modules, x, y) && grid[y][x] === "1") wrong.push(`module ${x},${y} in an eye`);
  for (const [cx, cy] of [[0, 0], [modules - 7, 0], [0, modules - 7]]) for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const ring = x === 0 || y === 0 || x === 6 || y === 6, centre = x >= 2 && x <= 4 && y >= 2 && y <= 4;
    if (ring || centre) set(cx + x, cy + y);
  }
  expect(svg.querySelectorAll(".ui-qr-eyes")).toHaveLength(3);
  expect(svg.querySelectorAll(".ui-qr-pupils")).toHaveLength(3);
  expect(wrong.slice(0, 5)).toEqual([]);
  return { side, modules, rows: grid.map((row) => row.join("")), runs };
}

/** An eye's paths, split by eye: the polygons whose first point lies in each eye's 7 modules. */
export function eyesOf(svg: Element, zone: number, modules: number) {
  const corners = [[0, 0], [modules - 7, 0], [0, modules - 7]].map(([x, y]) => [x + zone, y + zone] as const);
  const of = (selector: string) => flatten([...svg.querySelectorAll(selector)].map((path) => path.getAttribute("d")).join(""));
  const frames = of(".ui-qr-eyes"), pupils = of(".ui-qr-pupils"), accent = of(".ui-qr-accent");
  const mine = (polygons: Polygons, [x, y]: readonly [number, number]) => polygons.filter(([[px, py]]) => px >= x - 1e-9 && px <= x + 7 + 1e-9 && py >= y - 1e-9 && py <= y + 7 + 1e-9);
  // Each eye's frame is a path of its own, filled by its own rule (even-odd but the dotted ring's dots).
  const rules = [...svg.querySelectorAll(".ui-qr-eyes")].map((path) => (path.getAttribute("fill-rule") === "nonzero" ? "nonzero" : "evenodd") as "nonzero" | "evenodd");
  return corners.map((corner, k) => ({ corner, rule: rules[k] ?? "evenodd", frames: mine(frames, corner), pupils: mine(pupils, corner), accent: mine(accent, corner) }));
}

/** Whether a point of an eye is dark: in its frame (by its rule), its pupil, or what of it is in the accent. */
export const darkAt = (eye: ReturnType<typeof eyesOf>[number], x: number, y: number) =>
  inside(eye.frames, x, y, eye.rule) || inside(eye.pupils, x, y) || inside(eye.accent, x, y, "evenodd");

/** What is wrong with the eyes of a tile drawn as `element` (`zone` modules of quiet zone, `modules` a side, the ring
 *  `eyeStroke` wide): anything of them outside the finder's 7 modules or a pupil outside the 3×3, and, across the middle row
 *  and down the middle column (every fiftieth of a module), anything but dark for the ring's width, light to the pupil, dark
 *  for three, light, dark — light no wider than the double ring's (a fifth of the ring) taken as the ring's, and none wider
 *  than the bars' (0.15) as the pupil's: a reader's pixels close them. The pupil's row may be spared (`logoRow`: the logo
 *  pupil's, the one exception). */
export function footprint(element: ReactElement, zone: number, modules: number, eyeStroke = 1, logoRow = false) {
  const { unmount } = render(element);
  const eyes = eyesOf(tile().querySelector("svg")!, zone, modules);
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
      if (!pupilWhole && !(logoRow && across)) wrong.push(`eye ${k} ${across ? "row" : "column"}: pupil: ${said}`);
    }
  }
  unmount();
  return wrong;
}

/** The tile's corner radii (top-left, top-right, bottom-right, bottom-left), in modules, from the shares it was given. */
export const radiiOf = (tile: HTMLElement, side: number) => tile.style.getPropertyValue("--ui-qr-radius").split(" ").map((share) => Math.round((parseFloat(share) / 100) * side * 1000) / 1000);

/** What is wrong with a nested card round its eyes: each eye's outline (mirrored so its outer corner is the top-left) never
 *  nearer the tile's edge than the quiet zone, and touching it there; the bottom-right corner the quiet zone itself. */
export function nestedWrong(tile: HTMLElement, side: number, quietZone: number) {
  const tileRadii = tile.style.getPropertyValue("--ui-qr-radius").split(" ").map((share) => (parseFloat(share) / 100) * side);
  const paths = [...tile.querySelectorAll(".ui-qr-eyes")].map((path) => flatten(path.getAttribute("d")!));
  const wrong: string[] = [];
  for (const [eye, corner] of [[0, 0], [1, 1], [2, 3]] as const) {
    const R = tileRadii[corner], c = R;
    let nearest = Infinity;
    for (const [x0, y0] of paths[eye].flat()) {
      const x = eye === 1 ? side - x0 : x0, y = eye === 2 ? side - y0 : y0;
      nearest = Math.min(nearest, x < c && y < c ? R - Math.hypot(x - c, y - c) : Math.min(x, y));
    }
    if (Math.abs(nearest - quietZone) > 1e-3) wrong.push(`eye ${eye}: nearest ${nearest} to the tile's edge, not the quiet zone`);
  }
  if (Math.abs(tileRadii[2] - quietZone) > 1e-9) wrong.push(`bottom-right ${tileRadii[2]}`);
  return wrong;
}

/** The modules a mark `side` modules wide in the centre takes, its ring included: every one whose square comes nearer than
 *  `gap` to the mark, a square with round corners (`corner` of its side). Measured here on the module's four corners and its
 *  sides, independently of the drawing's own: the shortest distance from the module's square to the mark's. A module whose
 *  edge only touches the ring's (exactly `gap` away: the ring's straight sides run along module edges) is not under it; within a
 *  billionth of a module, as the arithmetic of a share like 0.15 lands. */
export const ringed = (modules: number, side: number, corner: number, gap: number) => (x: number, y: number) => {
  const c = modules / 2, r = side * corner, straight = side / 2 - r;
  // The module's square, relative to the centre, against the mark's rounded square grown by the gap.
  const near = (low: number, high: number) => (low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high)));
  const dx = Math.max(near(x - c, x + 1 - c) - straight, 0), dy = Math.max(near(y - c, y + 1 - c) - straight, 0);
  return Math.hypot(dx, dy) - r < gap - 1e-9;
};

/** The modules wholly under a smooth white ring round a mark `side` wide (`corner` of its side, `gap` of white), measured on
 *  the module's four corners (one on the ring's edge, within a billionth, under it); and those it only cuts. */
export function underRing(modules: number, side: number, corner: number, gap: number) {
  const c = modules / 2, r = side * corner + gap, half = side / 2 + gap, straight = side / 2 - side * corner;
  const under = (px: number, py: number) => Math.abs(px - c) <= half + 1e-9 && Math.abs(py - c) <= half + 1e-9 && Math.hypot(Math.max(Math.abs(px - c) - straight, 0), Math.max(Math.abs(py - c) - straight, 0)) <= r + 1e-9;
  const corners = (x: number, y: number) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
  return { wholly: (x: number, y: number) => corners(x, y).every(([px, py]) => under(px, py)), partly: (x: number, y: number) => corners(x, y).some(([px, py]) => under(px, py)) };
}

/** The mark as placed, in modules of the symbol (no quiet zone): the HTML box that holds it, as a share of the tile (`side`
 *  modules with `zone` of quiet zone), back to its left, top and side. */
export function markOf(tile: Element, side: number, zone: number) {
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  const inModules = (percent: string) => Math.round((parseFloat(percent) / 100) * side * 1000) / 1000;
  return { box, left: inModules(box.style.left) - zone, top: inModules(box.style.top) - zone, side: inModules(box.style.width) };
}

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
export function levelOf(data: boolean[][]): "L" | "M" | "Q" | "H" {
  const at = [...Array.from({ length: 6 }, (_, i) => data[i][8]), data[7][8], data[8][8], data[8][7], ...Array.from({ length: 6 }, (_, i) => data[8][5 - i])];
  const bits = at.reduce((sum, dark, i) => sum | (+dark << i), 0) ^ 0x5412;
  return (["M", "L", "H", "Q"] as const)[bits >> 13];
}

/** The modules that carry codewords at a version (all but the function patterns), counted on a symbol of that version. */
const dataModules = (version: number) => encode("a", { ecc: "L", minVersion: version, maxVersion: version, border: 0 }).types.flat().filter((type) => type === 0).length;

/** The shortest text that takes version `version` at `ecc` (bytes, a pairing code's mode): one byte more than the version
 *  before holds — its data codewords, less the mode and the count (8 bits up to version 9, 16 after). */
export function textOfVersion(version: number, ecc: "Q" | "H") {
  if (version === 1) return "a";
  const before = version - 1;
  const data = Math.floor(dataModules(before) / 8) - ECC_PER_BLOCK[ecc][before] * BLOCKS[ecc][before];
  return "a".repeat(Math.floor((data * 8 - 4 - (before < 10 ? 8 : 16)) / 8) + 1);
}

/** The longest text that takes version `version` at `ecc`: one byte less than the next version's shortest. Too long for
 *  the level above in the same size, so it stays at `ecc` (the shortest of a small version at Q is raised to H). */
export const longestOfVersion = (version: number, ecc: "Q" | "H") => (version < 40 ? textOfVersion(version + 1, ecc).slice(1) : textOfVersion(40, ecc));

/** For a symbol and the modules counted lost (`lost(x, y)`, in modules of the symbol): the most codewords of any one block
 *  with a lost module, and what that block's error correction mends. Every codeword touching a lost module counts as
 *  wrong, whatever is drawn there (the ring's white, or the mark, dark to a camera). Codewords are placed as the standard
 *  places them (two columns at a time, up then down, right to left, skipping the timing column) over the modules that are
 *  not function patterns, then dealt to their blocks as they were interleaved; a Reed–Solomon block mends up to half its
 *  error-correction codewords, less the one kept against misreading at version 1. */
export function errorBudget(value: string, ecc: "Q" | "H", lost: (x: number, y: number) => boolean) {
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

/** The mark's side drawn on `element` for each version from `from` to `to`, checked against the budget at `ecc`: within it
 *  (no function pattern but alignment, no block past two thirds of what it mends), the widest (the next odd width does not
 *  fit or is past its share), and past version 5 more than a fifth of the side; no mark only up to version `bare` (where even
 *  the smallest, ring and all, is past what the symbol mends). `corner` and `gap` are the mark's; `zone` the tile's quiet zone. */
export function sweep(draw: (value: string) => ReactElement, ecc: "Q" | "H", from: number, to: number, corner: number, gap: number, zone: number, maxShare: number, bare: number) {
  for (let version = from; version <= to; version++) {
    const value = longestOfVersion(version, ecc);
    const { unmount } = render(draw(value));
    const symbol = drawn(tile(), zone);
    // No mark only where even the smallest does not fit: the smallest versions.
    const side = tile().querySelector(".ui-qr-mark") ? markOf(tile(), symbol.side, zone).side : 0;
    unmount();
    if (!side) expect(version, "no mark").toBeLessThanOrEqual(bare);
    const budget = errorBudget(value, ecc, side ? ringed(symbol.modules, side, corner, gap) : () => false);
    expect(budget.version).toBe(version);
    expect(budget.level, `version ${version}`).toBe(ecc);
    expect(budget.owners).toBe(budget.codewords);
    expect(budget.functionPattern, `version ${version}: the mark covers a function pattern`).toBe(false);
    expect(budget.worst, `version ${version} at ${budget.level}`).toBeLessThanOrEqual(Math.floor((budget.mends * 2) / 3));
    // The next width (two modules more: still centred on the middle one; the smallest, three, where there is none) would
    // not fit, or would be wider than its share.
    const wider = side ? side + 2 : 3;
    expect(wider + 2 * gap > maxShare * symbol.modules || !errorBudget(value, ecc, ringed(symbol.modules, wider, corner, gap)).fits, `version ${version}: a wider mark fits`).toBe(true);
    // And large enough to be worth it: past the smallest symbols (version 5 on), more than a fifth of the side wide.
    if (version >= 5) expect(side + 2 * gap, `version ${version}`).toBeGreaterThan(symbol.modules * 0.2);
  }
}
