import { expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { encode } from "uqr";
import { QR_FINAL, QrCode } from "../primitives/QrCode";
import { QR_ACCENT, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_FINAL_TUNING, QR_MARK_MAX_SHARE, QR_MODULE_SHAPES, QrCodeLab, QrEyeSwatch, nestedRadius, qrLayout, qrMarkBudget } from "./QrCodeLab";
import { SidevoiceTile } from "../icons/Icons";
import { PAIRING, darkAt, drawn, eyesOf, footprint, inEye, markOf, nestedWrong, radiiOf, ringed, sha256, sweep, tile, underRing } from "../primitives/qr.test-util";

/* The catalogue's QR editor (QrCodeLab: Primitives/QrCode › Editor and › Eye shapes) draws the product's symbol any other
 * way. Unset, it draws exactly what QrCode does; each part set, the same modules still, the shapes within the finder's
 * modules, the budget held. */

/* The symbol is the connector's (`pair-device` draws its terminal QR with qrcodegen 1.8, `QrCode::encode_text(code,
 * QrCodeEcc::Low)`): the references below are that crate's output for these codes, each module 1 for dark, rows joined by
 * commas. A different encoder fails here. They were made with a few lines of Rust against `qrcodegen = "=1.8.0"`: for each
 * code, `QrCode::encode_text(code, QrCodeEcc::Low)`, then each row's `get_module(x, y)` as 1 or 0. */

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
const Z = QR_FINAL.quietZone;

test("unset, it draws exactly what QrCode draws: the same modules, white ring, eyes, mark box and corners", () => {
  for (const value of [PAIRING, PAIRING.slice(0, 215), PAIRING + PAIRING.slice(4, 100)]) {
    render(<><QrCode value={value} showValue={false} /><QrCodeLab value={value} ecc="Q" mark={<SidevoiceTile corner={QR_FINAL.markCorner} />} /></>);
    const [product, lab] = screen.getAllByRole("img");
    const paths = (one: Element) => [...one.querySelectorAll("svg path")].map((path) => [path.getAttribute("class"), path.getAttribute("d"), path.getAttribute("fill-rule")]);
    expect(paths(lab)).toEqual(paths(product));
    expect(lab.querySelector("svg")!.getAttribute("viewBox")).toBe(product.querySelector("svg")!.getAttribute("viewBox"));
    for (const name of ["--ui-qr-size", "--ui-qr-zone", "--ui-qr-radius"]) expect((lab as HTMLElement).style.getPropertyValue(name)).toBe((product as HTMLElement).style.getPropertyValue(name));
    expect(lab.querySelector(".ui-qr-mark")!.outerHTML).toBe(product.querySelector(".ui-qr-mark")!.outerHTML);
    // In the product's colours: each part the stylesheet's ink, one colour, no gradient.
    expect(lab.querySelector("defs")).toBeNull();
    expect((lab as HTMLElement).style.getPropertyValue("--ui-qr-deep")).toBe("var(--ui-qr-ink)");
    cleanup();
  }
  expect(QR_FINAL_TUNING).toMatchObject({ ...Object.fromEntries(Object.entries(QR_FINAL).filter(([name]) => name !== "ecc")), gradient: false });
});

test.each(QR_MODULE_SHAPES)("at L, %s modules draw exactly the connector's modules: each once, none more", (modules) => {
  render(<QrCodeLab value={PAIRING} tuning={{ modules }} />);
  expect(tile()).toHaveAttribute("data-modules", modules);
  const symbol = drawn(tile(), Z);
  expect(symbol.modules).toBe(PAIRING_SYMBOL.modules);
  expect(sha256(symbol.rows)).toBe(PAIRING_SYMBOL.sha256);
  // Square modules land on whole pixels and stay sharp; rounded ones and dots are curves, antialiased.
  expect(tile().querySelector(".ui-qr-modules")!.getAttribute("shape-rendering")).toBe(modules === "square" ? "crispEdges" : null);
});

test("the error correction is raised where it fits in the same size, as qrcodegen's encode_text does", () => {
  render(<QrCodeLab value={SMALL} />);
  expect(drawn(tile(), Z).rows).toEqual(SMALL_SYMBOL);
});

test("tuned: the quiet zone, the rounded eyes' radii, and the colours over the product's", () => {
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ quietZone: 1, eyeFrame: "rounded", eyePupil: "rounded", eyeRing: 3.5, eyeCentre: 1.5 }} />);
  const symbol = drawn(tile(), 1);
  expect(symbol.side).toBe(PAIRING_SYMBOL.modules + 2);
  expect(sha256(symbol.rows)).toBe(PAIRING_SYMBOL.sha256);
  expect(tile().style.getPropertyValue("--ui-qr-zone")).toBe(`${(1 / symbol.side) * 100}%`);
  // The eyes' ring round (3.5, its inside 2.5) and their centre a dot (1.5): the first eye's three radii.
  const radii = (selector: string) => [...tile().querySelector(selector)!.getAttribute("d")!.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r));
  expect([radii(".ui-qr-eyes")[0], radii(".ui-qr-eyes")[4], radii(".ui-qr-pupils")[0]]).toEqual([3.5, 2.5, 1.5]);
  // No colours of its own: the stylesheet's ink for each part, the pupils the frames'.
  rerender(<QrCodeLab value={PAIRING} />);
  const vars = () => ["--ui-qr-deep", "--ui-qr-edge", "--ui-qr-eye", "--ui-qr-pupil"].map((name) => tile().style.getPropertyValue(name));
  expect(vars()).toEqual(["var(--ui-qr-ink)", "var(--ui-qr-deep)", "var(--ui-qr-ink)", "var(--ui-qr-eye)"]);
  rerender(<QrCodeLab value={PAIRING} tuning={{ gradient: true, centre: "#1b1d24", edge: "#4a2f6b", eye: "#2a1a40", pupil: "#e0a82e" }} />);
  expect(vars()).toEqual(["#1b1d24", "#4a2f6b", "#2a1a40", "#e0a82e"]);
  // No gradient: the centre's colour at the edge too.
  rerender(<QrCodeLab value={PAIRING} tuning={{ gradient: false, edge: "#4a2f6b" }} />);
  expect(tile().style.getPropertyValue("--ui-qr-edge")).toBe("var(--ui-qr-deep)");
});

