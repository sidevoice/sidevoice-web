import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { encode } from "uqr";
import { QR_MARK_INSET, QR_QUIET_ZONE, QrCode, type QrEcc } from "./QrCode";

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

/** The tile's modules as drawn: the path's runs, back to rows of 0 and 1 without the quiet zone; and the viewBox's side. */
function drawn(tile: Element) {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const modules = side - 2 * QR_QUIET_ZONE;
  const grid = Array.from({ length: modules }, () => Array<string>(modules).fill("0"));
  const runs = [...svg.querySelector("path")!.getAttribute("d")!.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  for (const [, x, y, width, back] of runs) {
    expect(back).toBe(width);
    for (let i = 0; i < Number(width); i++) grid[Number(y) - QR_QUIET_ZONE][Number(x) - QR_QUIET_ZONE + i] = "1";
  }
  return { side, modules, rows: grid.map((row) => row.join("")), runs };
}
const sha256 = (rows: string[]) => createHash("sha256").update(rows.join(",")).digest("hex");
const tile = () => screen.getByRole("img");

test("a pairing code draws the symbol the connector prints for it, at L by default", () => {
  render(<QrCode value={PAIRING} />);
  const symbol = drawn(tile());
  expect(symbol.modules).toBe(PAIRING_SYMBOL.modules);
  expect(sha256(symbol.rows)).toBe(PAIRING_SYMBOL.sha256);
});

test("the error correction is raised where it fits in the same size, as qrcodegen's encode_text does", () => {
  render(<QrCode value={SMALL} />);
  expect(drawn(tile()).rows).toEqual(SMALL_SYMBOL);
});

test("four modules of quiet zone all round, no run outside the symbol, sharp edges", () => {
  render(<QrCode value={PAIRING} />);
  const { side, modules, runs } = drawn(tile());
  expect(side).toBe(modules + 8);
  for (const [, x, y, width] of runs) {
    expect(Number(x)).toBeGreaterThanOrEqual(4);
    expect(Number(y)).toBeGreaterThanOrEqual(4);
    expect(Number(x) + Number(width)).toBeLessThanOrEqual(side - 4);
    expect(Number(y) + 1).toBeLessThanOrEqual(side - 4);
  }
  expect(tile().querySelector("svg")).toHaveAttribute("shape-rendering", "crispEdges");
  // The tile's radius stops at the quiet zone (styles/components.css): its width, as a share of the side.
  expect(tile().style.getPropertyValue("--ui-qr-zone")).toBe(`${(4 / side) * 100}%`);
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

/** The mark's badge as drawn, in modules of the symbol (no quiet zone): where it starts (both ways) and how wide it is;
 *  and the square left white under it, half a module wider each side (QR_MARK_INSET). */
function markOf(tile: Element, side: number) {
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  const inModules = (percent: string) => Math.round((parseFloat(percent) / 100) * side * 1000) / 1000;
  const left = inModules(box.style.left) - QR_QUIET_ZONE, top = inModules(box.style.top) - QR_QUIET_ZONE, width = inModules(box.style.width);
  return { box, left, top, width, hole: { from: left - QR_MARK_INSET, span: width + 2 * QR_MARK_INSET } };
}

test.each([["Q", 0.2], ["H", 0.24]] as const)("a centre mark at %s: a centred square of whole modules, an odd number wide, left white, its badge half a module inside it", (ecc, share) => {
  const { unmount } = render(<QrCode value={PAIRING} ecc={ecc} />);
  const plain = drawn(tile());
  unmount();
  render(<QrCode value={PAIRING} ecc={ecc} mark={<svg data-testid="logo" />} />);
  const marked = drawn(tile());
  const { box, left, top, width, hole: { from, span } } = markOf(tile(), marked.side);
  expect(box).toContainElement(screen.getByTestId("logo"));
  expect(box).toHaveAttribute("aria-hidden", "true");
  expect(marked.modules).toBe(plain.modules);
  // The badge: square, centred, half a module of white all round it inside the square left white.
  expect(top).toBe(left);
  expect(left).toBe(from + QR_MARK_INSET);
  expect(width).toBe(span - 2 * QR_MARK_INSET);
  // The square: whole modules, an odd number wide, centred.
  expect(Number.isInteger(from)).toBe(true);
  expect(span % 2).toBe(1);
  expect(span).toBe(Math.floor(marked.modules * share) - (Math.floor(marked.modules * share) % 2 ? 0 : 1));
  expect(from).toBe((marked.modules - span) / 2);
  // Inside it every module is white; outside it, the symbol is untouched; and it did cover dark modules.
  let covered = 0;
  marked.rows.forEach((row, y) => [...row].forEach((module, x) => {
    const inside = x >= from && x < from + span && y >= from && y < from + span;
    if (inside) { expect(module).toBe("0"); if (plain.rows[y][x] === "1") covered++; }
    else expect(module).toBe(plain.rows[y][x]);
  }));
  expect(covered).toBeGreaterThan(span);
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

/** For a symbol and a square of it (`from`, `span`, in modules): the most codewords of any one block with a module in the
 *  square, and what that block's error correction mends. Every codeword touching the square counts as wrong, whatever
 *  the mark draws there (white, or the logo's coloured bars, which a camera may read as dark). Codewords are placed as
 *  the standard places them (two columns at a time, up then down, right to left, skipping the timing column) over the
 *  modules that are not function patterns, then dealt to their blocks as they were interleaved; a Reed–Solomon block mends
 *  up to half its error-correction codewords, less the one kept against misreading at version 1. */
function errorBudget(value: string, ecc: QrEcc, square: { from: number; span: number }) {
  const { data, types, version } = encode(value, { ecc, boostEcc: true, border: 0 });
  const level = levelOf(data) as "Q" | "H";
  const size = data.length;
  const under = (x: number, y: number) => x >= square.from && x < square.from + square.span && y >= square.from && y < square.from + square.span;
  // The square covers data and alignment modules only: never a finder, the timing, the format or the version.
  const covered = new Set<number>();
  types.forEach((row, y) => row.forEach((type, x) => { if (under(x, y)) covered.add(type); }));
  const codewords = Math.floor(types.flat().filter((type) => type === 0).length / 8);
  const touched = new Array<boolean>(codewords).fill(false);
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (types[y][x] !== 0 || bit >= codewords * 8) continue;
      if (under(x, y)) touched[bit >> 3] = true;
      bit++;
    }
  }
  const blocks = BLOCKS[level][version], eccLength = ECC_PER_BLOCK[level][version];
  const short = blocks - (codewords % blocks), shortLength = Math.floor(codewords / blocks);
  const owner: number[] = [];
  for (let i = 0; i <= shortLength; i++) for (let j = 0; j < blocks; j++) if (i !== shortLength - eccLength || j >= short) owner.push(j);
  const wrong = new Array<number>(blocks).fill(0);
  touched.forEach((hit, k) => { if (hit) wrong[owner[k]]++; });
  return { version, level, codewords, owners: owner.length, covered, worst: Math.max(...wrong), mends: Math.floor((eccLength - (version === 1 ? 1 : 0)) / 2) };
}

// Eighty symbols, each encoded three times: longer than a test's usual five seconds.
test.each(["Q", "H"] as const)("at %s, on every version from 1 to 40, no block loses more under the mark and its badge than its error correction mends", { timeout: 60_000 }, (ecc) => {
  for (let version = 1; version <= 40; version++) {
    const value = textOfVersion(version, ecc);
    const { unmount } = render(<QrCode value={value} ecc={ecc} mark={<svg />} showValue={false} />);
    const symbol = drawn(tile());
    const { hole } = markOf(tile(), symbol.side);
    unmount();
    const budget = errorBudget(value, ecc, hole);
    expect(budget.version).toBe(version);
    expect(budget.owners).toBe(budget.codewords);
    expect([...budget.covered].every((type) => type === 0 || type === 4), `version ${version}: the mark covers a function pattern`).toBe(true);
    // Within what it mends, with a third to spare (a smudge, a glare): the most any block loses is two thirds of it.
    expect(budget.worst, `version ${version} at ${budget.level}`).toBeLessThanOrEqual(Math.floor((budget.mends * 2) / 3));
  }
});

test("the budget is the symbol's own: a square three times as wide is more than the error correction mends", () => {
  const value = textOfVersion(16, "Q");
  const { unmount } = render(<QrCode value={value} ecc="Q" mark={<svg />} showValue={false} />);
  const symbol = drawn(tile());
  const { hole } = markOf(tile(), symbol.side);
  unmount();
  const wide = { from: hole.from - hole.span, span: hole.span * 3 };
  const budget = errorBudget(value, "Q", wide);
  expect(budget.worst).toBeGreaterThan(budget.mends);
});

test("a mark only at Q or H, and only when there is one", () => {
  // Nothing to draw (`cond && <Logo />`): no hole.
  const { unmount } = render(<QrCode value={PAIRING} ecc="H" mark={false} />);
  const plain = render(<QrCode value={PAIRING} ecc="H" />, { container: document.createElement("div") });
  expect(drawn(screen.getAllByRole("img")[0]).rows).toEqual(drawn(plain.getByRole("img")).rows);
  plain.unmount();
  unmount();

  // Got round the types, at L: no mark, and every module drawn.
  render(<QrCode value={PAIRING} {...({ ecc: "L", mark: <svg data-testid="logo" /> } as object)} />);
  expect(screen.queryByTestId("logo")).toBeNull();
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
