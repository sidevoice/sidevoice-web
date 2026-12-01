import { useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { QrCodeDataType, encode } from "uqr";
import { Snippet } from "./Snippet";
import { cn } from "../lib/cn";
import { uiText } from "../text";

/* A text as a QR code, for a phone's camera (a machine's pairing code, `SV1.…`), and the same text under it to copy, so
 * nobody needs a camera to use it. The symbol is the connector's own: uqr is Project Nayuki's qrcodegen, the encoder
 * `pair-device` prints its terminal QR with, so a code draws the same modules in both (error correction L by default,
 * raised where it fits in the same size, as qrcodegen's encode_text does). Only how they are drawn differs.
 *
 * How they are drawn is a look (T43, the operator's references: a cleaner, branded symbol; an open decision, every look
 * side by side in the catalogue):
 *   square  — the default: square modules, sharp, in a radial gradient from noche in the centre to the brand's violet at
 *             the edges; the three finder patterns ("eyes") rounded, in berenjena; the mark on a round badge filled with
 *             a lila→berenjena gradient, the mark white on it;
 *   rounded — the same, the modules joined and rounded: a corner is rounded where neither of its two sides has a module
 *             next to it, so a lone module is a dot and a run ends round; the eyes a little rounder;
 *   dots    — the same, every module a dot; the eyes' centres round; the badge berenjena→violet→mostaza;
 *   ink     — the colours before T43: ink modules and square eyes, the mark in the brand's colours on a white badge with
 *             a hairline — round now, and as large as the others' (before, a smaller rounded square with a shadow).
 * Every colour is fixed (styles/components.css, the tile's), whatever the theme: a camera reads dark on light, so the tile
 * stays white and every module colour keeps at least 4.5:1 on it (the gradient's lightest, its edge, is 6.7:1); the
 * mostaza, too light for a module, only ever goes on the badge. The eyes are no lighter than berenjena and no rounder than
 * a ring of radius 2¼: a reader finds the symbol by them, and a lighter violet or a round ring loses them sooner on a
 * blurred frame (T43's decoder runs).
 *
 * Four modules of white around the symbol (the quiet zone the standard asks for), the card's hairline around the tile,
 * its radius no wider than the quiet zone (so it rounds only white, never a row of the symbol). An SVG in module units, its
 * side a whole number of pixels per module (never fewer than three): every module as wide as the next; square modules
 * `crispEdges`, sharp at any size, curves antialiased; narrower only in a container narrower than it.
 *
 * A mark in the centre (a logo) needs room: the modules within a circle round the centre are left out, and only error
 * correction brings their data back — so only at Q or H. The circle is as large as the symbol allows, up to MARK_MAX_SHARE
 * of its side: every codeword with a module under it counts as lost (whatever the badge draws there, a camera may read
 * it as dark), and no Reed–Solomon block may lose more than two thirds of what it mends (the third left over is for a
 * smudge, a glare, a camera at an angle); nor may it cover a finder, the timing, the format or the version. It may cover
 * alignment patterns, as any logo does — the one in the centre from version 7 (7–13, 21–27, 35–40), and on some larger
 * versions part of those round it (a pairing code's at version 15) —; a reader finds the grid by the others. So the
 * mark is larger on some versions than on others, and the same for every code of the same length (a machine's codes are).
 * Its badge sits half a module inside that circle. The tests hold the budget with ISO's own tables on every version at
 * both levels (QrCode.test.tsx). Read back by three decoders (T43: paulmillr's qr, jsQR, ZXing-js, on rasters of the SVG):
 * 70 real-length pairing codes (215–415 characters) at Q and H with the mark, and at L without, in every look, at four and
 * three pixels a module and softened as a camera's frame is — all read, but for jsQR on dots (half of them) and ZXing-js on
 * a few perfectly sharp rasters (a plain symbol's too). On a rough frame ink holds best, square next, rounded and dots
 * least. One decoder's blind spot: paulmillr's misreads a brand look's white mark over the centre's alignment pattern at
 * versions 9–11 (texts of some 110–180 characters at Q); a pairing code, 180 characters at the very least, is version 12
 * or more. */

export type QrEcc = "L" | "M" | "Q" | "H";

/** How the modules, the finder patterns and the mark's badge are drawn (see above); `square` by default. */
export const QR_LOOKS = ["square", "rounded", "dots", "ink"] as const;
export type QrLook = (typeof QR_LOOKS)[number];

/** The white around the symbol, in modules: what ISO/IEC 18004 asks for. */
export const QR_QUIET_ZONE = 4;

/** Pixels per module, at least: below three a camera at arm's length starts to miss them. */
const MIN_MODULE_PX = 3;

/** How far inside the circle left white the mark's badge sits, in modules: white all round it. */
export const QR_MARK_INSET = 0.5;

/** The widest the circle left white for a mark may be, as a share of the symbol's side: about a third, the badge's size in
 *  the operator's reference. Where the error correction affords less, it is smaller. */
export const QR_MARK_MAX_SHARE = 0.36;

/** The circle's radius grows in steps of this many modules. */
export const QR_MARK_STEP = 0.25;

/** The smallest radius worth a mark (a badge two modules wide): where even this does not fit, no mark. */
const MARK_MIN_RADIUS = 1.5;

/** ISO/IEC 18004 table 9 (qrcodegen's, which uqr's are) at Q and H: for versions 1–40, the error-correction codewords of
 *  each block, and the number of blocks. */
const RS = {
  Q: {
    ecc: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    blocks: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  },
  H: {
    ecc: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    blocks: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  },
} as const;


/** A mark only where the error correction can afford it: at Q or H. */
type Mark = { ecc?: "L" | "M"; mark?: never } | {
  ecc: "Q" | "H";
  /** What sits on the badge in the centre (the brand's mark): white on a brand look's badge (its `currentColor` and
   *  `--sv-voice` both white); on the ink look's white badge in the brand's colours, its `currentColor` the logo's
   *  berenjena and `--sv-voice` the brand's mostaza. */
  mark?: ReactNode;
};

export type QrCodeProps = Mark & {
  /** What the symbol says: a pairing code, an address. */
  value: string;
  /** How it is drawn (see above): `square` by default. */
  look?: QrLook;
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

type Encoded = ReturnType<typeof encode>;

/** The level a symbol is at: its format bits (the copy by the top-left finder), unmasked. uqr raises the level asked for
 *  where a higher one fits in the same size, and does not say so. */
function levelOf(data: boolean[][]): QrEcc {
  const at = [...Array.from({ length: 6 }, (_, i) => data[i][8]), data[7][8], data[8][8], data[8][7], ...Array.from({ length: 6 }, (_, i) => data[8][5 - i])];
  const bits = at.reduce((sum, dark, i) => sum | (+dark << i), 0) ^ 0x5412;
  return (["M", "L", "H", "Q"] as const)[bits >> 13];
}

/** The modules a circle of radius `r` (in modules) round the symbol's centre takes: every one whose square it touches. */
function disc(modules: number, r: number) {
  const centre = modules / 2;
  return (x: number, y: number) => {
    const dx = Math.max(x - centre, 0, centre - x - 1), dy = Math.max(y - centre, 0, centre - y - 1);
    return dx * dx + dy * dy < r * r;
  };
}

/** Whether a symbol at Q or H still reads with the modules `lost(x, y)` lost: none of them a function pattern but an
 *  alignment one, and no block losing more than two thirds of what it mends. Codewords are placed as the standard places
 *  them (two columns at a time, up then down, right to left, skipping the timing column) over the data modules, and dealt
 *  to their blocks as they were interleaved; a block mends half its error-correction codewords, less one at version 1. */
function affords({ data, types, version }: Encoded, level: "Q" | "H", lost: (x: number, y: number) => boolean) {
  const size = data.length;
  let dataModules = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (types[y][x] === QrCodeDataType.Data) dataModules++;
    else if (lost(x, y) && types[y][x] !== QrCodeDataType.Alignment) return false;
  }
  const codewords = Math.floor(dataModules / 8);
  const blocks = RS[level].blocks[version - 1], eccLength = RS[level].ecc[version - 1];
  // Interleaved: the short blocks' data, then the long blocks' one extra, then the error correction, a codeword from each
  // block in turn. The k-th codeword placed belongs to block owner[k].
  const short = blocks - (codewords % blocks), shortLength = Math.floor(codewords / blocks);
  const owner: number[] = [];
  for (let i = 0; i <= shortLength; i++) for (let j = 0; j < blocks; j++) if (i !== shortLength - eccLength || j >= short) owner.push(j);
  const wrong = new Array<number>(blocks).fill(0);
  const mends = Math.floor((eccLength - (version === 1 ? 1 : 0)) / 2);
  let bit = 0, counted = -1;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (types[y][x] !== QrCodeDataType.Data || bit >= codewords * 8) continue;
      const codeword = bit >> 3;
      if (codeword !== counted && lost(x, y)) {
        counted = codeword;
        if (++wrong[owner[codeword]] > Math.floor((mends * 2) / 3)) return false;
      }
      bit++;
    }
  }
  return true;
}