test("with the gradient, the modules are filled by the tile's own, its id this tile's alone; without, the centre's colour", () => {
  render(<><QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ gradient: true }} /><QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ gradient: true }} /></>);
  const [one, two] = screen.getAllByRole("img").map((each) => each.querySelector("svg")!);
  for (const svg of [one, two]) {
    const fill = svg.querySelector(".ui-qr-modules")!.getAttribute("fill")!;
    const id = fill.match(/^url\(#([\w-]+)\)$/)![1];
    expect(svg.querySelector(`radialGradient#${id}`)).not.toBeNull();
  }
  expect(one.querySelector("radialGradient")!.id).not.toBe(two.querySelector("radialGradient")!.id);
  expect([...one.querySelectorAll("radialGradient stop")].map((stop) => (stop as HTMLElement).style.stopColor)).toEqual(["var(--ui-qr-deep)", "var(--ui-qr-edge)"]);
  cleanup();
  render(<QrCodeLab value={PAIRING} />);
  expect(tile().querySelector("radialGradient")).toBeNull();
  expect((tile().querySelector(".ui-qr-modules") as SVGElement).style.fill).toBe("var(--ui-qr-deep)");
});

/* The finder patterns' shapes (T49): every shape within the finder's modules. */

test.each(QR_EYE_FRAMES.flatMap((frame) => QR_EYE_PUPILS.map((pupil) => [frame, pupil] as const)))("a %s frame round a %s pupil stays within the finder's modules, and its middle row and column read 1:1:3:1:1 (the logo pupil's row apart)", (eyeFrame, eyePupil) => {
  expect(footprint(<QrCodeLab value={PAIRING} tuning={{ eyeFrame, eyePupil }} />, Z, PAIRING_SYMBOL.modules, 1, eyePupil === "logo")).toEqual([]);
});

test.each(QR_EYE_FRAMES.flatMap((frame) => [0.6, 1.4].map((stroke) => [frame, stroke] as const)))("a %s frame with a ring %s modules wide keeps its 7 modules and its pupil, the ring that wide and the light the rest", (eyeFrame, eyeStroke) => {
  expect(footprint(<QrCodeLab value={PAIRING} tuning={{ eyeFrame, eyePupil: "rounded", eyeStroke }} />, Z, PAIRING_SYMBOL.modules, eyeStroke)).toEqual([]);
});

