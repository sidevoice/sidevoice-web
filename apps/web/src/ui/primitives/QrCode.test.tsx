import { expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QR_FINAL, QrCode } from "./QrCode";
import { SOUND, SQUIRCLE, drawEye, nestedRadius } from "./qr-eyes";
import { QR_MARK_MAX_SHARE } from "./qr-symbol";
import { PAIRING, drawn, errorBudget, footprint, inEye, levelOf, markOf, nestedWrong, radiiOf, ringed, rowsOf, sweep, textOfVersion, tile, underRing } from "./qr.test-util";
import { encode } from "uqr";

/* The product's QR (T54, the operator's close): one look, nothing for a caller to choose. Measured here apart from the
 * drawing code (qr.test-util.tsx); the catalogue's editor, which draws the same symbol any other way, is QrCodeLab.test.tsx,
 * and a real decoder reads this look back in design-system/qr-final.test.ts. */

const Z = QR_FINAL.quietZone, CORNER = QR_FINAL.markCorner, GAP = QR_FINAL.markGap;
/** PAIRING at Q: 81 modules, 93 with the quiet zone. */
const MODULES = 81;

test("the closed settings: Q, rounded modules, squircle eyes round sound pupils a module wide, the mark's corners 15% in a smooth ring of two, six of quiet zone, the card nested", () => {
  expect(QR_FINAL).toEqual({ ecc: "Q", modules: "rounded", eyeFrame: "squircle", eyePupil: "sound", eyeRing: 2.5, eyeCentre: 1, eyeStroke: 1,
    markCorner: 0.15, markGap: 2, markEdge: "smooth", quietZone: 6, card: "nested" });
});

test("a pairing code draws the symbol uqr (qrcodegen) encodes for it at Q, rounded, each module once; only those wholly under the mark's white ring left out", () => {
  render(<QrCode value={PAIRING} />);
  const symbol = drawn(tile(), Z, "rounded");
  expect(symbol.modules).toBe(MODULES);
  expect(symbol.side).toBe(MODULES + 2 * Z);
  expect(levelOf(encode(PAIRING, { ecc: "Q", boostEcc: true, border: 0 }).data)).toBe("Q");
  const expected = rowsOf(PAIRING, "Q");
  const { side } = markOf(tile(), symbol.side, Z);
  const { wholly, partly } = underRing(MODULES, side, CORNER, GAP);
  let cut = 0;
  for (let y = 0; y < MODULES; y++) for (let x = 0; x < MODULES; x++) {
    if (inEye(MODULES, x, y)) continue;
    expect([x, y, symbol.rows[y][x]]).toEqual([x, y, expected[y][x] === "1" && !wholly(x, y) ? "1" : "0"]);
    if (!wholly(x, y) && partly(x, y) && expected[y][x] === "1") cut++;
  }
  // Some drawn only partly out of the ring, cut by it.
  expect(cut).toBeGreaterThan(0);
});

test("a short text is raised past Q where a higher level fits in the same size, as qrcodegen's encode_text does", () => {
  render(<QrCode value="SV1.eyJ2IjoxfQ" />);
  const symbol = drawn(tile(), Z, "rounded");
  // Too long for version 1 at Q (11 bytes); version 2 holds it at H.
  expect(symbol.modules).toBe(25);
  expect(levelOf(encode("SV1.eyJ2IjoxfQ", { ecc: "Q", boostEcc: true, border: 0 }).data)).toBe("H");
  // So small a symbol has no room for the mark in its ring of two: every module drawn.
  expect(tile().querySelector(".ui-qr-mark")).toBeNull();
  expect(symbol.rows).toEqual(rowsOf("SV1.eyJ2IjoxfQ", "Q"));
});

test("the eyes: a squircle frame a module wide round a sound pupil, as qr-eyes.ts draws them, at the three corners; their middle row and column read 1:1:3:1:1", () => {
  render(<QrCode value={PAIRING} />);
  const svg = tile().querySelector("svg")!;
  const at = [[0, 0], [MODULES - 7, 0], [0, MODULES - 7]];
  expect([...svg.querySelectorAll(".ui-qr-eyes")].map((path) => [path.getAttribute("d"), path.getAttribute("fill-rule")]))
    .toEqual(at.map(([x, y], eye) => [drawEye(SQUIRCLE, SOUND, eye, x + Z, y + Z, QR_FINAL, 1).frame, "evenodd"]));
  expect([...svg.querySelectorAll(".ui-qr-pupils")].map((path) => path.getAttribute("d"))).toEqual(at.map(([x, y], eye) => drawEye(SQUIRCLE, SOUND, eye, x + Z, y + Z, QR_FINAL, 1).pupil));
  // The squircle, its outside and its inside each a closed polygon of 72 points (no arc: not a circle's, not a pill's); three
  // round-ended bars for the pupil, the middle one full height.
  const frame = svg.querySelector(".ui-qr-eyes")!.getAttribute("d")!;
  expect(frame).not.toMatch(/a/);
  expect(frame.split("M").filter(Boolean).map((outline) => outline.split("L").length)).toEqual([72, 72]);
  expect(svg.querySelector(".ui-qr-pupils")!.getAttribute("d")!.split("M")).toHaveLength(4);
  expect(svg.querySelector(".ui-qr-accent")).toBeNull();
  cleanup();
  expect(footprint(<QrCode value={PAIRING} />, Z, MODULES)).toEqual([]);
});

