import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { QR_QUIET_ZONE, QrCode } from "./QrCode";

/* The symbol is the connector's (`pair-device` draws its terminal QR with qrcodegen 1.8, `QrCode::encode_text(code,
 * QrCodeEcc::Low)`): the references below are that crate's output for these codes, each module 1 for dark, rows joined by
 * commas. A different encoder, or a different error correction by default, fails here. */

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

test("the size is the tile's side in pixels, 192 by default", () => {
  const { container, rerender } = render(<QrCode value={SMALL} />);
  const root = container.querySelector<HTMLElement>(".ui-qr")!;
  expect(root.style.getPropertyValue("--ui-qr-size")).toBe("192px");
  rerender(<QrCode value={SMALL} size={128} />);
  expect(root.style.getPropertyValue("--ui-qr-size")).toBe("128px");
});

test("a centre mark only at Q or H, over modules left white for it", () => {
  const { unmount } = render(<QrCode value={PAIRING} ecc="H" mark={<svg data-testid="logo" />} />);
  expect(screen.getByTestId("logo").closest(".ui-qr-mark")).toHaveAttribute("aria-hidden", "true");
  const { modules, rows } = drawn(tile());
  // The middle module and its neighbours are white under the mark, whatever the symbol has there.
  const middle = (modules - 1) / 2;
  for (const dy of [-1, 0, 1]) expect(rows[middle + dy].slice(middle - 1, middle + 2)).toBe("000");
  unmount();

  // Got round the types, at L: no mark, and every module drawn.
  render(<QrCode value={PAIRING} {...({ ecc: "L", mark: <svg data-testid="logo" /> } as object)} />);
  expect(screen.queryByTestId("logo")).toBeNull();
  expect(sha256(drawn(tile()).rows)).toBe(PAIRING_SYMBOL.sha256);
});

test("a text too long for any QR code draws no symbol, and the text still serves", () => {
  const long = "x".repeat(3000);
  render(<QrCode value={long} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(document.querySelector(".ui-qr .ui-snippet code")?.textContent).toBe(long);
});