test("the logo pupil's row is broken by light wider than a reader closes: why no decoder finds it (Eye shapes)", () => {
  render(<QrCodeLab value={PAIRING} tuning={{ eyePupil: "logo" }} />);
  const [eye] = eyesOf(tile().querySelector("svg")!, Z, PAIRING_SYMBOL.modules);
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
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "square", eyePupil: "square" }} />);
  const rendering = () => [".ui-qr-eyes", ".ui-qr-pupils"].map((selector) => tile().querySelector(selector)!.getAttribute("shape-rendering"));
  expect(rendering()).toEqual(["crispEdges", "crispEdges"]);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "circle", eyePupil: "square" }} />);
  expect(rendering()).toEqual([null, "crispEdges"]);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "square", eyePupil: "logo" }} />);
  expect(rendering()).toEqual(["crispEdges", null]);
});

test.each([1.2, 1.4])("a dotted ring %s modules wide: its dots overlap and stay dark where they do (filled nonzero, every other frame even-odd)", (eyeStroke) => {
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "dotted", eyeStroke }} />);
  const [eye] = eyesOf(tile().querySelector("svg")!, Z, PAIRING_SYMBOL.modules);
  expect(eye.rule).toBe("nonzero");
  // Midway between the first two dots of the top side, on the ring's middle line: where they overlap.
  const step = (7 - eyeStroke) / 6, [x0, y0] = eye.corner;
  expect(darkAt(eye, x0 + eyeStroke / 2 + step / 2, y0 + eyeStroke / 2)).toBe(true);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "double" }} />);
  expect([...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("fill-rule"))).toEqual(["evenodd", "evenodd", "evenodd"]);
});

test("a drop's sharp corner faces the symbol's centre, per eye; a shield's point too (down for the top eyes, up for the bottom one)", () => {
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "drop" }} />);
  const outsides = () => [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => [...path.getAttribute("d")!.split("M")[1].matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  // Each outside's corners as a path goes round: top-right, bottom-right, bottom-left, top-left.
  expect(outsides()).toEqual([[3.5, 0, 3.5, 3.5], [3.5, 3.5, 0, 3.5], [0, 3.5, 3.5, 3.5]]);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "shield" }} />);
  const starts = [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("d")!.match(/^M([\d.]+) ([\d.]+)/)!.slice(1).map(Number));
  // Each starts on its flat side, a module in from its outer edge: the top for the top eyes, the bottom for the bottom one.
  const far = Z + PAIRING_SYMBOL.modules - 7;
  expect(starts).toEqual([[Z + 1, Z], [far + 1, Z], [Z + 1, far + 7]]);
  for (const eye of [0, 1, 2] as const) expect(qrLayout(PAIRING, "L", { eyeFrame: "shield" })!.eyes[eye]).toBe(1);
});

test("a mark with no corner and no white ring still loses what is under it: the budget no wider than with a hair of either", () => {
  const none = qrMarkBudget(PAIRING, "Q", { markCorner: 0, markGap: 0 })!, hair = qrMarkBudget(PAIRING, "Q", { markCorner: 0.01, markGap: 0 })!;
  expect(none.largest).toBeLessThanOrEqual(hair.largest + 2);
  expect(none.largest).toBeLessThan(81 / 2);
});

test("a leaf points at the symbol's centre and away from it: sharp at the eye's outer corner and the one facing the centre", () => {
  render(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "leaf", eyePupil: "leaf" }} />);
  const d = [...tile().querySelectorAll(".ui-qr-eyes")].map((path) => path.getAttribute("d")).join("");
  // Each rectangle's four corners' radii, top-right, bottom-right, bottom-left, top-left (the order a path goes round).
  const radii = d.split("M").slice(1).map((shape) => [...shape.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  expect(radii).toEqual([[3.5, 0, 3.5, 0], [2.5, 0, 2.5, 0], [0, 3.5, 0, 3.5], [0, 2.5, 0, 2.5], [0, 3.5, 0, 3.5], [0, 2.5, 0, 2.5]]);
  const pupils = [...tile().querySelectorAll(".ui-qr-pupils")].map((path) => path.getAttribute("d")).join("").split("M").slice(1).map((shape) => [...shape.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)));
  expect(pupils).toEqual([[1.5, 0, 1.5, 0], [0, 1.5, 0, 1.5], [0, 1.5, 0, 1.5]]);
});