/** The largest circle left white for a mark, its radius in modules (a whole number of steps), that the symbol affords;
 *  0 where none does. Losing more modules never loses fewer codewords, so it is found by halving. */
function markRadius(symbol: Encoded): number {
  const level = levelOf(symbol.data);
  if (level !== "Q" && level !== "H") return 0;
  const size = symbol.data.length;
  const fits = (steps: number) => affords(symbol, level, disc(size, steps * QR_MARK_STEP));
  let low = Math.ceil(MARK_MIN_RADIUS / QR_MARK_STEP), high = Math.floor((QR_MARK_MAX_SHARE * size) / 2 / QR_MARK_STEP);
  if (high < low || !fits(low)) return 0;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle; else high = middle - 1;
  }
  return low * QR_MARK_STEP;
}

/** Numbers in a path, short: at most three decimals, no trailing zeros, no leading one (".5", "-.9"). */
const n = (value: number) => String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, "$1.");

/** A rectangle with round corners (radius `r`), clockwise, as a closed path. */
function roundRect(x: number, y: number, w: number, h: number, r: number) {
  const a = (dx: number, dy: number) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${a(r, r)}v${n(h - 2 * r)}${a(-r, r)}h${n(2 * r - w)}${a(-r, -r)}v${n(2 * r - h)}${a(r, -r)}z`;
}

/** The finder patterns' radii, in modules: the ring's outside (its inside one less: a ring of even width) and the centre
 *  square's (1.5, a dot). Null: drawn as modules, square. A round ring (3.5) lost a reader the symbol on a rough frame. */
const EYES: Record<QrLook, { ring: number; centre: number } | null> = {
  square: { ring: 2, centre: 0.9 },
  rounded: { ring: 2.25, centre: 1.1 },
  dots: { ring: 2.25, centre: 1.5 },
  ink: null,
};

/** A dot's radius, in modules: a tenth of a module between two dots. */
const DOT = 0.45;

type Symbol = {
  modules: number;
  /** The modules, as one path. */
  path: string;
  /** The three finder patterns' rings and centres (to fill even-odd), where the look draws them apart. */
  eyes: string | null;
  /** The circle left white for a mark, its radius in modules; 0 for no mark. */
  hole: number;
};

/** The symbol as drawn in a look, in the tile's units (the quiet zone round it). Null for no text, and for a text that does
 *  not fit in a QR code at that level (at L some 2,900 bytes; at H, less than half of that). */
function draw(value: string, ecc: QrEcc, look: QrLook, withMark: boolean): Symbol | null {
  if (!value) return null;
  let symbol: Encoded;
  try {
    symbol = encode(value, { ecc, boostEcc: true, border: 0 });
  } catch {
    return null;
  }
  const { data } = symbol;
  const modules = data.length;
  const hole = withMark ? markRadius(symbol) : 0;
  const covered = hole ? disc(modules, hole) : () => false;
  const eyes = EYES[look];
  const inEye = (x: number, y: number) => (x < 7 || x >= modules - 7) && (y < 7 || y >= modules - 7) && !(x >= modules - 7 && y >= modules - 7);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < modules && y < modules && data[y][x] && !covered(x, y) && !(eyes && inEye(x, y));
  const Z = QR_QUIET_ZONE;
  let path = "";
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules;) {
    if (!dark(x, y)) { x++; continue; }
    // A run along a row, from x to end.
    let end = x + 1;
    while (end < modules && dark(end, y)) end++;
    if (look === "square" || look === "ink") path += `M${x + Z} ${y + Z}h${end - x}v1h${x - end}z`;
    else if (look === "dots") {
      // A dot per module, from its left: two half circles.
      for (let at = x; at < end; at++) path += `M${n(at + Z + 0.5 - DOT)} ${n(y + Z + 0.5)}a${n(DOT)} ${n(DOT)} 0 1 0 ${n(2 * DOT)} 0a${n(DOT)} ${n(DOT)} 0 1 0 ${n(-2 * DOT)} 0z`;
    } else {
      // Rounded: from the middle of the run's left side, clockwise. Only its two ends can have a round corner (inside a run
      // every module has one on each side): one where neither side it joins has a module — the run's end, and nothing above
      // or below it there.
      const last = end - 1, inner = end - x - 1;
      path += `M${x + Z} ${n(y + Z + 0.5)}`
        + (!dark(x, y - 1) ? "a.5 .5 0 0 1 .5-.5" : "v-.5h.5") + `h${inner}`
        + (!dark(last, y - 1) ? "a.5 .5 0 0 1 .5 .5" : "h.5v.5")
        + (!dark(last, y + 1) ? "a.5 .5 0 0 1-.5 .5" : "v.5h-.5") + `h${-inner}`
        + (!dark(x, y + 1) ? "a.5 .5 0 0 1-.5-.5" : "h-.5v-.5")
        + "z";
    }
    x = end;
  }
  const corners = [[0, 0], [modules - 7, 0], [0, modules - 7]];
  const eyePath = eyes && corners.map(([x, y]) => roundRect(x + Z, y + Z, 7, 7, eyes.ring) + roundRect(x + Z + 1, y + Z + 1, 5, 5, eyes.ring - 1)
    + roundRect(x + Z + 2, y + Z + 2, 3, 3, eyes.centre)).join("");
  return { modules, path, eyes: eyePath || null, hole };
}

export function QrCode({ value, ecc = "L", mark, look = "square", size = 192, label, showValue = true, copyLabel, className }: QrCodeProps) {
  // A mark is drawn only at Q or H, even where the types were got round; nothing to draw (`cond && <Logo />`), no hole.
  const marked = mark != null && mark !== false && mark !== "" && (ecc === "Q" || ecc === "H");
  const symbol = useMemo(() => draw(value, ecc, look, marked), [value, ecc, look, marked]);
  // Gradient ids, one pair per tile (useId's colons and guillemets are not an id's).
  const id = `ui-qr-${useId().replace(/[^\w-]/g, "")}`;
  const side = symbol ? symbol.modules + 2 * QR_QUIET_ZONE : 0;
  const share = (modules: number) => `${(modules / side) * 100}%`;
  const pixels = symbol ? side * Math.max(MIN_MODULE_PX, Math.round(size / side)) : 0;
  // No text, nothing at all.
  if (!value) return null;
  const badge = symbol && marked && symbol.hole ? symbol.hole - QR_MARK_INSET : 0;
  const square = look === "square" || look === "ink";
  return (
    <div className={cn("ui-qr", className)}>
      {/* A text too long for a QR code at its level draws no symbol: the text below still serves. */}
      {symbol && <div className="ui-qr-tile" data-look={look} role="img" aria-label={label ?? uiText("ui.qrCode")}
        style={{ "--ui-qr-size": `${pixels}px`, "--ui-qr-zone": share(QR_QUIET_ZONE) } as CSSProperties}>
        <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false">
          <defs>
            {/* Noche in the centre to the violet at the symbol's corners. */}
            <radialGradient id={`${id}-modules`} gradientUnits="userSpaceOnUse" cx={side / 2} cy={side / 2} r={n((symbol.modules / 2) * Math.SQRT2)}>
              <stop offset="0.3" style={{ stopColor: "var(--ui-qr-deep)" }} />
              <stop offset="1" style={{ stopColor: "var(--ui-qr-edge)" }} />
            </radialGradient>
            {badge > 0 && <linearGradient id={`${id}-badge`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" style={{ stopColor: "var(--ui-qr-badge-from)" }} />
              <stop offset="0.5" style={{ stopColor: "var(--ui-qr-badge-via)" }} />
              <stop offset="1" style={{ stopColor: "var(--ui-qr-badge-to)" }} />
            </linearGradient>}
          </defs>
          <path className="ui-qr-modules" d={symbol.path} fill={`url(#${id}-modules)`} shapeRendering={square ? "crispEdges" : undefined} />
          {symbol.eyes && <path className="ui-qr-eyes" d={symbol.eyes} fillRule="evenodd" />}
          {badge > 0 && <circle className="ui-qr-badge" cx={side / 2} cy={side / 2} r={badge} fill={`url(#${id}-badge)`} />}
        </svg>
        {/* The mark on its badge: the badge's square, centred. */}
        {badge > 0 && <span className="ui-qr-mark" aria-hidden="true"
          style={{ left: share(side / 2 - badge), top: share(side / 2 - badge), width: share(2 * badge) }}>
          {mark}
        </span>}
      </div>}
      {showValue && <Snippet text={value} label={copyLabel} />}
    </div>
  );
}
