import { useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { QrCodeDataType, encode } from "uqr";
import { Snippet } from "./Snippet";
import { SIDEVOICE_TILE_BARS } from "../icons/Icons";
import { cn } from "../lib/cn";
import { uiText } from "../text";

/* A text as a QR code, for a phone's camera (a machine's pairing code, `SV1.…`), and the same text under it to copy, so
 * nobody needs a camera to use it. The symbol is the connector's own: uqr is Project Nayuki's qrcodegen, the encoder
 * `pair-device` prints its terminal QR with, so a code draws the same modules in both (error correction L by default,
 * raised where it fits in the same size, as qrcodegen's encode_text does). Only how they are drawn differs.
 *
 * How they are drawn is a look, two left for the operator's final pick (T48; T43 drew four, he kept these two):
 *   square  — the default: square modules, sharp;
 *   rounded — the modules joined and rounded: a corner is rounded where neither of its two sides has a module next to it,
 *             so a lone module is a dot and a run ends round.
 * Both in the brand's own colours: the modules in a radial gradient from noche in the centre to berenjena at the edges, the
 * three finder patterns ("eyes") drawn apart, rounded (a little rounder in rounded), in berenjena (each a frame and a pupil:
 * the catalogue's editor tries other shapes and colours for either, below). Every colour is fixed
 * (styles/components.css, the tile's), whatever the theme: a camera reads dark on light, so the tile stays white and both
 * colours are far past 4.5:1 on it (berenjena, the lighter, 11:1); the brand's lila and mostaza, too light for a module,
 * are only ever in the mark. The looks' eyes are no rounder than a ring of radius 2¼: a reader finds the symbol by them,
 * and a round ring loses them sooner on a blurred frame (T43's decoder runs; the editor's rounder frames are to try).
 *
 * Four modules of white around the symbol (the quiet zone the standard asks for), the card's hairline around the tile,
 * its radius no wider than the quiet zone (so it rounds only white, never a row of the symbol). An SVG in module units, its
 * side a whole number of pixels per module (never fewer than three): every module as wide as the next; square modules
 * `crispEdges`, sharp at any size, curves antialiased; narrower only in a container narrower than it.
 *
 * A mark in the centre (the brand's tile, SidevoiceTile) is a square with an app icon's corners, a quarter of its side
 * round, that brings its own ground: it is drawn as it is, as large as the symbol allows, with a ring of white one module
 * wide all round it (the modules within a module of it are left out, the ring's corners round). Only error correction
 * brings their data back, so only at Q or H. Its side is a whole, odd number of modules, centred on the middle one: its
 * straight edges land between modules, on whole pixels, and the ring is exactly one module there. As large as the symbol
 * allows, and no wider, ring and all, than QR_MARK_MAX_SHARE of its side: every codeword with a module under the ring or the
 * tile counts as lost (left white or under the dark tile, a module reads right only by chance), and no Reed–Solomon block
 * may lose more than two thirds of what it mends (the third left over is for a smudge, a glare, a camera at an angle);
 * nor may it cover a finder, the timing, the format or the version. It may cover alignment patterns, as any logo does —
 * the one in the centre from version 7, and on some larger versions part of those round it —; a reader finds the grid by
 * the others. So the mark is larger on some versions than on others, and the same for every code of the same length (a
 * machine's codes are). The tests hold the budget with ISO's own tables on every version at both levels (QrCode.test.tsx);
 * T48 read real-length pairing codes back with three decoders (paulmillr's qr, jsQR, ZXing-js) on rasters of the tile
 * as drawn, sharp, at three pixels a module, and blurred as a camera's frame (the results in QrCode.stories.tsx, Final
 * options). */

export type QrEcc = "L" | "M" | "Q" | "H";

/** How the modules and the finder patterns are drawn (see above); `square` by default. */
export const QR_LOOKS = ["square", "rounded"] as const;
export type QrLook = (typeof QR_LOOKS)[number];

/** The white around the symbol, in modules: what ISO/IEC 18004 asks for. */
export const QR_QUIET_ZONE = 4;

/** Pixels per module, at least: below three a camera at arm's length starts to miss them. */
const MIN_MODULE_PX = 3;

/** The ring of white round the mark, in modules: the modules within this distance of it are left out. */
export const QR_MARK_GAP = 1;

/** How round the mark's corners are, as a share of its side: an app icon's, as the brand's tile (rx 6 on 24). */
export const QR_MARK_CORNER = 0.25;

/** The widest the mark may be, its ring included, as a share of the symbol's side: about a third, the logo's size in the
 *  operator's reference (T43). Where the error correction affords less, it is smaller. */
export const QR_MARK_MAX_SHARE = 0.36;

/** The smallest mark worth drawing, in modules: where even this does not fit (version 1, 21 modules), no mark. */
const MARK_MIN_SIDE = 3;

/** The shapes a module can take: square (sharp), rounded (a row's runs joined, their ends round), dots (one per module, the
 *  catalogue's editor's only: T48 kept square and rounded for the product). */
export const QR_MODULE_SHAPES = ["square", "rounded", "dots"] as const;
export type QrModuleShape = (typeof QR_MODULE_SHAPES)[number];

/* The finder patterns ("eyes") are drawn in two parts: the frame, a dark ring a module wide round a light one, and the
 * pupil, the 3×3 in the middle. A shape deforms them within those modules and never past: the eye stays 7 modules, and on
 * its middle row and its middle column a reader meets dark for one module, light for one, dark for three, light for one,
 * dark for one (the 1:1:3:1:1 it finds the symbol by), whatever the shape does off them. Both looks draw `rounded` frames
 * and pupils (eyeRing and eyeCentre their radii); the rest are the catalogue's editor's (T49), to try:
 *   frames — square; rounded (eyeRing); circle; squircle (a superellipse, |x|⁴ + |y|⁴ = 3.5⁴, its inside 2.5); leaf (two
 *            opposite corners sharp, on the diagonal through the symbol's centre — one points at the centre, the other
 *            away —, the other two round); pill (straight sides, its top and bottom half ellipses); sound (the circle
 *            broken at the four diagonals into arcs with round ends, like waves going out; whole on the middle row and
 *            column); tile (the brand tile's corners, markCorner of each side, as the mark in the centre has them);
 *   pupils — square; rounded (eyeCentre); circle; leaf (as the frame's); diamond (a square on its point); sound (bars with
 *            round ends, like a level meter); logo (the brand tile's five bars, read from its file, the fourth in the
 *            accent: the tile's own mustard).
 * Some of them a reader finds less well, or not at all: Primitives/QrCode › Eye shapes reads each back. */

/** The finder patterns' frames (see above). */
export const QR_EYE_FRAMES = ["rounded", "square", "circle", "squircle", "leaf", "pill", "sound", "tile"] as const;
export type QrEyeFrame = (typeof QR_EYE_FRAMES)[number];

/** The finder patterns' pupils (see above). */
export const QR_EYE_PUPILS = ["rounded", "square", "circle", "leaf", "diamond", "sound", "logo"] as const;
export type QrEyePupil = (typeof QR_EYE_PUPILS)[number];

/** The three finder patterns, in the order they are drawn. */
export const QR_EYES = ["top-left", "top-right", "bottom-left"] as const;
export type QrEye = (typeof QR_EYES)[number];

/** Every part of how a symbol is drawn, beyond what it says: a look is a set of them (QR_LOOK_TUNING); the catalogue's QR
 *  editor changes them one by one (QrCode's `tuning`), and its Copy settings hands them back as they are here. */
export type QrTuning = {
  modules: QrModuleShape;
  /** The finder patterns' radii, in modules: the ring's outside (0 square … 3.5 round; its inside one less) and the
   *  centre's (0 square … 1.5 round). A round ring lost a reader the symbol sooner on a rough frame (T43). */
  eyeRing: number;
  eyeCentre: number;
  /** The finder patterns' frame and pupil (see above): the looks' are `rounded`, with eyeRing and eyeCentre. */
  eyeFrame: QrEyeFrame;
  eyePupil: QrEyePupil;
  /** The modules in a radial gradient, the centre's colour to the edge's; off, the centre's throughout. */
  gradient: boolean;
  /** Colours over the tile's own (styles/components.css), as CSS colours: the modules' centre and edge, the eyes' frames
   *  and their pupils (the frames' unless set). A camera reads dark on the white: lighter than about 4:1 on it, a reader
   *  starts to miss them. */
  centre?: string;
  edge?: string;
  eye?: string;
  pupil?: string;
  /** The accent: the logo pupil's fourth bar, and the whole of `accentEye`; unset, the brand tile's own fourth bar's
   *  (QR_ACCENT, mustard, about 2:1 on the white). */
  accent?: string;
  /** One eye drawn whole, frame and pupil, in the accent, as the tile has one mustard bar among the lila; unset, none. */
  accentEye?: QrEye;
  /** The mark's side as a share of the symbol's; unset, as large as the error correction affords within
   *  QR_MARK_MAX_SHARE (what the app draws). Set, it is drawn that size even past what the error correction mends. */
  markShare?: number;
  /** The mark's corners, a share of its side (QR_MARK_CORNER: an app icon's, the brand's tile's), and the ring of white
   *  round it, in modules (QR_MARK_GAP). */
  markCorner: number;
  markGap: number;
  /** The white round the symbol, in modules (QR_QUIET_ZONE, what the standard asks for). */
  quietZone: number;
};

/** What each look draws. */
export const QR_LOOK_TUNING: Record<QrLook, QrTuning> = {
  square: { modules: "square", eyeRing: 2, eyeCentre: 0.9, eyeFrame: "rounded", eyePupil: "rounded", gradient: true, markCorner: QR_MARK_CORNER, markGap: QR_MARK_GAP, quietZone: QR_QUIET_ZONE },
  rounded: { modules: "rounded", eyeRing: 2.25, eyeCentre: 1.1, eyeFrame: "rounded", eyePupil: "rounded", gradient: true, markCorner: QR_MARK_CORNER, markGap: QR_MARK_GAP, quietZone: QR_QUIET_ZONE },
};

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
  /** What sits in the centre: the brand's tile (SidevoiceTile), a square with an app icon's corners that brings its own
   *  ground. Drawn as it is, filling its box (the mark's square, see above); nothing is put behind it. */
  mark?: ReactNode;
};

