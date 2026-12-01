import { useMemo, type CSSProperties, type ReactNode } from "react";
import { encode } from "uqr";
import { Snippet } from "./Snippet";
import { cn } from "../lib/cn";
import { uiText } from "../text";

/* A text as a QR code, for a phone's camera (a machine's pairing code, `SV1.…`), and the same text under it to copy, so
 * nobody needs a camera to use it. The symbol is the connector's own: uqr is Project Nayuki's qrcodegen, the encoder
 * `pair-device` prints its terminal QR with, so a code draws the same symbol in both (error correction L by default,
 * raised where it fits in the same size, as qrcodegen's encode_text does).
 *
 * Ink modules on a white tile, whatever the theme: a camera reads dark on light, and many readers read nothing else; the
 * brand's colours never go on the modules (too little contrast). Four modules of white around the symbol (the quiet zone
 * the standard asks for), the card's hairline around the tile, its radius no wider than the quiet zone (so it rounds
 * only white, never a row of the symbol). An SVG in module units, `crispEdges`, its side a whole number of pixels per
 * module (never fewer than three): every module as wide as the next, sharp at any size; narrower only in a container
 * narrower than it.
 *
 * A mark in the centre (a logo) leaves the modules under it white, and only error correction brings their data back: so
 * only at Q or H, and small, and never over the format modules (version 1 at H keeps it three modules wide). It sits on a
 * white badge, rounded, with a hairline and a soft shadow, half a module inside that square, so its edge never touches a
 * module; the brand's mark on it keeps the brand's colours (berenjena and mostaza, as the favicon has them) in every theme,
 * as the tile keeps its white. Whatever the badge draws counts as lost — a camera may read the logo's bars as dark — so
 * the tests hold every codeword with a module under it as wrong, and every block within what its error correction mends,
 * on every version at both levels (QrCode.test.tsx). Checked with a decoder too (paulmillr's qr, on the symbol drawn with
 * its coloured badge): every version, 1 to 40, reads at both levels; with a hole half as wide again, all do at Q and all
 * but one at H — the margin a smudge or a glare on a phone's camera uses. Where the symbol has an alignment pattern in its
 * centre (versions 7–13, 21–27 and 35–40), the mark covers it, as any logo does; a reader finds the grid by the others. */

export type QrEcc = "L" | "M" | "Q" | "H";

/** The white around the symbol, in modules: what ISO/IEC 18004 asks for. */
export const QR_QUIET_ZONE = 4;

/** Pixels per module, at least: below three a camera at arm's length starts to miss them. */
const MIN_MODULE_PX = 3;

/** How wide a centre mark may be, as a share of the symbol's side (Q 4%, H 6% of its area; see above). */
const MARK_SHARE: Partial<Record<QrEcc, number>> = { Q: 0.2, H: 0.24 };

/** How far inside the square left white the mark's badge sits, in modules: its edge and its shadow on white. */
export const QR_MARK_INSET = 0.5;

/** A mark only where the error correction can afford it: at Q or H. */
type Mark = { ecc?: "L" | "M"; mark?: never } | {
  ecc: "Q" | "H";
  /** What sits on the badge in the centre (the brand's mark): drawn in the brand's colours, its `currentColor` the logo's
   *  berenjena, fixed as the tile's white is, and `--sv-voice` the brand's mostaza. */
  mark?: ReactNode;
};

export type QrCodeProps = Mark & {
  /** What the symbol says: a pairing code, an address. */
  value: string;
  /** About how wide the tile is, in CSS pixels (192 by default): rounded to a whole number of pixels per module, never
   *  fewer than three, so a long text (a pairing code of a few hundred characters, 73 modules with the quiet zone) comes
   *  out at 219. It never grows past its container. */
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

type Symbol = { modules: number; path: string; hole: { from: number; span: number } | null };

/** The symbol's dark modules as one path, a rectangle per run along a row, the quiet zone around, and the square left
 *  white for a mark (an odd number of modules, centred, never less than three, and clear of the format modules in the
 *  ninth row and column from each edge). Null for no text, and for a text that does not fit in a QR code at that level (at
 *  L some 2,900 bytes; at H, less than half of that). */
function draw(value: string, ecc: QrEcc, withMark: boolean): Symbol | null {
  if (!value) return null;
  let data: boolean[][];
  try {
    data = encode(value, { ecc, boostEcc: true, border: 0 }).data;
  } catch {
    return null;
  }
  const modules = data.length;
  const share = withMark ? MARK_SHARE[ecc] : undefined;
  let hole: Symbol["hole"] = null;
  if (share) {
    const wide = Math.floor(modules * share);
    // The format modules lie in the ninth row and column (index 8) from the edges: the square stays inside them (at most
    // the symbol less nine modules each side, three at version 1; odd, as the symbol is).
    const span = Math.min(Math.max(3, wide % 2 ? wide : wide - 1), modules - 18);
    hole = { from: (modules - span) / 2, span };
  }
  const covered = (x: number, y: number) => !!hole && x >= hole.from && x < hole.from + hole.span && y >= hole.from && y < hole.from + hole.span;
  const dark = (x: number, y: number) => data[y][x] && !covered(x, y);
  let path = "";
  for (let y = 0; y < modules; y++) {
    for (let x = 0; x < modules;) {
      if (!dark(x, y)) { x++; continue; }
      let end = x + 1;
      while (end < modules && dark(end, y)) end++;
      path += `M${x + QR_QUIET_ZONE} ${y + QR_QUIET_ZONE}h${end - x}v1h${x - end}z`;
      x = end;
    }
  }
  return { modules, path, hole };
}

export function QrCode({ value, ecc = "L", mark, size = 192, label, showValue = true, copyLabel, className }: QrCodeProps) {
  // A mark is drawn only at Q or H, even where the types were got round; nothing to draw (`cond && <Logo />`), no hole.
  const marked = mark != null && mark !== false && mark !== "" && !!MARK_SHARE[ecc];
  const symbol = useMemo(() => draw(value, ecc, marked), [value, ecc, marked]);
  const side = symbol ? symbol.modules + 2 * QR_QUIET_ZONE : 0;
  const share = (modules: number) => `${(modules / side) * 100}%`;
  const pixels = symbol ? side * Math.max(MIN_MODULE_PX, Math.round(size / side)) : 0;
  // No text, nothing at all.
  if (!value) return null;
  return (
    <div className={cn("ui-qr", className)}>
      {/* A text too long for a QR code at its level draws no symbol: the text below still serves. */}
      {symbol && <div className="ui-qr-tile" role="img" aria-label={label ?? uiText("ui.qrCode")}
        style={{ "--ui-qr-size": `${pixels}px`, "--ui-qr-zone": share(QR_QUIET_ZONE) } as CSSProperties}>
        <svg viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
          <path d={symbol.path} />
        </svg>
        {/* Its badge, half a module inside the square left white: white all round its edge. */}
        {marked && symbol.hole && <span className="ui-qr-mark" aria-hidden="true"
          style={{ left: share(QR_QUIET_ZONE + symbol.hole.from + QR_MARK_INSET), top: share(QR_QUIET_ZONE + symbol.hole.from + QR_MARK_INSET), width: share(symbol.hole.span - 2 * QR_MARK_INSET) }}>
          {mark}
        </span>}
      </div>}
      {showValue && <Snippet text={value} label={copyLabel} />}
    </div>
  );
}