test("one eye's frame or pupil in a colour of its own; the logo pupil's fourth bar in the accent, the tile's own mustard; neither in the product's", () => {
  expect(QR_ACCENT).toBe("#e0a82e");
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ eyePupil: "logo" }} />);
  const svg = () => tile().querySelector("svg")!;
  const shapes = (selector: string) => [...svg().querySelectorAll(selector)].map((path) => path.getAttribute("d")).join("").split("M").length - 1;
  // Five bars an eye: four in the pupils' colour, the fourth in the accent.
  expect([shapes(".ui-qr-pupils"), shapes(".ui-qr-accent")]).toEqual([12, 3]);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyePupil: "logo", accent: "" }} />);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyePupil: "logo", accent: "#123456" }} />);
  expect(svg().querySelector(".ui-qr-accent")).toHaveAttribute("fill", "#123456");
  // One pupil mustard, one eye's frame and pupil their own: on those paths alone, the rest the eyes' and the pupils'.
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeColours: { "top-right": { pupil: "#e0a82e" }, "bottom-left": { frame: "#1b1d24", pupil: "#2a1a40" } } }} />);
  const fills = (selector: string) => [...svg().querySelectorAll<SVGElement>(selector)].map((path) => path.style.fill);
  expect(fills(".ui-qr-eyes")).toEqual(["var(--ui-qr-eye)", "var(--ui-qr-eye)", "#1b1d24"]);
  expect(fills(".ui-qr-pupils")).toEqual(["var(--ui-qr-pupil)", "#e0a82e", "#2a1a40"]);
  expect(svg().querySelector(".ui-qr-accent")).toBeNull();
  rerender(<QrCodeLab value={PAIRING} ecc="Q" mark={<SidevoiceTile />} />);
  expect(svg().querySelector(".ui-qr-accent")).toBeNull();
  expect(fills(".ui-qr-eyes").concat(fills(".ui-qr-pupils"))).toEqual([...Array(3).fill("var(--ui-qr-eye)"), ...Array(3).fill("var(--ui-qr-pupil)")]);
});

test("the card: nested (the product's), each corner concentric with what sits in it, the quiet zone away; or the quiet zone's", () => {
  expect(nestedRadius(2, 4)).toBe(6);
  expect(nestedRadius(2, 4, 0.5)).toBe(6.5);
  const { rerender } = render(<QrCodeLab value={PAIRING} tuning={{ card: "zone" }} />);
  expect(tile().style.getPropertyValue("--ui-qr-radius")).toBe("");
  // A circle's corner (3.5) at the eyes' three, the data's square one at the bottom right: each + the quiet zone.
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "circle", quietZone: 6 }} />);
  expect(radiiOf(tile(), PAIRING_SYMBOL.modules + 12)).toEqual([9.5, 9.5, 6, 9.5]);
  // Rounded eyes (eyeRing), and a leaf's sharp outer corner: the quiet zone alone.
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "rounded", eyeRing: 2.5, quietZone: 8 }} />);
  expect(radiiOf(tile(), PAIRING_SYMBOL.modules + 16)).toEqual([10.5, 10.5, 8, 10.5]);
  rerender(<QrCodeLab value={PAIRING} tuning={{ eyeFrame: "leaf", quietZone: 4 }} />);
  expect(radiiOf(tile(), PAIRING_SYMBOL.modules + 8)).toEqual([4, 4, 4, 4]);
  // Where a frame has no circle's quarter at its corner, the largest that still holds its outline (the next test measures it).
  expect(qrLayout(PAIRING, "L", { eyeFrame: "squircle" })!.eyes[0]).toBeGreaterThan(1.8);
  expect(qrLayout(PAIRING, "L", { eyeFrame: "pill" })!.eyes[0]).toBeCloseTo(2.25, 3);
  expect([qrLayout(PAIRING, "L", { eyeFrame: "cut" })!.eyes[0], qrLayout(PAIRING, "L", { eyeFrame: "notched" })!.eyes[0]].map((r) => Math.round(r * 1000) / 1000)).toEqual([1.6, 1.4]);
  expect(qrLayout(PAIRING, "L", { eyeFrame: "circle", quietZone: 6 })!.tile).toEqual([9.5, 9.5, 6, 9.5]);
});

