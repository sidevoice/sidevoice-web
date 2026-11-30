import { expect, test } from "vitest";
import jsQR from "jsqr";
import { render, screen } from "@testing-library/react";
import { PairingQr, qrLayout } from "./pairing-qr";

/** The QR as a reader sees it: the modules, the logo's plate over them, dark on light, with the quiet zone. */
function raster(code: string, scale = 6) {
  const { total, modules, plate } = qrLayout(code);
  const px = total * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  const paint = (x: number, y: number, w: number, h: number, v: number) => {
    for (let j = y * scale; j < (y + h) * scale; j++) for (let i = x * scale; i < (x + w) * scale; i++) {
      const o = (j * px + i) * 4; data[o] = data[o + 1] = data[o + 2] = v; data[o + 3] = 255;
    }
  };
  modules.forEach((row, y) => row.forEach((on, x) => on && paint(x + 4, y + 4, 1, 1, 0)));
  paint(plate.x, plate.y, plate.side, plate.side, 255);
  // The mark's bars on the plate (the middle bar at least), as dark as the modules.
  paint(plate.x + Math.floor(plate.side / 2), plate.y, 1, plate.side, 0);
  return { data, px };
}

test.each(["SV1.8F42-K7QD", "SV1." + "eyJ1cmxzIjpbImh0dHA6Ly8xOTIuMTY4LjEuMjA6MTA4MjkiXSwiY29kZSI6IjEyMzQ1NiJ9".repeat(2)])(
  "the QR with the logo in its centre still decodes to the pairing code (%#)", (code) => {
    const { data, px } = raster(code);
    expect(jsQR(data, px, px)?.data).toBe(code);
  });

test("the logo hides a small part of the code, under what error correction H can lose", () => {
  const { size, plate } = qrLayout("SV1.8F42-K7QD");
  expect((plate.side * plate.side) / (size * size)).toBeLessThan(0.1);
});

test("the QR is an image with a name, drawn from the code", () => {
  render(<PairingQr code="SV1.8F42-K7QD" />);
  expect(screen.getByRole("img", { name: "QR code with the pairing code" })).toBeInTheDocument();
});