test("one colour, the stylesheet's: nothing on the paths but the white ring's own white, no gradient, nothing sharp-edged", () => {
  render(<><QrCode value={PAIRING} /><QrCode value={PAIRING} /></>);
  for (const one of screen.getAllByRole("img")) {
    const svg = one.querySelector("svg")!;
    // The modules, the white ring, the three eyes; nothing else.
    expect([...svg.children].map((child) => child.getAttribute("class"))).toEqual(["ui-qr-modules", "ui-qr-badge", "ui-qr-eyes", "ui-qr-pupils", "ui-qr-eyes", "ui-qr-pupils", "ui-qr-eyes", "ui-qr-pupils"]);
    expect(svg.querySelectorAll("defs, radialGradient, linearGradient")).toHaveLength(0);
    for (const path of svg.querySelectorAll("path:not(.ui-qr-badge)")) {
      expect(path.getAttribute("fill")).toBeNull();
      expect(path.getAttribute("style")).toBeNull();
      expect(path.getAttribute("shape-rendering")).toBeNull();
    }
    expect(svg.querySelector(".ui-qr-badge")).toHaveAttribute("fill", "#ffffff");
    // No colour of its own on the tile either: the stylesheet's (test/qr-css.test.cjs).
    for (const name of ["--ui-qr-ink", "--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye", "--ui-qr-pupil"]) expect(one.style.getPropertyValue(name)).toBe("");
  }
});

test("six modules of quiet zone, and the tile's corners nested round what sits in each: the squircles' outer corner + the quiet zone, the data's square corner the quiet zone alone", () => {
  render(<QrCode value={PAIRING} />);
  const side = MODULES + 2 * Z;
  expect(tile().style.getPropertyValue("--ui-qr-zone")).toBe(`${(Z / side) * 100}%`);
  // The largest circle's quarter that holds the squircle's corner (|x|⁴ + |y|⁴ = 3.5⁴): some 1.9 modules.
  const squircle = SQUIRCLE.corner(0, QR_FINAL, 1);
  expect(squircle).toBeCloseTo(1.901, 3);
  expect(radiiOf(tile(), side)).toEqual([squircle, squircle, 0, squircle].map((inner) => Math.round(nestedRadius(inner, Z) * 1000) / 1000));
  // The white between the squircles and the tile's edge is the quiet zone everywhere, corners included, and no narrower.
  expect(nestedWrong(tile(), side, Z)).toEqual([]);
});

test("the mark: the brand's tile as it is, its corners 15% of its side, centred on an odd number of modules, in a smooth white ring two modules wide nested round it", () => {
  render(<QrCode value={PAIRING} />);
  const symbol = drawn(tile(), Z, "rounded");
  const { box, left, top, side } = markOf(tile(), symbol.side, Z);
  expect(box).toHaveAttribute("aria-hidden", "true");
  expect(Number.isInteger(side) && side % 2 === 1).toBe(true);
  expect(left).toBe((MODULES - side) / 2);
  expect(top).toBe(left);
  // The brand kit's file, filling its box: nothing drawn behind it or over it.
  expect(box.children).toHaveLength(1);
  // A berenjena square, lila bars, the fourth mustard; its corners the mark's (24 × 0.15).
  const logo = box.querySelector("svg")!;
  const [ground, ...bars] = [...logo.querySelectorAll("rect")];
  expect([ground.getAttribute("rx"), ground.getAttribute("width"), ground.getAttribute("fill")]).toEqual(["3.6", "24", "#4a2f6b"]);
  expect(bars.map((bar) => bar.getAttribute("fill"))).toEqual(["#c9b6ec", "#c9b6ec", "#c9b6ec", "#e0a82e", "#c9b6ec"]);
  // The ring: a rounded square, its corner the mark's + the gap, its side the mark's + the gap each side, centred.
  const d = tile().querySelector(".ui-qr-badge")!.getAttribute("d")!;
  const [, x, y, straight] = d.match(/^M([\d.]+) ([\d.]+)h([\d.]+)a([\d.]+) /)!.map(Number);
  const r = nestedRadius(side * CORNER, GAP), half = side / 2 + GAP;
  expect(Number(d.match(/a([\d.]+) /)![1])).toBeCloseTo(r, 3);
  expect(x).toBeCloseTo(Z + MODULES / 2 - half + r, 3);
  expect(y).toBeCloseTo(Z + MODULES / 2 - half, 3);
  expect(straight).toBeCloseTo(2 * half - 2 * r, 3);
});

