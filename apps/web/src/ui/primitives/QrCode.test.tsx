import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { encode } from "uqr";
import { QR_LOOKS, QR_MARK_INSET, QR_MARK_MAX_SHARE, QR_MARK_STEP, QR_QUIET_ZONE, QrCode, type QrEcc, type QrLook } from "./QrCode";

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

/** The tile's modules as drawn, in any look, back to rows of 0 and 1 without the quiet zone; and the viewBox's side. Square
 *  and ink draw a rectangle per run along a row (`M x y h w v1 h-w z`); rounded, a shape per run from the middle of its
 *  left side, clockwise, its top and bottom straight across the modules inside it and each of its four corners round
 *  exactly where neither side it joins has a drawn module (the run's end, nothing above or below it there), checked
 *  against the modules drawn; dots, a dot per module from its left, its radius 0.45. Where the look draws the finder
 *  patterns apart (`.ui-qr-eyes`), each is three rounded rectangles — its ring's outside and inside, its centre — 7, 5
 *  and 3 modules wide, each a module inside the last; they are put back as the pattern they stand for. What is wrong is
 *  collected and asserted once (a symbol has thousands of modules). */
function drawn(tile: Element) {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const modules = side - 2 * QR_QUIET_ZONE;
  const grid = Array.from({ length: modules }, () => Array<string>(modules).fill("0"));
  const look = tile.getAttribute("data-look") as QrLook;
  const d = svg.querySelector(".ui-qr-modules")!.getAttribute("d")!;
  const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  const wrong: string[] = [];
  const set = (x: number, y: number) => {
    if (!(x >= 0 && y >= 0 && x < modules && y < modules)) wrong.push(`module ${x},${y} outside the symbol`);
    else if (grid[y][x] === "1") wrong.push(`module ${x},${y} drawn twice`);
    else grid[y][x] = "1";
  };
  const Z = QR_QUIET_ZONE;
  if (look === "square" || look === "ink") {
    if (runs.map(([run]) => run).join("") !== d) wrong.push("something other than runs in the path");
    for (const [, x, y, width, back] of runs) {
      if (back !== width) wrong.push(`run at ${x},${y} does not close`);
      for (let i = 0; i < Number(width); i++) set(Number(x) - Z + i, Number(y) - Z);
    }
  } else if (look === "rounded") {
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
  } else {
    for (const shape of d.split("M").slice(1)) {
      const [, x, y] = shape.match(/^(\d+)\.05 (\d+)\.5a\.45 \.45 0 1 0 \.9 0a\.45 \.45 0 1 0 -\.9 0z$/) ?? [];
      if (x === undefined) wrong.push(`not a dot: M${shape}`);
      else set(Number(x) - Z, Number(y) - Z);
    }
  }
  const eyes = svg.querySelector(".ui-qr-eyes");
  const corners: [number, number][] = [];
  if (eyes) {
    const rects = [...eyes.getAttribute("d")!.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)a/g)].map(([, x, y, h]) => ({ x: Number(x), y: Number(y), h: Number(h) }));
    expect(rects).toHaveLength(9);
    for (let k = 0; k < 9; k += 3) {
      // Each rectangle starts after its top-left corner's radius: its width less its straight top, halved.
      const [ring, inside, centre] = [7, 5, 3].map((wide, i) => ({ ...rects[k + i], left: rects[k + i].x - (wide - rects[k + i].h) / 2 }));
      expect(inside.left).toBeCloseTo(ring.left + 1, 6);
      expect(inside.y).toBe(ring.y + 1);
      expect(centre.left).toBeCloseTo(ring.left + 2, 6);
      expect(centre.y).toBe(ring.y + 2);
      corners.push([Math.round(ring.left) - QR_QUIET_ZONE, ring.y - QR_QUIET_ZONE]);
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
  expect(sha256(drawn(tile()).rows)).toBe(PAIRING_SYMBOL.sha256);
  // The finder patterns apart, rounded, in every look but ink, which draws them as modules (square).
  expect(!!tile().querySelector(".ui-qr-eyes")).toBe(look !== "ink");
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
    // Square modules land on whole pixels (a whole number per module) and stay sharp; rounded ones and dots, the eyes and
    // the badge are curves, antialiased.
    expect(svg.querySelector(".ui-qr-modules")!.getAttribute("shape-rendering")).toBe(look === "square" || look === "ink" ? "crispEdges" : null);
    expect(svg.getAttribute("shape-rendering")).toBeNull();
    expect(svg.querySelector(".ui-qr-badge")).not.toHaveAttribute("shape-rendering");
  }
});