export type QrCodeProps = Mark & {
  /** What the symbol says: a pairing code, an address. */
  value: string;
  /** How it is drawn (see above): `square` by default. */
  look?: QrLook;
  /** The catalogue's (its QR editor): parts of the drawing over the look's. The app never sets it. */
  tuning?: Partial<QrTuning>;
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

/** The modules a mark `side` modules wide in the symbol's centre takes, its ring of white included: every one whose square
 *  comes nearer than `gap` to the mark, a square with round corners (a share `corner` of its side), so the ring's corners
 *  are round too. */
function ringed(modules: number, side: number, corner: number, gap: number) {
  const centre = modules / 2, radius = side * corner + gap, straight = side / 2 - side * corner;
  return (x: number, y: number) => {
    // The point of the module nearest the centre, past the straight part of the mark's side.
    const dx = Math.max(x - centre, 0, centre - x - 1) - straight, dy = Math.max(y - centre, 0, centre - y - 1) - straight;
    return Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2 < radius * radius;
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

/** The mark for a symbol: its side in modules (a whole, odd number: centred on the middle module, its straight edges between
 *  modules; 0 for none), and whether the error correction affords it. Unless a share is asked for, the widest it affords
 *  within QR_MARK_MAX_SHARE. A wider mark never loses fewer codewords, so the widest is found by halving; `limit`, the
 *  editor's (qrMarkBudget), is the widest side tried instead of that share's (and asks for the widest, share or not). Only at
 *  Q or H. */
function markFor(symbol: Encoded, tuning: QrTuning, limit?: number): { side: number; fits: boolean } {
  const level = levelOf(symbol.data);
  if (level !== "Q" && level !== "H") return { side: 0, fits: true };
  const size = symbol.data.length;
  const fits = (side: number) => affords(symbol, level, ringed(size, side, tuning.markCorner, tuning.markGap));
  if (tuning.markShare != null && limit == null) {
    // Asked for: the odd side nearest that share, from the smallest to all but a module's border.
    const side = Math.min(size - 2, Math.max(MARK_MIN_SIDE, 2 * Math.round((tuning.markShare * size - 1) / 2) + 1));
    return { side, fits: fits(side) };
  }
  // Sides 2k + 1, from MARK_MIN_SIDE to the widest whose ring stays within its share of the symbol.
  let low = (MARK_MIN_SIDE - 1) / 2, high = Math.floor(((limit ?? QR_MARK_MAX_SHARE * size - 2 * tuning.markGap) - 1) / 2);
  if (high < low || !fits(2 * low + 1)) return { side: 0, fits: true };
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(2 * middle + 1)) low = middle; else high = middle - 1;
  }
  return { side: 2 * low + 1, fits: true };
}

/** A text's symbol at a level, or null where it has none (no text; too long for a QR code at that level, some 2,900 bytes
 *  at L and less than half that at H). */
function encoded(value: string, ecc: QrEcc): Encoded | null {
  if (!value) return null;
  try {
    return encode(value, { ecc, boostEcc: true, border: 0 });
  } catch {
    return null;
  }
}

/** For the catalogue's QR editor: what a text's symbol is at a level, and what a mark in it may be — the widest the error
 *  correction affords on its own (`largest`, past QR_MARK_MAX_SHARE; 0 for none), the side drawn with `tuning`, and
 *  whether the error correction affords that one. Null where there is no symbol. */
export function qrMarkBudget(value: string, ecc: QrEcc, tuning: Partial<QrTuning> = {}) {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const parts = { ...QR_LOOK_TUNING.square, ...tuning };
  const drawn = markFor(symbol, parts);
  return { modules: symbol.data.length, version: symbol.version, level: levelOf(symbol.data), largest: markFor(symbol, parts, symbol.data.length - 2).side, side: drawn.side, fits: drawn.fits };
}

/** Numbers in a path, short: at most three decimals, no trailing zeros, no leading one (".5", "-.9"). */
const n = (value: number) => String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, "$1.");

