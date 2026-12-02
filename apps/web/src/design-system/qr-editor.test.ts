import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import { encode } from "uqr";
import decodeQR from "qr/decode.js";
import { QR_MARK_CORNER, QR_MARK_GAP, QrCode, qrMarkBudget } from "@sidevoice/ui/primitives";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { contrastOnWhite, inTurn, sampleCode, tileSvg } from "./qr-editor";

afterEach(cleanup);

/* The QR editor's helpers (Primitives/QrCode › Editor), and the claim the mark's size rests on, read by a real decoder. */

/** A pairing code as `npx sidevoice pair-device` prints it (322 characters: 81 modules at Q). */
const PAIRING = "SV1.eyJ2IjoxLCJmcCI6IlEydjduVzF4WWs4cFJ6M3NUYjZ1SGMwZExmNWdKbTlhRW80aVhxMnlWd04iLCJob3N0IjoiV29ya3N0YXRpb24iLCJ1cmxzIjpbImh0dHBzOi8vMTkyLjE2OC4xLjIwOjEwODI5IiwiaHR0cHM6Ly8xMDAuNjQuMC45OjEwODI5IiwiaHR0cDovLzEyNy4wLjAuMToxMDgyOSJdLCJzZWNyZXQiOiJjMlZqY21WMExXOXVaUzEwYVcxbExYQmhhWEpwYm1jdGMyVmpjbVYwIiwiZXhwIjoxNzY0NTkwMDAwfQ";

/** The symbol for `value` at `ecc` as pixels a reader takes (RGBA, four modules of white round it, `px` a module): every
 *  module within QR_MARK_GAP of a mark `side` modules wide left white, and the mark itself — its square, corners and all —
 *  dark, the worst a camera may make of it. Measured here, apart from QrCode's own geometry. */
function picture(value: string, ecc: "Q" | "H", side: number, px = 4) {
  const { data } = encode(value, { ecc, boostEcc: true, border: 0 });
  const modules = data.length, zone = 4, width = (modules + 2 * zone) * px;
  const c = modules / 2, r = side * QR_MARK_CORNER, straight = side / 2 - r;
  const near = (low: number, high: number) => (low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high)));
  const distance = (x: number, y: number) => Math.hypot(Math.max(near(x - c, x + 1 - c) - straight, 0), Math.max(near(y - c, y + 1 - c) - straight, 0)) - r;
  const inSquare = (x: number, y: number) => side > 0 && Math.abs(x + 0.5 - c) < side / 2 && Math.abs(y + 0.5 - c) < side / 2;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) {
    const dark = inSquare(x, y) || (!(side > 0 && distance(x, y) < QR_MARK_GAP) && data[y][x]);
    if (!dark) continue;
    for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
      const at = (((y + zone) * px + dy) * width + (x + zone) * px + dx) * 4;
      pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
    }
  }
  return { width, height: width, data: pixels };
}
const reads = (image: ReturnType<typeof picture>) => {
  try { return decodeQR(image); } catch { return null; }
};

test.each(["Q", "H"] as const)("at %s, a real decoder reads the code through the mark as large as QrCode draws it, and not through one twice as wide", (ecc) => {
  const { side, fits } = qrMarkBudget(PAIRING, ecc)!;
  expect(side).toBeGreaterThan(15);
  expect(fits).toBe(true);
  expect(reads(picture(PAIRING, ecc, 0))).toBe(PAIRING);
  expect(reads(picture(PAIRING, ecc, side))).toBe(PAIRING);
  expect(reads(picture(PAIRING, ecc, 2 * side + 1))).not.toBe(PAIRING);
});

