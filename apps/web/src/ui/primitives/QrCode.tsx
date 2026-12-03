import { Fragment, useMemo } from "react";
import { Snippet } from "./Snippet";
import { SOUND, SQUIRCLE } from "./qr-eyes";
import { QrTile, drawSymbol, encoded, roundedRun, widestMark, type QrDrawing } from "./qr-symbol";
import { SidevoiceTile } from "../icons/Icons";
import { cn } from "../lib/cn";
import { uiText } from "../text";

/* A text as a QR code, for a phone's camera (a machine's pairing code, `SV1.…`), and the same text under it to copy, so
 * nobody needs a camera to use it. One look, the operator's (closed 2026-12-02, T54), with nothing for a caller to choose:
 *  - error correction Q (raised to H where that fits in the same size): the lowest level with room for the logo; a pairing
 *    code takes some 70 to 95 modules at it;
 *  - the modules rounded: each row's runs joined, a corner round where neither of its two sides has a module next to it, so a
 *    lone module is a dot and a run ends round;
 *  - the three finder patterns ("eyes") a squircle frame, a module wide, round a sound pupil (three level bars) — qr-eyes.ts
 *    (the frame a squircle since 2026-12-03, operator, for cohesion; T54 closed it on a pill). Read back on 7 real-length
 *    codes (T55, the tests' painter, sharp/small/soft): paulmillr's qr 7/7/7 (the pill's too), zxing 5/5/5 (the pill's too),
 *    jsQR 3/7/7 where the pill read 5/7/7 — weaker sharp in jsQR alone;
 *  - all of it in berenjena, the brand's (11:1 on the white), one colour: the stylesheet's (styles/components.css), fixed in
 *    every theme (a camera reads dark on light, so the tile stays white);
 *  - the brand's tile (SidevoiceTile, the brand kit's file) in the centre, its corners 15% of its side, as large as Q affords
 *    (qr-symbol.tsx: the budget), in a white ring two modules wide whose corners are nested round the tile's (its corner + the
 *    gap) and whose edge is smooth: the modules wholly under it left out, those it only cuts drawn under it;
 *  - six modules of white round the symbol, the tile's corners nested round what sits in each, the quiet zone away: the
 *    eyes' outer corners at three, the data's square corner at the fourth (so the white is as wide at the corners as along
 *    the sides).
 * An SVG in module units, its side a whole number of pixels per module (never fewer than three): every module as wide as
 * the next, sharp at any size; narrower only in a container narrower than it. A text too long for a QR code at Q draws no
 * symbol: the text under it still serves.
 *
 * QR_FINAL spells the look in the terms of the catalogue's QR editor, which draws the same symbol any other way and starts
 * from it; this file imports nothing of the editor, which stays out of the app. */

/** The product's look, as the editor's settings spell it (the operator's Copy settings, 2026-12-02): what QrCode draws. Every colour the stylesheet's berenjena (no gradient: from berenjena to berenjena is none). The
 *  rounded frame's and pupil's radii (eyeRing, eyeCentre) are his, unread by a squircle round a sound pupil. */
export const QR_FINAL = {
  ecc: "Q", modules: "rounded", eyeFrame: "squircle", eyePupil: "sound", eyeRing: 2.5, eyeCentre: 1, eyeStroke: 1,
  markCorner: 0.15, markGap: 2, markEdge: "smooth", quietZone: 6, card: "nested",
} as const;

/** QR_FINAL with its shapes. */
const DRAWING: QrDrawing = {
  run: roundedRun, frame: SQUIRCLE, pupil: SOUND, parts: QR_FINAL, stroke: QR_FINAL.eyeStroke, quietZone: QR_FINAL.quietZone,
  markCorner: QR_FINAL.markCorner, markGap: QR_FINAL.markGap, markEdge: QR_FINAL.markEdge, card: QR_FINAL.card,
};

export type QrCodeProps = {
  /** What the symbol says: a pairing code, an address. */
  value: string;
  /** About how wide the tile is, in CSS pixels (192 by default): rounded to a whole number of pixels per module, never
   *  fewer than three, so a pairing code of some 320 characters (93 modules with the quiet zone) comes out at 279. It never
   *  grows past its container. */
  size?: number;
  /** Its name for a screen reader; "QR code" by default. */
  label?: string;
  /** The text under the symbol, with its copy button (true by default). Off only where the same text, and a way to copy
   *  it, is right next to it already. */
  showValue?: boolean;
  /** The copy button's name, saying what it copies ("Copy code"); "Copy" by default. */
  copyLabel?: string;
  className?: string;
};

export function QrCode({ value, size = 192, label, showValue = true, copyLabel, className }: QrCodeProps) {
  const symbol = useMemo(() => {
    const encoding = encoded(value, QR_FINAL.ecc);
    return encoding && drawSymbol(encoding, DRAWING, widestMark(encoding, QR_FINAL.markCorner, QR_FINAL.markGap));
  }, [value]);
  // No text, nothing at all.
  if (!value) return null;
  return (
    <div className={cn("ui-qr", className)}>
      {symbol && <QrTile symbol={symbol} size={size} label={label ?? uiText("ui.qrCode")} mark={<SidevoiceTile corner={QR_FINAL.markCorner} />}>
        <path className="ui-qr-modules" d={symbol.path} />
        {/* The mark's white ring, over the modules it cuts. */}
        {symbol.badge && <path className="ui-qr-badge" d={symbol.badge} fill="#ffffff" />}
        {symbol.eyes.map(({ frame, rule, pupil }, eye) => <Fragment key={eye}>
          <path className="ui-qr-eyes" d={frame} fillRule={rule} />
          <path className="ui-qr-pupils" d={pupil} />
        </Fragment>)}
      </QrTile>}
      {showValue && <Snippet text={value} label={copyLabel} />}
    </div>
  );
}