test.each(QR_EYE_FRAMES.flatMap((frame) => [[frame, 1, 8], [frame, 0.6, 4], [frame, 1.4, 1]] as const))("the nested card round a %s frame (ring %s, quiet zone %s) is never nearer it than the quiet zone, and touches it", (eyeFrame, eyeStroke, quietZone) => {
  render(<QrCodeLab value={PAIRING} tuning={{ eyeFrame, eyeStroke, quietZone, card: "nested" }} />);
  expect(nestedWrong(tile(), PAIRING_SYMBOL.modules + 2 * quietZone, quietZone)).toEqual([]);
});

test("the smooth white ring nested round the mark (its corner + markGap) over the modules it cuts, only those wholly under it left out; the modules edge leaves out every one it touches", () => {
  const gap = 3, corner = 0.25;
  const { rerender } = render(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markEdge: "smooth", markGap: gap, markCorner: corner }} />);
  const layout = qrLayout(PAIRING, "Q", { markEdge: "smooth", markGap: gap, markCorner: corner })!;
  const { side: mark } = layout.mark!;
  const svg = tile().querySelector("svg")!;
  expect(svg.querySelector(".ui-qr-badge")).toHaveAttribute("fill", "#ffffff");
  expect(Number(svg.querySelector(".ui-qr-badge")!.getAttribute("d")!.match(/a([\d.]+) /)![1])).toBeCloseTo(nestedRadius(mark * corner, gap), 3);
  expect(layout.mark!.ring).toBeCloseTo(nestedRadius(mark * corner, gap), 6);
  const modules = layout.modules, { data } = encode(PAIRING, { ecc: "Q", boostEcc: true, border: 0 });
  const { wholly } = underRing(modules, mark, corner, gap);
  const rows = drawn(tile(), Z).rows;
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) if (!inEye(modules, x, y)) expect([x, y, rows[y][x]]).toEqual([x, y, data[y][x] && !wholly(x, y) ? "1" : "0"]);
  // Whole modules: no ring drawn, every module within the gap of the mark left out.
  rerender(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markEdge: "modules", markGap: gap, markCorner: corner }} />);
  expect(tile().querySelector(".ui-qr-badge")).toBeNull();
  const lost = ringed(modules, mark, corner, gap), whole = drawn(tile(), Z).rows;
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules; x++) if (!inEye(modules, x, y)) expect([x, y, whole[y][x]]).toEqual([x, y, data[y][x] && !lost(x, y) ? "1" : "0"]);
});

test("the editor's guides: none unless asked; asked, over the tile in its units, each corner's own quarter and the tile's nested round it, and the mark's", () => {
  const { rerender } = render(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ eyeFrame: "circle" }} />);
  const guides = () => [...tile().children].filter((child) => child.tagName.toLowerCase() === "svg").slice(1);
  expect(guides()).toEqual([]);
  rerender(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ eyeFrame: "circle" }} guides />);
  const [overlay] = guides();
  const layout = qrLayout(PAIRING, "Q", { eyeFrame: "circle" })!;
  expect(overlay.getAttribute("viewBox")).toBe(`0 0 ${layout.side} ${layout.side}`);
  const [inner, outer] = [...overlay.querySelectorAll("path")].map((path) => [...path.getAttribute("d")!.matchAll(/A([\d.]+) /g)].map(([, r]) => Number(r)));
  // The eyes' three quarters (3.5), the data corner's dot (no arc), the mark's four; round them the tile's and the ring's.
  expect(inner).toEqual([3.5, 3.5, 3.5, ...Array(4).fill(Math.round(layout.mark!.corner * 1000) / 1000)]);
  expect(outer).toEqual([...layout.tile.map((r) => Math.round(r * 1000) / 1000), ...Array(4).fill(Math.round(layout.mark!.ring * 1000) / 1000)]);
});

test("an eye alone (Eye shapes' swatch): the frame and pupil drawn for it, in the parts' colours and the eye's own", () => {
  const { container } = render(<QrEyeSwatch tuning={{ eyeFrame: "leaf", eyePupil: "logo", eye: "#2a1a40", eyeColours: { "top-right": { pupil: "#e0a82e" } } }} eye="top-right" size={40} />);
  const swatch = container.querySelector(".ui-qr-tile") as HTMLElement;
  expect(swatch.style.getPropertyValue("--ui-qr-size")).toBe("40px");
  expect(swatch.style.getPropertyValue("--ui-qr-eye")).toBe("#2a1a40");
  // The top-right leaf: sharp at its top-right and bottom-left.
  expect([...swatch.querySelector(".ui-qr-eyes")!.getAttribute("d")!.matchAll(/a([\d.]+) /g)].map(([, r]) => Number(r)).slice(0, 4)).toEqual([0, 3.5, 0, 3.5]);
  expect((swatch.querySelector(".ui-qr-pupils") as SVGElement).style.fill).toBe("#e0a82e");
  expect(swatch.querySelector(".ui-qr-accent")).toHaveAttribute("fill", QR_ACCENT);
});

