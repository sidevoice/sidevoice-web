import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import decodeQR from "qr/decode.js";
import { QR_EYE_FRAMES, QR_EYE_PUPILS, QrCode, type QrTuning } from "@sidevoice/ui/primitives";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { canvas, flatten, rgb, soften } from "../test/svg-raster";
import { EYE_PRESETS, OPERATOR_BASE, SCAN_WAYS, STROKE_SAMPLES, contrastOnWhite, sampleCode, type ScanWay } from "./qr-editor";
import { EYE_PRESET_READS, EYE_READS, EYE_READS_OUT_OF, EYE_STROKE_READS } from "./qr-eye-reads";

afterEach(cleanup);

/* The eye shapes (Primitives/QrCode › Eye shapes), read back by paulmillr's qr as the editor reads them — sharp at four
 * pixels a module, small at three, softened — on the editor's sample (a pairing code of 300 characters at Q, the brand's tile
 * as large as Q affords), over the operator's base (OPERATOR_BASE: eight modules of quiet zone, three of white round the
 * mark, its edge smooth). jsdom draws nothing, so the tile is painted here (src/test/svg-raster: its paths, the gradient, the
 * mark's rectangles), in the stylesheet's colours (styles/components.css, held by test/qr-css.test.cjs) and the tuning's over
 * them. paulmillr's is the only decoder the web depends on; jsQR and ZXing-js are not (T49 read the same shapes with them
 * apart, on 11 real-length codes: qr-eye-reads.ts, shown on each card). What fails is pinned here as it is, not hidden: a
 * shape that starts or stops reading changes these. */

