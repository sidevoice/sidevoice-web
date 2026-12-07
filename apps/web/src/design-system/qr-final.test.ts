import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import { encode } from "uqr";
import decodeQR from "qr/decode.js";
import { QR_FINAL, QrCode } from "@sidevoice/ui/primitives";
import { QrCodeLab, qrMarkBudget } from "@sidevoice/ui/lab";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { paintTile, soften } from "../test/svg-raster";
import { sampleCode } from "./qr-editor";

afterEach(cleanup);

/* The product's QR (QrCode, T54: rounded modules, squircle eyes — T55; a pill until 2026-12-03 — round sound pupils,
 * berenjena, the brand's tile as large as Q affords in a smooth white ring) read back by a real decoder, paulmillr's qr (the
 * only one the web depends on: a dev dependency, never in the app), on real-length pairing codes, as the catalogue's editor
 * reads a tile: sharp at four pixels a module, small at three (the least QrCode draws), softened (to half and back, as a
 * camera's frame blurs it). jsdom draws nothing, so the tile is painted from its paths (src/test/svg-raster's paintTile),
 * the logo too, in its own colours. And the same look with a logo twice as wide (the catalogue's QrCodeLab, the product's
 * parts with the mark's side asked) does not read: the budget is what keeps it readable, not luck. */

/** The stylesheet's ink (styles/components.css' --ui-qr-ink, held by test/qr-css.test.cjs): the product's one colour. */
const INK = "#4a2f6b";

/** A pairing code as `npx sidevoice pair-device` prints it: `SV1.` and the payload, base64url, its length following the
 *  addresses the machine gives (one some 250 characters, three some 320, four with a tailnet name some 390). */
function pairingCode(host: string, addresses: number) {
  const urls = ["https://192.168.1.20:10829", "https://100.64.0.9:10829", "http://127.0.0.1:10829", "https://workstation.tailnet-1234.ts.net:10829"].slice(0, addresses);
  const payload = { v: 1, fp: "Q2v7nW1xYk8pRz3sTb6uHc0dLf5gJm9aEo4iXq2yVwN", host, urls, secret: "c2VjcmV0LW9uZS10aW1lLXBhaXJpbmctc2VjcmV0", exp: 1764590000 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Real pairing codes (one address, three, four), and the editor's sample codes at both ends of the lengths T48 measured
 *  (215 and 413 characters: the shortest and the longest a machine gives). */
const CODES = [pairingCode("MacBook", 1), pairingCode("Workstation", 3), pairingCode("Workstation", 4), sampleCode(215), sampleCode(413)];

/** Whether paulmillr's qr reads `value` back from the tile on the page, each way. */
function reads(value: string) {
  const tile = screen.getByRole("img");
  const read = (image: { width: number; height: number; data: Uint8ClampedArray }) => {
    try { return decodeQR(image) === value; } catch { return false; }
  };
  return { sharp: read(paintTile(tile, 4, INK)), small: read(paintTile(tile, 3, INK)), soft: read(soften(paintTile(tile, 4, INK))) };
}

test.each(CODES.map((code) => [code.length, code] as const))("the product's QR for a pairing code of %i characters reads through its logo, sharp, small and softened; with a logo twice as wide it does not", { timeout: 120_000 }, (_, code) => {
  render(createElement(QrCode, { value: code, showValue: false }));
  const tile = screen.getByRole("img"), box = tile.querySelector<HTMLElement>(".ui-qr-mark")!;
  expect(box.querySelector("svg rect")?.getAttribute("fill")).toBe("#4a2f6b");
  // The logo as the product drew it: its box's width, in modules (the tile's side less the quiet zone each side).
  const tileSide = Number(tile.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[2]);
  const drawnSide = Math.round((parseFloat(box.style.width) / 100) * tileSide * 1000) / 1000;
  const { side, modules, level, fits } = qrMarkBudget(code, "Q")!;
  expect([level, fits, drawnSide, modules]).toEqual(["Q", true, side, tileSide - 2 * QR_FINAL.quietZone]);
  // A logo of some size: past a fifth of the symbol, ring and all.
  expect(side + 2 * QR_FINAL.markGap).toBeGreaterThan(modules * 0.2);
  expect(reads(code)).toEqual({ sharp: true, small: true, soft: true });
  cleanup();

  // Twice as wide (2 × side + 1, still odd and centred), the modules wholly under its white ring left out: past what Q mends.
  const share = (2 * side + 1) / modules;
  expect(qrMarkBudget(code, "Q", { markShare: share })).toMatchObject({ side: 2 * side + 1, fits: false });
  render(createElement(QrCodeLab, { value: code, ecc: "Q", mark: createElement(SidevoiceTile, { corner: QR_FINAL.markCorner }), tuning: { markShare: share } }));
  expect(reads(code)).toEqual({ sharp: false, small: false, soft: false });
});

/** The symbol for `value` at `ecc` as pixels a reader takes (RGBA, four modules of white round it, `px` a module): every
 *  module within the product's white ring of a mark `side` modules wide left white, and the mark itself — its square,
 *  corners and all — dark, the worst a camera may make of it. Measured here, apart from the drawing's own geometry. */
function picture(value: string, ecc: "Q" | "H", side: number, px = 4) {
  const { data } = encode(value, { ecc, boostEcc: true, border: 0 });
  const modules = data.length, zone = 4, width = (modules + 2 * zone) * px;
  const c = modules / 2, r = side * QR_FINAL.markCorner, straight = side / 2 - r;
  const near = (low: number, high: number) => (low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high)));
  const distance = (x: number, y: number) => Math.hypot(Math.max(near(x - c, x + 1 - c) - straight, 0), Math.max(near(y - c, y + 1 - c) - straight, 0)) - r;
  const inSquare = (x: number, y: number) => side > 0 && Math.abs(x + 0.5 - c) < side / 2 && Math.abs(y + 0.5 - c) < side / 2;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) {
    const dark = inSquare(x, y) || (!(side > 0 && distance(x, y) < QR_FINAL.markGap - 1e-9) && data[y][x]);
    if (!dark) continue;
    for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
      const at = (((y + zone) * px + dy) * width + (x + zone) * px + dx) * 4;
      pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
    }
  }
  return { width, height: width, data: pixels };
}
const decoded = (image: ReturnType<typeof picture>) => {
  try { return decodeQR(image); } catch { return null; }
};

const PAIRING = pairingCode("Workstation", 3);

test.each(["Q", "H"] as const)("at %s, the worst a camera may make of the mark (all of it dark, the ring white) still reads at the size drawn, and not twice as wide", (ecc) => {
  const { side, fits } = qrMarkBudget(PAIRING, ecc)!;
  expect(side).toBeGreaterThan(15);
  expect(fits).toBe(true);
  expect(decoded(picture(PAIRING, ecc, 0))).toBe(PAIRING);
  expect(decoded(picture(PAIRING, ecc, side))).toBe(PAIRING);
  expect(decoded(picture(PAIRING, ecc, 2 * side + 1))).not.toBe(PAIRING);
});