test("the mark is as large as Q affords on real pairing codes, its ring within a third of the side or so, and a mark twice as wide is past what it mends", () => {
  render(<QrCode value={PAIRING} />);
  const symbol = drawn(tile(), Z, "rounded");
  const { side } = markOf(tile(), symbol.side, Z);
  expect(side + 2 * GAP).toBeLessThanOrEqual(QR_MARK_MAX_SHARE * MODULES);
  expect(side + 2 * GAP).toBeGreaterThan(MODULES * 0.2);
  const budget = errorBudget(PAIRING, "Q", ringed(MODULES, side, CORNER, GAP));
  expect(budget.fits).toBe(true);
  expect(errorBudget(PAIRING, "Q", ringed(MODULES, side + 2, CORNER, GAP)).fits && side + 2 + 2 * GAP <= QR_MARK_MAX_SHARE * MODULES).toBe(false);
  expect(errorBudget(PAIRING, "Q", ringed(MODULES, 2 * side + 1, CORNER, GAP)).worst).toBeGreaterThan(budget.mends);
});

test("a short code raised to H keeps its mark the same way: centred on an odd number of modules, one drawing, out of a screen reader's way, within what H mends", () => {
  // The shortest text of version 4 at Q fits at H in the same 33 modules, and uqr raises it.
  const value = textOfVersion(4, "Q");
  expect(levelOf(encode(value, { ecc: "Q", boostEcc: true, border: 0 }).data)).toBe("H");
  render(<QrCode value={value} showValue={false} />);
  const symbol = drawn(tile(), Z, "rounded");
  expect(symbol.modules).toBe(33);
  const { box, left, top, side } = markOf(tile(), symbol.side, Z);
  expect([box.getAttribute("aria-hidden"), box.children.length, side % 2, left, top]).toEqual(["true", 1, 1, (33 - side) / 2, (33 - side) / 2]);
  expect(errorBudget(value, "H", ringed(33, side, CORNER, GAP)).fits).toBe(true);
  expect(side + 2 + 2 * GAP > QR_MARK_MAX_SHARE * 33 || !errorBudget(value, "H", ringed(33, side + 2, CORNER, GAP)).fits).toBe(true);
});

// Every version at Q, ten to a test: each symbol encoded, searched and checked several times.
test.each([1, 11, 21, 31].map((from) => [from, from + 9] as const))("at Q, on versions %i to %i, the mark is as large as the error correction affords, and no larger", { timeout: 60_000 }, (from, to) => {
  sweep((value) => <QrCode value={value} showValue={false} />, "Q", from, to, CORNER, GAP, Z, QR_MARK_MAX_SHARE, 2);
});

test("the budget is the symbol's own: a mark twice as wide is more than the error correction mends", () => {
  const value = textOfVersion(16, "Q");
  render(<QrCode value={value} showValue={false} />);
  const symbol = drawn(tile(), Z, "rounded");
  const { side } = markOf(tile(), symbol.side, Z);
  const budget = errorBudget(value, "Q", ringed(symbol.modules, side * 2 + 1, CORNER, GAP));
  expect(budget.worst).toBeGreaterThan(budget.mends);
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
  // The smallest code: 25 modules, 37 with the quiet zone. 192 by default, 5 pixels a module; 148, 4.
  const { rerender } = render(<QrCode value="SV1.eyJ2IjoxfQ" />);
  expect(sizeOf()).toBe(`${37 * 5}px`);
  rerender(<QrCode value="SV1.eyJ2IjoxfQ" size={148} />);
  expect(sizeOf()).toBe(`${37 * 4}px`);
  // A pairing code: 93 modules. 192 is 3 a module; asked smaller, it stays at 3; larger, it rounds.
  rerender(<QrCode value={PAIRING} />);
  expect(sizeOf()).toBe(`${93 * 3}px`);
  rerender(<QrCode value={PAIRING} size={96} />);
  expect(sizeOf()).toBe(`${93 * 3}px`);
  rerender(<QrCode value={PAIRING} size={372} />);
  expect(sizeOf()).toBe(`${93 * 4}px`);
});

test("no text, nothing drawn", () => {
  const { container } = render(<QrCode value="" />);
  expect(container).toBeEmptyDOMElement();
});

test("a text too long for a QR code at Q draws no symbol, and the text still serves", () => {
  const long = "x".repeat(2000);
  render(<QrCode value={long} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(document.querySelector(".ui-qr .ui-snippet code")?.textContent).toBe(long);
});