const VALUE = sampleCode(300);
/** The stylesheet's colours: the modules noche to berenjena, the eyes berenjena, the pupils the eyes'. */
const SHEET = { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b" };

/** The modules, the mark's white ring and the mark, painted once for every eye drawn round them (the same sample, the same
 *  base): by what they are, and the pixels a module. */
const under = new Map<string, Uint8ClampedArray>();

/** The tile QrCode drew, painted `px` pixels a module (RGBA, white round it). */
function paint(tile: Element, px: number) {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const style = (tile as HTMLElement).style;
  const own = (name: string) => style.getPropertyValue(name).trim();
  const deep = own("--ui-qr-deep") || SHEET.deep;
  const edgeSet = own("--ui-qr-edge");
  const edge = edgeSet === "var(--ui-qr-deep)" ? deep : edgeSet || SHEET.edge;
  const eye = own("--ui-qr-eye") || SHEET.eye, pupil = own("--ui-qr-pupil") || eye;
  // An eye's own colour, a style on its path: as jsdom spells it back (rgb()), or as given.
  const colourOf = (path: Element, otherwise: string) => {
    const fill = (path as SVGElement).style.fill;
    const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(fill);
    return channels ? channels.slice(1).map(Number) : rgb(fill || otherwise);
  };
  const picture = canvas(side * px, side * px, px);
  const gradient = svg.querySelector("radialGradient")!;
  const modules = svg.querySelector(".ui-qr-modules")!.getAttribute("d")!, ring = svg.querySelector(".ui-qr-badge"), box = tile.querySelector<HTMLElement>(".ui-qr-mark");
  const key = JSON.stringify([px, side, deep, edge, modules, ring?.getAttribute("d"), box?.getAttribute("style"), box?.innerHTML, ["cx", "cy", "r"].map((name) => gradient.getAttribute(name))]);
  const ready = under.get(key);
  if (ready) picture.data.set(ready);
  else { paintUnder(); under.set(key, picture.data.slice()); }
  for (const path of svg.querySelectorAll(".ui-qr-eyes")) picture.fill(flatten(path.getAttribute("d")!), colourOf(path, eye), path.getAttribute("fill-rule") === "nonzero" ? "nonzero" : "evenodd");
  for (const path of svg.querySelectorAll(".ui-qr-pupils")) picture.fill(flatten(path.getAttribute("d")!), colourOf(path, pupil));
  const accent = svg.querySelector(".ui-qr-accent");
  if (accent) picture.fill(flatten(accent.getAttribute("d")!), rgb(accent.getAttribute("fill")!), "evenodd");
  return picture;

  /** What the eyes are drawn round (none of it under them): the modules, the mark's white ring, the mark. */
  function paintUnder() {
  // The modules: the radial gradient, deep to its 0.3 stop, the edge's at its rim.
  const [cx, cy, r] = ["cx", "cy", "r"].map((name) => Number(gradient.getAttribute(name)));
  const [from, to] = [rgb(deep), rgb(edge)];
  picture.fill(flatten(modules), (x, y) => {
    const t = Math.min(Math.max((Math.hypot(x - cx, y - cy) / r - 0.3) / 0.7, 0), 1);
    return from.map((c, k) => c + (to[k] - c) * t);
  });
  // The mark's white ring, its smooth edge, over the modules it cuts.
  if (ring) picture.fill(flatten(ring.getAttribute("d")!), rgb(ring.getAttribute("fill")!));
  // The mark: the brand tile's rectangles, where QrCode put its box.
  if (box) {
    const at = (percent: string) => (parseFloat(percent) / 100) * side;
    const left = at(box.style.left), top = at(box.style.top), k = at(box.style.width) / 24;
    for (const rect of box.querySelectorAll("rect")) {
      const [x, y, w, h, rx] = ["x", "y", "width", "height", "rx"].map((name) => Number(rect.getAttribute(name) ?? 0) * k);
      const X = left + x, Y = top + y;
      picture.fill(flatten(`M${X + rx} ${Y}h${w - 2 * rx}a${rx} ${rx} 0 0 1 ${rx} ${rx}v${h - 2 * rx}a${rx} ${rx} 0 0 1 ${-rx} ${rx}h${2 * rx - w}a${rx} ${rx} 0 0 1 ${-rx} ${-rx}v${2 * rx - h}a${rx} ${rx} 0 0 1 ${rx} ${-rx}z`), rgb(rect.getAttribute("fill")!));
    }
  }
  }
}

/** Whether paulmillr's qr reads the editor's sample back from QrCode drawn with `tuning`, each way. */
function reads(tuning: Partial<QrTuning>): Record<ScanWay, boolean> {
  const { unmount } = render(createElement(QrCode, { value: VALUE, ecc: "Q", mark: createElement(SidevoiceTile, { corner: OPERATOR_BASE.markCorner }), tuning: { ...OPERATOR_BASE, ...tuning }, showValue: false }));
  const tile = screen.getByRole("img");
  const read = (image: { width: number; height: number; data: Uint8ClampedArray }) => {
    try { return decodeQR(image) === VALUE; } catch { return false; }
  };
  const result = { sharp: read(paint(tile, 4)), small: read(paint(tile, 3)), soft: read(soften(paint(tile, 4))) };
  unmount();
  return result;
}
const marks = (result: Record<ScanWay, boolean>) => SCAN_WAYS.map((way) => (result[way] ? "+" : "-")).join("");

/** What fails (+ reads, - fails; sharp, small, soft): the logo pupil, every way, with every frame. Its bars are the tile's
 *  own, and the two short ones at its sides leave the 3×3 mostly light: the pupil a reader looks for is not there (bolder
 *  bars, or all of them berenjena, read no better: T49). Every other pupil reads with every frame. */
const FAILS: Partial<Record<string, string>> = { logo: "---" };
/** Where a frame changes that: round the double ring and the dotted one, the logo pupil reads softened (the blur fills the
 *  light between its bars), not sharp or small. */
const FAILS_WITH: Partial<Record<string, string>> = { "double × logo": "--+", "dotted × logo": "--+" };

// One frame a test (every pupil, three ways each): a few seconds each, so no one test holds a worker for a minute.
test.each(QR_EYE_FRAMES)("a %s frame with each pupil, read back as the editor reads it: all of them read but the logo pupil", { timeout: 120_000 }, (eyeFrame) => {
  const measured: Record<string, string> = {}, expected: Record<string, string> = {};
  for (const eyePupil of QR_EYE_PUPILS) {
    measured[eyePupil] = marks(reads({ eyeFrame, eyePupil }));
    expected[eyePupil] = FAILS_WITH[`${eyeFrame} × ${eyePupil}`] ?? FAILS[eyePupil] ?? "+++";
  }
  expect(measured).toEqual(expected);
});

/** What paulmillr's qr read of each mustard preset (EYE_PRESETS' order) and each ring width (STROKE_SAMPLES'), sharp, small,
 *  soft. */
const PRESET_READS: readonly string[] = ["+++", "+++", "+++", "+++", "---", "+++", "+++"];
// A ring off the standard module costs the sharp and the softened reads here (the light round the pupil no longer a
// module): only the small one holds, and the heavy circle loses that too.
const STROKE_READS: readonly string[] = ["-+-", "-+-", "-+-", "---", "-+-", "-+-"];

test("the eye presets in mustard: under 3:1 on the white, read back as they read (paulmillr is lenient: the story says what the stricter readers make of them)", { timeout: 60_000 }, () => {
  expect(contrastOnWhite("#e0a82e")!).toBeLessThan(3);
  expect(EYE_PRESETS.map(({ name, tuning }) => [name, marks(reads(tuning))])).toEqual(EYE_PRESETS.map(({ name }, i) => [name, PRESET_READS[i]]));
});

test("rings thinner and heavier than a module, read back as they read", { timeout: 60_000 }, () => {
  expect(STROKE_SAMPLES.map(({ name, tuning }) => [name, marks(reads(tuning))])).toEqual(STROKE_SAMPLES.map(({ name }, i) => [name, STROKE_READS[i]]));
});

test("the three decoders' record (qr-eye-reads.ts) has every frame × pupil, preset and ring width, and none of them read the logo pupil sharp or small, as here", () => {
  expect(Object.keys(EYE_READS).sort()).toEqual(QR_EYE_FRAMES.flatMap((frame) => QR_EYE_PUPILS.map((pupil) => `${frame} × ${pupil}`)).sort());
  expect(Object.keys(EYE_PRESET_READS)).toEqual(EYE_PRESETS.map(({ name }) => name));
  expect(Object.keys(EYE_STROKE_READS)).toEqual(STROKE_SAMPLES.map(({ name }) => name));
  for (const [shape, decoders] of Object.entries(EYE_READS)) {
    for (const counts of Object.values(decoders)) for (const n of counts) expect(n).toBeLessThanOrEqual(EYE_READS_OUT_OF);
    if (shape.endsWith("× logo")) expect([shape, Object.values(decoders).map(([sharp, small]) => sharp + small)]).toEqual([shape, [0, 0, 0]]);
  }
});