test("the tile as one standalone SVG: its colours spelt out, the mark's own drawing nested where the tile puts it", () => {
  render(createElement(QrCode, { value: PAIRING, ecc: "Q", mark: createElement(SidevoiceTile), showValue: false }));
  const tile = screen.getByRole("img");
  const svg = tileSvg(tile, { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "#e0a82e" }, 4);
  expect(svg).not.toContain("var(");
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  const root = doc.documentElement;
  const side = Number(root.getAttribute("viewBox")!.split(" ")[2]);
  expect(side).toBe(81 + 8);
  expect(root.getAttribute("width")).toBe(String(side * 4));
  // White under it all; the modules in the gradient, its stops the colours given; the eyes filled.
  expect(root.firstElementChild!.getAttribute("fill")).toBe("#ffffff");
  expect([...doc.querySelectorAll("stop")].map((stop) => stop.getAttribute("style")!.replace(/\s/g, ""))).toEqual(["stop-color:#2a1a40;", "stop-color:#4a2f6b;"]);
  expect(doc.querySelector(".ui-qr-eyes")!.getAttribute("fill")).toBe("#4a2f6b");
  expect(doc.querySelector(".ui-qr-pupils")!.getAttribute("fill")).toBe("#e0a82e");
  // No pupils' colour of their own: the frames'.
  expect(new DOMParser().parseFromString(tileSvg(tile, { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "" }, 4), "image/svg+xml")
    .querySelector(".ui-qr-pupils")!.getAttribute("fill")).toBe("#4a2f6b");
  // The mark: the brand's tile, at the box QrCode gives it, in the symbol's units.
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  const mark = root.querySelector("svg")!;
  const units = (percent: string) => (parseFloat(percent) / 100) * side;
  expect(Number(mark.getAttribute("x"))).toBeCloseTo(units(box.style.left), 6);
  expect(Number(mark.getAttribute("y"))).toBeCloseTo(units(box.style.top), 6);
  expect(Number(mark.getAttribute("width"))).toBeCloseTo(units(box.style.width), 6);
  expect(Number(mark.getAttribute("width"))).toBeCloseTo(qrMarkBudget(PAIRING, "Q")!.side, 6);
  expect(mark.getAttribute("height")).toBe(mark.getAttribute("width"));
  expect(mark.querySelector("rect")!.getAttribute("fill")).toBe("#4a2f6b");
});

test("the standalone SVG keeps an eye's own colour over the eyes' (its style wins over the fill spelt in)", () => {
  render(createElement(QrCode, { value: PAIRING, tuning: { eyeColours: { "top-right": { pupil: "#e0a82e" } } }, showValue: false }));
  const doc = new DOMParser().parseFromString(tileSvg(screen.getByRole("img"), { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "" }, 4), "image/svg+xml");
  const pupils = [...doc.querySelectorAll(".ui-qr-pupils")];
  expect(pupils.map((path) => path.getAttribute("fill"))).toEqual(["#4a2f6b", "#4a2f6b", "#4a2f6b"]);
  expect(pupils.map((path) => /fill:\s*(#e0a82e|rgb\(224, 168, 46\))/.test(path.getAttribute("style") ?? ""))).toEqual([false, true, false]);
});

test("contrast on the white, for a hex, rgb() and a translucent colour; none for what it cannot measure", () => {
  expect(contrastOnWhite("#4a2f6b")).toBeCloseTo(11.0, 1);
  expect(contrastOnWhite("#2a1a40")).toBeCloseTo(15.9, 1);
  expect(contrastOnWhite("rgb(74, 47, 107)")).toBeCloseTo(contrastOnWhite("#4a2f6b")!, 6);
  expect(contrastOnWhite("#e0a82e")!).toBeLessThan(4);
  // Half see-through: lighter on the white than the colour itself.
  expect(contrastOnWhite("#4a2f6b80")!).toBeLessThan(contrastOnWhite("#4a2f6b")! / 2);
  expect(contrastOnWhite("rgba(74, 47, 107, 0.5)")).toBeCloseTo(contrastOnWhite("#4a2f6b80")!, 1);
  expect(contrastOnWhite("hsl(270 40% 30%)")).toBeNull();
});

test("jobs in turn: each after the last has settled, a failed or a stuck one holding up none after it", async () => {
  const order: string[] = [];
  const later = (name: string, ms: number) => () => new Promise<string>((resolve) => setTimeout(() => { order.push(name); resolve(name); }, ms));
  const results = await Promise.allSettled([
    inTurn(later("slow", 30)),
    inTurn(() => Promise.reject(new Error("broken"))),
    inTurn(() => new Promise<string>(() => {}), 20),
    inTurn(later("fast", 1)),
  ]);
  expect(order).toEqual(["slow", "fast"]);
  expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "rejected", "fulfilled"]);
});

test("a sample pairing code: the length asked, SV1. and base64url, the same each time", () => {
  for (const length of [20, 215, 415]) {
    const code = sampleCode(length);
    expect(code).toHaveLength(length);
    expect(code).toMatch(/^SV1\.[A-Za-z0-9_-]+$/);
    expect(sampleCode(length)).toBe(code);
  }
  expect(sampleCode(300).startsWith(sampleCode(200))).toBe(true);
});