test("the modules are filled by the tile's own gradient, its ids this tile's alone", () => {
  render(<><QrCode value={PAIRING} ecc="Q" mark={<svg />} /><QrCode value={PAIRING} ecc="Q" mark={<svg />} /></>);
  const [one, two] = screen.getAllByRole("img").map((tile) => tile.querySelector("svg")!);
  for (const svg of [one, two]) {
    const fill = svg.querySelector(".ui-qr-modules")!.getAttribute("fill")!;
    const id = fill.match(/^url\(#([\w-]+)\)$/)![1];
    expect(svg.querySelector(`radialGradient#${id}`)).not.toBeNull();
    const badge = svg.querySelector(".ui-qr-badge")!.getAttribute("fill")!.match(/^url\(#([\w-]+)\)$/)![1];
    expect(svg.querySelector(`linearGradient#${badge}`)).not.toBeNull();
  }
  expect(one.querySelector("radialGradient")!.id).not.toBe(two.querySelector("radialGradient")!.id);
  // Its colours are the tile's (styles/components.css): noche to the violet; the badge's three.
  expect([...one.querySelectorAll("radialGradient stop")].map((stop) => (stop as HTMLElement).style.stopColor)).toEqual(["var(--ui-qr-deep)", "var(--ui-qr-edge)"]);
  expect([...one.querySelectorAll("linearGradient stop")].map((stop) => (stop as HTMLElement).style.stopColor)).toEqual(["var(--ui-qr-badge-from)", "var(--ui-qr-badge-via)", "var(--ui-qr-badge-to)"]);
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

/** The modules a circle of radius `r` round the symbol's centre touches. */
const touches = (modules: number, r: number) => (x: number, y: number) => {
  const c = modules / 2, dx = Math.max(x - c, 0, c - x - 1), dy = Math.max(y - c, 0, c - y - 1);
  return dx * dx + dy * dy < r * r;
};

/** The mark's badge as drawn, in modules of the symbol (no quiet zone): its centre and radius, the circle left white under
 *  it (QR_MARK_INSET wider), and the HTML box that holds the mark, as a share of the tile. */
function markOf(tile: Element, side: number) {
  const circle = tile.querySelector(".ui-qr-badge")!;
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  const cx = Number(circle.getAttribute("cx")) - QR_QUIET_ZONE, cy = Number(circle.getAttribute("cy")) - QR_QUIET_ZONE, r = Number(circle.getAttribute("r"));
  const inModules = (percent: string) => Math.round((parseFloat(percent) / 100) * side * 1000) / 1000;
  return { circle, box, cx, cy, r, hole: r + QR_MARK_INSET,
    left: inModules(box.style.left) - QR_QUIET_ZONE, top: inModules(box.style.top) - QR_QUIET_ZONE, width: inModules(box.style.width) };
}

test.each(QR_LOOKS.flatMap((look) => (["Q", "H"] as const).map((ecc) => [look, ecc] as const)))("a centre mark, %s at %s: a centred circle left white, its badge half a module inside it, the mark on the badge's square", (look, ecc) => {
  const { unmount } = render(<QrCode value={PAIRING} ecc={ecc} look={look} />);
  const plain = drawn(tile());
  unmount();
  render(<QrCode value={PAIRING} ecc={ecc} look={look} mark={<svg data-testid="logo" />} />);
  const marked = drawn(tile());
  const { box, cx, cy, r, hole, left, top, width } = markOf(tile(), marked.side);
  expect(box).toContainElement(screen.getByTestId("logo"));
  expect(box).toHaveAttribute("aria-hidden", "true");
  expect(marked.modules).toBe(plain.modules);
  // Centred; the circle left white a whole number of steps, no wider than its share of the side.
  expect(cx).toBe(marked.modules / 2);
  expect(cy).toBe(marked.modules / 2);
  expect(Number.isInteger(hole / QR_MARK_STEP)).toBe(true);
  expect(hole * 2).toBeLessThanOrEqual(QR_MARK_MAX_SHARE * marked.modules);
  // The mark's box is the badge's square.
  expect(left).toBeCloseTo(cx - r, 2);
  expect(top).toBeCloseTo(cy - r, 2);
  expect(width).toBeCloseTo(2 * r, 2);
  // Every module the circle touches is white; outside it, the symbol is untouched; and it did leave out dark modules.
  const under = touches(marked.modules, hole);
  let covered = 0;
  marked.rows.forEach((row, y) => [...row].forEach((module, x) => {
    if (under(x, y)) { expect(module).toBe("0"); if (plain.rows[y][x] === "1") covered++; }
    else expect(module).toBe(plain.rows[y][x]);
  }));
  expect(covered).toBeGreaterThan(hole * 4);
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
 *  wrong, whatever the mark draws there (white, or the badge's colours, which a camera reads as dark). Codewords are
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
    const { hole } = markOf(tile(), symbol.side);
    unmount();
    const budget = errorBudget(value, ecc, touches(symbol.modules, hole));
    expect(budget.version).toBe(version);
    expect(budget.level, `version ${version}`).toBe(ecc);
    expect(budget.owners).toBe(budget.codewords);
    expect(budget.functionPattern, `version ${version}: the mark covers a function pattern`).toBe(false);
    expect(budget.worst, `version ${version} at ${budget.level}`).toBeLessThanOrEqual(Math.floor((budget.mends * 2) / 3));
    // A step wider would not fit, or would be wider than its share of the side.
    const wider = hole + QR_MARK_STEP;
    expect(wider * 2 > QR_MARK_MAX_SHARE * symbol.modules || !errorBudget(value, ecc, touches(symbol.modules, wider)).fits, `version ${version}: a wider mark fits`).toBe(true);
    // And large enough to be worth it: past the smallest symbols (version 5 on), more than a fifth of the side wide.
    if (version >= 5) expect(hole * 2, `version ${version}`).toBeGreaterThan(symbol.modules * 0.2);
  }
});

test("the budget is the symbol's own: a circle three times as wide is more than the error correction mends", () => {
  const value = textOfVersion(16, "Q");
  const { unmount } = render(<QrCode value={value} ecc="Q" mark={<svg />} showValue={false} />);
  const symbol = drawn(tile());
  const { hole } = markOf(tile(), symbol.side);
  unmount();
  const budget = errorBudget(value, "Q", touches(symbol.modules, hole * 3));
  expect(budget.worst).toBeGreaterThan(budget.mends);
});

test("a mark only at Q or H, and only when there is one", () => {
  // Nothing to draw (`cond && <Logo />`): no hole, no badge.
  const { unmount } = render(<QrCode value={PAIRING} ecc="H" mark={false} />);
  const plain = render(<QrCode value={PAIRING} ecc="H" />, { container: document.createElement("div") });
  expect(drawn(screen.getAllByRole("img")[0]).rows).toEqual(drawn(plain.getByRole("img")).rows);
  expect(document.querySelector(".ui-qr-badge")).toBeNull();
  plain.unmount();
  unmount();

  // Got round the types, at L: no mark, and every module drawn.
  render(<QrCode value={PAIRING} {...({ ecc: "L", mark: <svg data-testid="logo" /> } as object)} />);
  expect(screen.queryByTestId("logo")).toBeNull();
  expect(tile().querySelector(".ui-qr-badge")).toBeNull();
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
