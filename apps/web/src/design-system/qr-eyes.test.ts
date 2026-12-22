import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, test } from "vitest";
import decodeQR from "qr/decode.js";
import { QR_EYE_FRAMES, QR_EYE_PUPILS, QrCodeLab, type QrTuning } from "@sidevoice/ui/lab";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { paintTile, soften } from "../test/svg-raster";
import { EYE_PRESETS, OPERATOR_BASE, SCAN_WAYS, STROKE_SAMPLES, contrastOnWhite, sampleCode, type ScanWay } from "./qr-editor";
import { EYE_PRESET_READS, EYE_READS, EYE_READS_OUT_OF, EYE_STROKE_READS } from "./qr-eye-reads";

afterEach(cleanup);

/* The eye shapes (Primitives/QrCode › Eye shapes), read back by paulmillr's qr as the editor reads them — sharp at four
 * pixels a module, small at three, softened — on the editor's sample (a pairing code of 300 characters at Q, the brand's tile
 * as large as Q affords), over the operator's base (OPERATOR_BASE: eight modules of quiet zone, three of white round the
 * mark, its edge smooth), drawn by QrCodeLab. jsdom draws nothing, so the tile is painted here (src/test/svg-raster's
 * paintTile: its paths, the gradient, the mark's rectangles), in the base's colours. paulmillr's is the only decoder the web
 * depends on; jsQR and ZXing-js are not (T49 read the same shapes with them apart, on 7 real-length codes: qr-eye-reads.ts,
 * shown on each card). What fails is pinned here as it is, not hidden: a
 * shape that starts or stops reading changes these. */

const VALUE = sampleCode(300);
/** The stylesheet's ink (styles/components.css' --ui-qr-ink: the violet's deep step, held by test/qr-css.test.cjs): what no part of the
 *  base sets. */
const INK = "#4c319c";

/** Whether paulmillr's qr reads the editor's sample back from QrCodeLab drawn with `tuning` over the base, each way. */
function reads(tuning: Partial<QrTuning>): Record<ScanWay, boolean> {
  const { unmount } = render(createElement(QrCodeLab, { value: VALUE, ecc: "Q", mark: createElement(SidevoiceTile, { corner: OPERATOR_BASE.markCorner }), tuning: { ...OPERATOR_BASE, ...tuning } }));
  const tile = screen.getByRole("img");
  const read = (image: { width: number; height: number; data: Uint8ClampedArray }) => {
    try { return decodeQR(image) === VALUE; } catch { return false; }
  };
  const result = { sharp: read(paintTile(tile, 4, INK)), small: read(paintTile(tile, 3, INK)), soft: read(soften(paintTile(tile, 4, INK))) };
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
