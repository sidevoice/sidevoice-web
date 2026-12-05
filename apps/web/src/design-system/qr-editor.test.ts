import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import { QR_FINAL, QrCode } from "@sidevoice/ui/primitives";
import { QrCodeLab, qrMarkBudget } from "@sidevoice/ui/lab";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { contrastOnWhite, inTurn, sampleCode, tileSvg } from "./qr-editor";

afterEach(cleanup);

/* The QR editor's helpers (Primitives/QrCode › Editor). The product's look read by a real decoder: qr-final.test.ts. */

/** A pairing code as `npx sidevoice pair-device` prints it (322 characters: 81 modules at Q). */
const PAIRING = "SV1.eyJ2IjoxLCJmcCI6IlEydjduVzF4WWs4cFJ6M3NUYjZ1SGMwZExmNWdKbTlhRW80aVhxMnlWd04iLCJob3N0IjoiV29ya3N0YXRpb24iLCJ1cmxzIjpbImh0dHBzOi8vMTkyLjE2OC4xLjIwOjEwODI5IiwiaHR0cHM6Ly8xMDAuNjQuMC45OjEwODI5IiwiaHR0cDovLzEyNy4wLjAuMToxMDgyOSJdLCJzZWNyZXQiOiJjMlZqY21WMExXOXVaUzEwYVcxbExYQmhhWEpwYm1jdGMyVmpjbVYwIiwiZXhwIjoxNzY0NTkwMDAwfQ";

test("the tile as one standalone SVG: its colours spelt out, the mark's own drawing nested where the tile puts it", () => {
  render(createElement(QrCodeLab, { value: PAIRING, ecc: "Q", mark: createElement(SidevoiceTile), tuning: { gradient: true } }));
  const tile = screen.getByRole("img");
  const svg = tileSvg(tile, { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "#e0a82e" }, 4);
  expect(svg).not.toContain("var(");
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  const root = doc.documentElement;
  const side = Number(root.getAttribute("viewBox")!.split(" ")[2]);
  expect(side).toBe(81 + 2 * QR_FINAL.quietZone);
  expect(root.getAttribute("width")).toBe(String(side * 4));
  // White under it all; the modules in the gradient, its stops the colours given; the eyes filled.
  const fill = (element: Element) => (element.getAttribute("style") ?? "").replace(/\s/g, "");
  expect(root.firstElementChild!.getAttribute("fill")).toBe("#ffffff");
  expect([...doc.querySelectorAll("stop")].map(fill)).toEqual(["stop-color:#2a1a40;", "stop-color:#4a2f6b;"]);
  expect(fill(doc.querySelector(".ui-qr-eyes")!)).toBe("fill:#4a2f6b;");
  expect(fill(doc.querySelector(".ui-qr-pupils")!)).toBe("fill:#e0a82e;");
  // No pupils' colour of their own: the frames'.
  expect(fill(new DOMParser().parseFromString(tileSvg(tile, { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "" }, 4), "image/svg+xml")
    .querySelector(".ui-qr-pupils")!)).toBe("fill:#4a2f6b;");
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

test("the standalone SVG keeps an eye's own colour over the eyes'; the product's tile, its paths uncoloured, takes the modules' colour throughout", () => {
  render(createElement(QrCodeLab, { value: PAIRING, tuning: { eyeColours: { "top-right": { pupil: "#e0a82e" } } } }));
  const doc = new DOMParser().parseFromString(tileSvg(screen.getByRole("img"), { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "" }, 4), "image/svg+xml");
  const pupils = [...doc.querySelectorAll(".ui-qr-pupils")];
  expect(pupils.map((path) => (path.getAttribute("style") ?? "").replace(/\s/g, ""))).toEqual(["fill:#4a2f6b;", "fill:#e0a82e;", "fill:#4a2f6b;"]);
  cleanup();
  render(createElement(QrCode, { value: PAIRING, showValue: false }));
  const product = new DOMParser().parseFromString(tileSvg(screen.getByRole("img"), { deep: "#4a2f6b", edge: "#4a2f6b", eye: "#4a2f6b", pupil: "" }, 4), "image/svg+xml");
  expect(product.querySelector("g")!.getAttribute("fill")).toBe("#4a2f6b");
  expect(product.querySelector(".ui-qr-modules")!.parentElement!.tagName).toBe("g");
  expect(product.documentElement.outerHTML).not.toContain("var(");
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