/** A corner's radii, across and down: a quarter of an ellipse (of a circle where they are equal; sharp at 0). */
type Corner = readonly [rx: number, ry: number];

/** A rectangle with round corners, each its own (top-left, top-right, bottom-right, bottom-left), clockwise, as a closed
 *  path. */
function rect(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: readonly Corner[]) {
  const a = ([rx, ry]: Corner, dx: number, dy: number) => `a${n(rx)} ${n(ry)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `M${n(x + tl[0])} ${n(y)}h${n(w - tl[0] - tr[0])}${a(tr, tr[0], tr[1])}v${n(h - tr[1] - br[1])}${a(br, -br[0], br[1])}`
    + `h${n(br[0] + bl[0] - w)}${a(bl, -bl[0], -bl[1])}v${n(bl[1] + tl[1] - h)}${a(tl, tl[0], -tl[1])}z`;
}

/** A rectangle with round corners (radius `r`), clockwise, as a closed path. */
const roundRect = (x: number, y: number, w: number, h: number, r: number) => rect(x, y, w, h, [[r, r], [r, r], [r, r], [r, r]]);

/** A closed polygon through `points`. */
const polygon = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** A superellipse round (cx, cy), |x|ᵖ + |y|ᵖ = aᵖ — a squircle at 4, a diamond at 1 —, as a polygon fine enough to look
 *  smooth at any size a QR is drawn. */
function superellipse(cx: number, cy: number, a: number, p: number) {
  return polygon(Array.from({ length: 72 }, (_, i) => {
    const t = (i / 72) * 2 * Math.PI, cos = Math.cos(t), sin = Math.sin(t);
    return [cx + a * Math.sign(cos) * Math.abs(cos) ** (2 / p), cy + a * Math.sign(sin) * Math.abs(sin) ** (2 / p)] as const;
  }));
}

/** The diamond pupil's exponent (superellipse): a square on its point, its sides bowed out a little. One with straight sides
 *  (1) half fills the 3×3, and paulmillr's qr read it on 5 of 11 real-length codes sharp and on none softened (T49). */
const DIAMOND = 1.3;

/** The light between two of the sound frame's arcs, in modules (where they come nearest, end to end). */
const SOUND_GAP = 0.7;

/** The sound frame round (cx, cy): the circle's ring (3.5 out, 2.5 in) broken at the four diagonals into arcs, each centred
 *  on a side, its ends round (half a module), SOUND_GAP of light between one arc's end and the next's. */
function soundRing(cx: number, cy: number) {
  const outer = 3.5, inner = 2.5, middle = 3, cap = 0.5;
  // Each arc's half, to its ends' centres: two neighbours' end centres are SOUND_GAP and a whole cap apart.
  const half = Math.PI / 4 - Math.asin((SOUND_GAP + 2 * cap) / (2 * middle));
  const at = (r: number, t: number) => `${n(cx + r * Math.cos(t))} ${n(cy + r * Math.sin(t))}`;
  return [0, 1, 2, 3].map((side) => {
    const from = (side * Math.PI) / 2 - half, to = (side * Math.PI) / 2 + half;
    return `M${at(outer, from)}A${n(outer)} ${n(outer)} 0 0 1 ${at(outer, to)}A${n(cap)} ${n(cap)} 0 0 1 ${at(inner, to)}`
      + `A${n(inner)} ${n(inner)} 0 0 0 ${at(inner, from)}A${n(cap)} ${n(cap)} 0 0 1 ${at(outer, from)}z`;
  }).join("");
}

/** A leaf's corners on eye `eye` (QR_EYES' order): sharp on the diagonal through the symbol's centre — the eye's outer
 *  corner, and the one facing the centre —, round (radius r) on the other two. */
function leaf(eye: number, r: number): Corner[] {
  const round: Corner = [r, r], sharp: Corner = [0, 0];
  // Top-left's outer corner is its top-left, and it faces the centre with its bottom-right; the other two eyes, top-right
  // and bottom-left, each with its top-right and bottom-left.
  return eye === 0 ? [sharp, round, sharp, round] : [round, sharp, round, sharp];
}

/** The sound pupil's bars, in modules from the pupil's left: where each starts and how tall it is (all centred on the
 *  pupil's middle row, the middle one its full height), and how wide they are. The light between them is thin (0.15 of a
 *  module, under a pixel as the app draws a QR): with a third of a module, readers lost the pupil at three pixels a module
 *  (paulmillr's qr none of 11 real-length codes, jsQR and ZXing none at all; T49), and the bars still read by their tops. */
const SOUND_BARS = { width: 0.9, bars: [[0, 2.2], [1.05, 3], [2.1, 2]] } as const;

/** The logo pupil: the brand tile's bars (SIDEVOICE_TILE_BARS, its file's own) as they stand, scaled together into the 3×3
 *  (their span, the tallest as tall as it), and the odd one out, the one whose fill no other bar has: the fourth, mustard. */
const LOGO = (() => {
  const bars = SIDEVOICE_TILE_BARS;
  const left = Math.min(...bars.map((bar) => bar.x)), top = Math.min(...bars.map((bar) => bar.y));
  const wide = Math.max(...bars.map((bar) => bar.x + bar.width)) - left, tall = Math.max(...bars.map((bar) => bar.y + bar.height)) - top;
  const k = 3 / Math.max(wide, tall);
  const fills = bars.map((bar) => bar.fill);
  const odd = fills.findIndex((fill) => fills.indexOf(fill) === fills.lastIndexOf(fill));
  return {
    bars: bars.map((bar) => ({ x: (bar.x - left) * k + (3 - wide * k) / 2, y: (bar.y - top) * k + (3 - tall * k) / 2, w: bar.width * k, h: bar.height * k, r: bar.rx * k })),
    odd, accent: fills[odd],
  };
})();

/** The accent's colour unless set (QrTuning's `accent`): the brand tile's own odd bar's, read from its file (mustard). */
export const QR_ACCENT = LOGO.accent;

/** A finder pattern's frame (see above), eye `eye` of QR_EYES, its top-left corner at (x, y): one path, to fill even-odd. */
function frame(eye: number, x: number, y: number, { eyeFrame, eyeRing, markCorner }: QrTuning) {
  const ring = (outside: number, inside: number) => roundRect(x, y, 7, 7, outside) + roundRect(x + 1, y + 1, 5, 5, inside);
  const every = (corner: Corner) => [corner, corner, corner, corner];
  switch (eyeFrame) {
    case "square": return ring(0, 0);
    case "circle": return ring(3.5, 2.5);
    case "squircle": return superellipse(x + 3.5, y + 3.5, 3.5, 4) + superellipse(x + 3.5, y + 3.5, 2.5, 4);
    case "leaf": return rect(x, y, 7, 7, leaf(eye, 3.5)) + rect(x + 1, y + 1, 5, 5, leaf(eye, 2.5));
    case "pill": return rect(x, y, 7, 7, every([3.5, 2.25])) + rect(x + 1, y + 1, 5, 5, every([2.5, 1.25]));
    case "sound": return soundRing(x + 3.5, y + 3.5);
    case "tile": { const share = clamp(markCorner, 0, 0.5); return ring(7 * share, 5 * share); }
    default: { const r = clamp(eyeRing, 0, 3.5); return ring(r, Math.max(r - 1, 0)); }
  }
}

/** A finder pattern's pupil (see above), eye `eye` of QR_EYES, its top-left corner at (x, y): what is drawn in the pupils'
 *  colour, and what in the accent (the logo's odd bar). */
function pupil(eye: number, x: number, y: number, { eyePupil, eyeCentre }: QrTuning): { own: string; accent: string } {
  const own = (d: string) => ({ own: d, accent: "" });
  switch (eyePupil) {
    case "square": return own(roundRect(x, y, 3, 3, 0));
    case "circle": return own(roundRect(x, y, 3, 3, 1.5));
    case "leaf": return own(rect(x, y, 3, 3, leaf(eye, 1.5)));
    case "diamond": return own(superellipse(x + 1.5, y + 1.5, 1.5, DIAMOND));
    case "sound": {
      const { width, bars } = SOUND_BARS;
      return own(bars.map(([left, tall]) => roundRect(x + left, y + 1.5 - tall / 2, width, tall, width / 2)).join(""));
    }
    case "logo": {
      const drawn = LOGO.bars.map((bar) => roundRect(x + bar.x, y + bar.y, bar.w, bar.h, bar.r));
      return { own: drawn.filter((_, i) => i !== LOGO.odd).join(""), accent: drawn[LOGO.odd] ?? "" };
    }
    default: return own(roundRect(x, y, 3, 3, clamp(eyeCentre, 0, 1.5)));
  }
}

/** A dot's radius, in modules: a tenth of a module between two dots. */
const DOT = 0.45;

type Symbol = {
  modules: number;
  /** The modules, as one path. */
  path: string;
  /** The three finder patterns' frames (to fill even-odd), their pupils, and what of them is drawn in the accent (the logo
   *  pupil's odd bar, the accent eye's frame and pupil; even-odd, "" for none). */
  eyes: string;
  pupils: string;
  accent: string;
  /** The mark's side, in modules; 0 for no mark. */
  mark: number;
};

/** The symbol as drawn with a look's parts, in the tile's units (the quiet zone round it). Null where there is none. */
function draw(value: string, ecc: QrEcc, tuning: QrTuning, withMark: boolean): Symbol | null {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const { data } = symbol;
  const modules = data.length;
  const mark = withMark ? markFor(symbol, tuning).side : 0;
  const covered = mark ? ringed(modules, mark, tuning.markCorner, tuning.markGap) : () => false;
  const inEye = (x: number, y: number) => (x < 7 || x >= modules - 7) && (y < 7 || y >= modules - 7) && !(x >= modules - 7 && y >= modules - 7);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < modules && y < modules && data[y][x] && !covered(x, y) && !inEye(x, y);
  const Z = tuning.quietZone;
  let path = "";
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules;) {
    if (!dark(x, y)) { x++; continue; }
    // A run along a row, from x to end.
    let end = x + 1;
    while (end < modules && dark(end, y)) end++;
    if (tuning.modules === "square") path += `M${x + Z} ${y + Z}h${end - x}v1h${x - end}z`;
    else if (tuning.modules === "dots") {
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
  // The finder patterns, in QR_EYES' order: each frame, and its pupil a module inside the light ring; the accent eye's whole
  // in the accent.
  let eyes = "", pupils = "", accent = "";
  for (const [eye, [x, y]] of [[0, 0], [modules - 7, 0], [0, modules - 7]].entries()) {
    const ring = frame(eye, x + Z, y + Z, tuning), middle = pupil(eye, x + Z + 2, y + Z + 2, tuning);
    if (QR_EYES[eye] === tuning.accentEye) accent += ring + middle.own + middle.accent;
    else { eyes += ring; pupils += middle.own; accent += middle.accent; }
  }
  return { modules, path, eyes, pupils, accent, mark };
}

export function QrCode({ value, ecc = "L", mark, look = "square", tuning, size = 192, label, showValue = true, copyLabel, className }: QrCodeProps) {
  // A mark is drawn only at Q or H, even where the types were got round; nothing to draw (`cond && <Logo />`), no ring.
  const marked = mark != null && mark !== false && mark !== "" && (ecc === "Q" || ecc === "H");
  // The look's parts, and the editor's over them (a new object each render there: compared by what it says).
  const key = tuning ? JSON.stringify(tuning) : "";
  const parts = useMemo<QrTuning>(() => ({ ...QR_LOOK_TUNING[look], ...(key ? JSON.parse(key) as Partial<QrTuning> : {}) }), [look, key]);
  const symbol = useMemo(() => draw(value, ecc, parts, marked), [value, ecc, parts, marked]);
  // The gradient's id, the tile's own (useId's colons and guillemets are not an id's).
  const id = `ui-qr-${useId().replace(/[^\w-]/g, "")}`;
  const zone = parts.quietZone;
  const side = symbol ? symbol.modules + 2 * zone : 0;
  const share = (modules: number) => `${(modules / side) * 100}%`;
  const pixels = symbol ? side * Math.max(MIN_MODULE_PX, Math.round(size / side)) : 0;
  // No text, nothing at all.
  if (!value) return null;
  const markSide = symbol && marked ? symbol.mark : 0;
  // The editor's colours over the tile's own; no gradient, the centre's colour at the edge too.
  const colours = { "--ui-qr-deep": parts.centre, "--ui-qr-edge": parts.gradient ? parts.edge : "var(--ui-qr-deep)", "--ui-qr-eye": parts.eye, "--ui-qr-pupil": parts.pupil };
  return (
    <div className={cn("ui-qr", className)}>
      {/* A text too long for a QR code at its level draws no symbol: the text below still serves. */}
      {symbol && <div className="ui-qr-tile" data-look={look} data-modules={parts.modules} data-eye-frame={parts.eyeFrame} data-eye-pupil={parts.eyePupil}
        role="img" aria-label={label ?? uiText("ui.qrCode")}
        style={{ ...colours, "--ui-qr-size": `${pixels}px`, "--ui-qr-zone": share(zone) } as CSSProperties}>
        <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false">
          <defs>
            {/* Noche in the centre to berenjena at the symbol's corners (the tile's colours). */}
            <radialGradient id={`${id}-modules`} gradientUnits="userSpaceOnUse" cx={side / 2} cy={side / 2} r={n((symbol.modules / 2) * Math.SQRT2)}>
              <stop offset="0.3" style={{ stopColor: "var(--ui-qr-deep)" }} />
              <stop offset="1" style={{ stopColor: "var(--ui-qr-edge)" }} />
            </radialGradient>
          </defs>
          <path className="ui-qr-modules" d={symbol.path} fill={`url(#${id}-modules)`} shapeRendering={parts.modules === "square" ? "crispEdges" : undefined} />
          {/* Square frames and pupils, sharp as square modules are; every other shape a curve, antialiased. */}
          <path className="ui-qr-eyes" d={symbol.eyes} fillRule="evenodd" shapeRendering={parts.eyeFrame === "square" ? "crispEdges" : undefined} />
          <path className="ui-qr-pupils" d={symbol.pupils} shapeRendering={parts.eyePupil === "square" ? "crispEdges" : undefined} />
          {/* The accent (the editor's alone): its colour spelt here, the brand tile's own odd bar's unless set. */}
          {symbol.accent && <path className="ui-qr-accent" d={symbol.accent} fill={parts.accent || QR_ACCENT} fillRule="evenodd" />}
        </svg>
        {/* The mark on its square, centred, its edges between modules. */}
        {markSide > 0 && <span className="ui-qr-mark" aria-hidden="true"
          style={{ left: share((side - markSide) / 2), top: share((side - markSide) / 2), width: share(markSide) }}>
          {mark}
        </span>}
      </div>}
      {showValue && <Snippet text={value} label={copyLabel} />}
    </div>
  );
}
