import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import decodeQR from "qr/decode.js";
import { QR_EYE_FRAMES, QR_EYE_PUPILS, QrCode, type QrTuning } from "@sidevoice/ui/primitives";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { canvas, flatten, rgb, soften } from "../test/svg-raster";
import { EYE_PRESETS, SCAN_WAYS, contrastOnWhite, sampleCode, type ScanWay } from "./qr-editor";
import { EYE_PRESET_READS, EYE_READS, EYE_READS_OUT_OF } from "./qr-eye-reads";

afterEach(cleanup);

/* The eye shapes (Primitives/QrCode › Eye shapes), read back by paulmillr's qr as the editor reads them — sharp at four
 * pixels a module, small at three, softened — on the editor's sample (a pairing code of 300 characters at Q, the brand's tile
 * as large as Q affords). jsdom draws nothing, so the tile is painted here (src/test/svg-raster: its paths, the gradient, the
 * mark's rectangles), in the stylesheet's colours (styles/components.css, held by test/qr-css.test.cjs) and the tuning's over
 * them. paulmillr's is the only decoder the web depends on; jsQR and ZXing-js are not (T49 read the same shapes with them
 * apart, on 11 real-length codes: qr-eye-reads.ts, shown on each card). What fails is pinned here as it is, not hidden: a
 * shape that starts or stops reading changes these. */

const VALUE = sampleCode(300);
/** The stylesheet's colours: the modules noche to berenjena, the eyes berenjena, the pupils the eyes'. */
const SHEET = { deep: "#2a1a40", edge: "#4a2f6b", eye: "#4a2f6b" };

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
  const picture = canvas(side * px, side * px, px);
  // The modules: the radial gradient, deep to its 0.3 stop, the edge's at its rim.
  const gradient = svg.querySelector("radialGradient")!;
  const [cx, cy, r] = ["cx", "cy", "r"].map((name) => Number(gradient.getAttribute(name)));
  const [from, to] = [rgb(deep), rgb(edge)];
  picture.fill(flatten(svg.querySelector(".ui-qr-modules")!.getAttribute("d")!), (x, y) => {
    const t = Math.min(Math.max((Math.hypot(x - cx, y - cy) / r - 0.3) / 0.7, 0), 1);
    return from.map((c, k) => c + (to[k] - c) * t);
  });
  picture.fill(flatten(svg.querySelector(".ui-qr-eyes")!.getAttribute("d")!), rgb(eye), "evenodd");
  picture.fill(flatten(svg.querySelector(".ui-qr-pupils")!.getAttribute("d")!), rgb(pupil));
  const accent = svg.querySelector(".ui-qr-accent");
  if (accent) picture.fill(flatten(accent.getAttribute("d")!), rgb(accent.getAttribute("fill")!), "evenodd");
  // The mark: the brand tile's rectangles, where QrCode put its box.
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark");
  if (box) {
    const at = (percent: string) => (parseFloat(percent) / 100) * side;
    const left = at(box.style.left), top = at(box.style.top), k = at(box.style.width) / 24;
    for (const rect of box.querySelectorAll("rect")) {
      const [x, y, w, h, rx] = ["x", "y", "width", "height", "rx"].map((name) => Number(rect.getAttribute(name) ?? 0) * k);
      const X = left + x, Y = top + y;
      picture.fill(flatten(`M${X + rx} ${Y}h${w - 2 * rx}a${rx} ${rx} 0 0 1 ${rx} ${rx}v${h - 2 * rx}a${rx} ${rx} 0 0 1 ${-rx} ${rx}h${2 * rx - w}a${rx} ${rx} 0 0 1 ${-rx} ${-rx}v${2 * rx - h}a${rx} ${rx} 0 0 1 ${rx} ${-rx}z`), rgb(rect.getAttribute("fill")!));
    }
  }
  return picture;
}

/** Whether paulmillr's qr reads the editor's sample back from QrCode drawn with `tuning`, each way. */
function reads(tuning: Partial<QrTuning>): Record<ScanWay, boolean> {
  const { unmount } = render(createElement(QrCode, { value: VALUE, ecc: "Q", mark: createElement(SidevoiceTile), tuning, showValue: false }));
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

// One frame a test (seven pupils, three ways each): a few seconds each, so no one test holds a worker for a minute.
test.each(QR_EYE_FRAMES)("a %s frame with each pupil, read back as the editor reads it: all of them read but the logo pupil", { timeout: 120_000 }, (eyeFrame) => {
  const measured: Record<string, string> = {}, expected: Record<string, string> = {};
  for (const eyePupil of QR_EYE_PUPILS) {
    measured[eyePupil] = marks(reads({ eyeFrame, eyePupil }));
    expected[eyePupil] = FAILS[eyePupil] ?? "+++";
  }
  expect(measured).toEqual(expected);
});

test("the eye presets in mustard: under 3:1 on the white, and paulmillr's qr still reads all but the logo pupils", { timeout: 60_000 }, () => {
  // Mustard is about 2.1:1 on the white: a module wants 4:1. paulmillr's qr binarizes as it likes and reads it; jsQR and
  // ZXing-js read mustard pupils on none of 11 real-length codes and mustard frames on next to none (T49, apart): the story
  // says so beside each.
  expect(contrastOnWhite("#e0a82e")!).toBeLessThan(3);
  expect(EYE_PRESETS.map(({ name, tuning }) => [name, marks(reads(tuning))]))
    .toEqual(EYE_PRESETS.map(({ name, tuning }) => [name, tuning.eyePupil === "logo" ? "---" : "+++"]));
});

test("the three decoders' record (qr-eye-reads.ts) has every frame × pupil and every preset, and paulmillr there read as here", () => {
  expect(Object.keys(EYE_READS).sort()).toEqual(QR_EYE_FRAMES.flatMap((frame) => QR_EYE_PUPILS.map((pupil) => `${frame} × ${pupil}`)).sort());
  expect(Object.keys(EYE_PRESET_READS)).toEqual(EYE_PRESETS.map(({ name }) => name));
  const all = [EYE_READS_OUT_OF, EYE_READS_OUT_OF, EYE_READS_OUT_OF];
  for (const [shape, { paulmillr }] of Object.entries(EYE_READS)) expect([shape, paulmillr]).toEqual([shape, shape.endsWith("× logo") ? [0, 0, 0] : all]);
  for (const { name, tuning } of EYE_PRESETS) expect([name, EYE_PRESET_READS[name].paulmillr]).toEqual([name, tuning.eyePupil === "logo" ? [0, 0, 0] : all]);
});