test("a mark of the share asked, odd and centred, even past the budget, which says so; its corner and ring followed", () => {
  for (const [share, within] of [[0.2, true], [0.45, false]] as const) {
    const { unmount } = render(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markShare: share }} />);
    const symbol = drawn(tile(), Z);
    const { side, left } = markOf(tile(), symbol.side, Z);
    unmount();
    expect(side % 2).toBe(1);
    expect(Math.abs(side - share * symbol.modules)).toBeLessThanOrEqual(1);
    expect(left).toBe((symbol.modules - side) / 2);
    const budget = qrMarkBudget(PAIRING, "Q", { markShare: share })!;
    expect([budget.side, budget.fits, budget.modules]).toEqual([side, within, symbol.modules]);
    // The widest the error correction affords: the product's mark, here within its share of the side.
    expect(budget.largest).toBe(qrMarkBudget(PAIRING, "Q")!.side);
  }
  // A round mark, two modules of white round it, whole modules left out: those the mark's ring takes, measured apart.
  const { unmount } = render(<QrCodeLab value={PAIRING} ecc="Q" tuning={{ markEdge: "modules" }} />);
  const plain = drawn(tile(), Z);
  unmount();
  render(<QrCodeLab value={PAIRING} ecc="Q" mark={<svg />} tuning={{ markShare: 0.2, markCorner: 0.5, markGap: 2, markEdge: "modules" }} />);
  const symbol = drawn(tile(), Z);
  const { side } = markOf(tile(), symbol.side, Z);
  const under = ringed(symbol.modules, side, 0.5, 2);
  symbol.rows.forEach((row, y) => [...row].forEach((module, x) => expect(module).toBe(under(x, y) ? "0" : plain.rows[y][x])));
  // Round: a module the square mark's ring would take, at its corner, kept.
  const corner = (symbol.modules - side) / 2 - 1;
  expect(ringed(symbol.modules, side, 0.25, 2)(corner, corner) && !under(corner, corner)).toBe(true);
  expect(qrMarkBudget(PAIRING, "L")).toMatchObject({ side: 0, largest: 0 });
});

test("a higher error correction takes more modules for the same text", () => {
  const { unmount } = render(<QrCodeLab value={PAIRING} ecc="L" />);
  const low = drawn(tile(), Z).modules;
  unmount();
  render(<QrCodeLab value={PAIRING} ecc="H" />);
  expect(drawn(tile(), Z).modules).toBeGreaterThan(low);
});

test("a mark only at Q or H, and only when there is one", () => {
  // Nothing to draw (`cond && <Logo />`): no ring, no box.
  const { unmount } = render(<QrCodeLab value={PAIRING} ecc="H" mark={false} />);
  const plain = render(<QrCodeLab value={PAIRING} ecc="H" />, { container: document.createElement("div") });
  expect(drawn(screen.getAllByRole("img")[0], Z).rows).toEqual(drawn(plain.getByRole("img"), Z).rows);
  expect(document.querySelector(".ui-qr-mark")).toBeNull();
  plain.unmount();
  unmount();

  // Got round the types, at L: no mark, and every module drawn.
  render(<QrCodeLab value={PAIRING} {...({ ecc: "L", mark: <svg data-testid="logo" /> } as object)} />);
  expect(screen.queryByTestId("logo")).toBeNull();
  expect(tile().querySelector(".ui-qr-mark")).toBeNull();
  expect(sha256(drawn(tile(), Z).rows)).toBe(PAIRING_SYMBOL.sha256);
});

// At H too (the editor's level control), with the product's mark, ten versions to a test.
test.each([1, 11, 21, 31].map((from) => [from, from + 9] as const))("at H, on versions %i to %i, the mark is as large as the error correction affords, and no larger", { timeout: 60_000 }, (from, to) => {
  sweep((value) => <QrCodeLab value={value} ecc="H" mark={<svg />} />, "H", from, to, QR_FINAL.markCorner, QR_FINAL.markGap, Z, QR_MARK_MAX_SHARE, 2);
});
