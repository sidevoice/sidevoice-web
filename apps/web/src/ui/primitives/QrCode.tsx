import { Fragment, useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { QrCodeDataType, encode } from "uqr";
import { Snippet } from "./Snippet";
import { QR_ACCENT, QR_EYES, drawEye, frameCorner, n, nestedRadius, roundRect, type QrEye, type QrEyeFrame, type QrEyePupil } from "./qr-eyes";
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
 * the catalogue's editor tries other shapes and colours for either, qr-eyes.ts). Every colour is fixed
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

/* The finder patterns ("eyes") are qr-eyes.ts's: their frames and pupils, each eye's outer corner, the nested-radius rule. */
export { QR_ACCENT, QR_EYES, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_EYE_STROKE, nestedRadius, type QrEye, type QrEyeFrame, type QrEyePupil } from "./qr-eyes";

/** How the tile's corners are rounded: `zone` (the looks'), no rounder than the quiet zone and the card's radius; `nested`
 *  (the catalogue's editor's), each corner concentric with what sits in it — an eye's outer corner, or the data's square
 *  corner at the bottom right — the quiet zone away (nestedRadius): the white the same width all round, corners included. */
export const QR_CARDS = ["zone", "nested"] as const;
export type QrCard = (typeof QR_CARDS)[number];

/** How the mark's white ring ends: `modules` (the looks'), whole modules left out (its edge a staircase); `smooth` (the
 *  editor's), a white rounded square concentric with the mark (nestedRadius: its corner + markGap) over the modules it cuts,
 *  those only partly under it drawn and cut by it. Either way every module under it counts as lost. */
export const QR_MARK_EDGES = ["modules", "smooth"] as const;
export type QrMarkEdge = (typeof QR_MARK_EDGES)[number];

/** Every part of how a symbol is drawn, beyond what it says: a look is a set of them (QR_LOOK_TUNING); the catalogue's QR
 *  editor changes them one by one (QrCode's `tuning`), and its Copy settings hands them back as they are here. */
export type QrTuning = {
  modules: QrModuleShape;
  /** The finder patterns' radii, in modules: the ring's outside (0 square … 3.5 round; its inside one less) and the
   *  centre's (0 square … 1.5 round). A round ring lost a reader the symbol sooner on a rough frame (T43). */
  eyeRing: number;
  eyeCentre: number;
  /** The finder patterns' frame and pupil (qr-eyes.ts): the looks' are `rounded`, with eyeRing and eyeCentre; and the ring's
   *  width, in modules (QR_EYE_STROKE: 1, the standard's, in the looks; thinner or heavier to try). */
  eyeFrame: QrEyeFrame;
  eyePupil: QrEyePupil;
  eyeStroke: number;
  /** The modules in a radial gradient, the centre's colour to the edge's; off, the centre's throughout. */
  gradient: boolean;
  /** Colours over the tile's own (styles/components.css), as CSS colours: the modules' centre and edge, the eyes' frames
   *  and their pupils (the frames' unless set). A camera reads dark on the white: lighter than about 4:1 on it, a reader
   *  starts to miss them. */
  centre?: string;
  edge?: string;
  eye?: string;
  pupil?: string;
  /** One eye's frame or pupil in a colour of its own, over the eyes' (one pupil in mustard, as the tile has one mustard bar
   *  among the lila). */
  eyeColours?: Partial<Record<QrEye, { frame?: string; pupil?: string }>>;
  /** The accent: the logo pupil's fourth bar; unset, the brand tile's own (QR_ACCENT, mustard, about 2:1 on the white). */
  accent?: string;
  /** The mark's side as a share of the symbol's; unset, as large as the error correction affords within
   *  QR_MARK_MAX_SHARE (what the app draws). Set, it is drawn that size even past what the error correction mends. */
  markShare?: number;
  /** The mark's corners, a share of its side (QR_MARK_CORNER: an app icon's, the brand's tile's), and the ring of white
   *  round it, in modules (QR_MARK_GAP). */
  markCorner: number;
  markGap: number;
  /** The white round the symbol, in modules (QR_QUIET_ZONE, what the standard asks for). */
  quietZone: number;
  /** The tile's corners and the mark's white ring's edge (QR_CARDS, QR_MARK_EDGES): the looks' `zone` and `modules`. */
  card: QrCard;
  markEdge: QrMarkEdge;
};

/** What each look draws. */
export const QR_LOOK_TUNING: Record<QrLook, QrTuning> = {
  square: { modules: "square", eyeRing: 2, eyeCentre: 0.9, eyeFrame: "rounded", eyePupil: "rounded", eyeStroke: 1, gradient: true, markCorner: QR_MARK_CORNER, markGap: QR_MARK_GAP, quietZone: QR_QUIET_ZONE, card: "zone", markEdge: "modules" },
  rounded: { modules: "rounded", eyeRing: 2.25, eyeCentre: 1.1, eyeFrame: "rounded", eyePupil: "rounded", eyeStroke: 1, gradient: true, markCorner: QR_MARK_CORNER, markGap: QR_MARK_GAP, quietZone: QR_QUIET_ZONE, card: "zone", markEdge: "modules" },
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
  /** The catalogue's (its QR editor): the nested radii drawn over the tile, faint (qrGuides). The app never sets it. */
  guides?: boolean;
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
  const { centre, radius, straight } = badge(modules, side, corner, gap);
  return (x: number, y: number) => {
    // The point of the module nearest the centre, past the straight part of the mark's side.
    const dx = Math.max(x - centre, 0, centre - x - 1) - straight, dy = Math.max(y - centre, 0, centre - y - 1) - straight;
    // No radius (a square mark with no white round it): those whose inside is under the mark's square.
    return radius > 0 ? Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2 < radius * radius : dx < 0 && dy < 0;
  };
}

/** The mark's white ring as a rounded square round the symbol's centre: its corner nested round the mark's (nestedRadius:
 *  the mark's corner radius + the gap), its straight part the mark's, its half-side the mark's half + the gap. */
function badge(modules: number, side: number, corner: number, gap: number) {
  const radius = nestedRadius(side * corner, gap), straight = side / 2 - side * corner;
  return { centre: modules / 2, radius, straight, half: straight + radius };
}

/** The modules wholly under the mark's white ring (the smooth edge's: only those are left out, the rest cut by it). */
function underBadge(modules: number, side: number, corner: number, gap: number) {
  const { centre, radius, straight, half } = badge(modules, side, corner, gap);
  return (x: number, y: number) => {
    // The module's corner farthest from the centre (the ring is convex: it holds the module if it holds that).
    const fx = Math.max(Math.abs(x - centre), Math.abs(x + 1 - centre)), fy = Math.max(Math.abs(y - centre), Math.abs(y + 1 - centre));
    return fx <= half && fy <= half && Math.max(fx - straight, 0) ** 2 + Math.max(fy - straight, 0) ** 2 <= radius * radius;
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

/** For the catalogue's QR editor (its guides, its Copy settings): the tile's side and quiet zone, in modules; each eye's outer
 *  corner radius and the tile's four corners nested round them (cornersOf); and the mark's side, its corner radius and its
 *  white ring's (nestedRadius: the mark's corner + markGap). Null where there is no symbol. */
export function qrLayout(value: string, ecc: QrEcc, tuning: Partial<QrTuning> = {}, withMark = ecc === "Q" || ecc === "H") {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const parts = { ...QR_LOOK_TUNING.square, ...tuning };
  const modules = symbol.data.length, mark = withMark ? markFor(symbol, parts).side : 0;
  const { eyes, tile } = cornersOf(parts);
  return { side: modules + 2 * parts.quietZone, quietZone: parts.quietZone, modules, eyes, tile,
    mark: mark ? { side: mark, corner: mark * parts.markCorner, ring: badge(modules, mark, parts.markCorner, parts.markGap).radius } : null };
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

/** A dot's radius, in modules: a tenth of a module between two dots. */
const DOT = 0.45;

type Symbol = {
  modules: number;
  /** The modules, as one path. */
  path: string;
  /** The three finder patterns (QR_EYES' order), each its frame (to fill even-odd) and its pupil; and what of the pupils is
   *  in the accent (the logo pupil's odd bar; "" for none). */
  eyes: { frame: string; rule: "evenodd" | "nonzero"; pupil: string }[];
  accent: string;
  /** The mark's side, in modules; 0 for no mark. */
  mark: number;
  /** The mark's white ring drawn over the modules it cuts (the smooth edge's); "" for none. */
  badge: string;
  /** The tile's corners nested round what sits in them (the nested card's), in modules: top-left, top-right, bottom-right,
   *  bottom-left. */
  corners: number[];
};

/** Each eye's outer corner radius (QR_EYES' order), and the tile's four corners nested round them the quiet zone away
 *  (nestedRadius): the top-left, top-right and bottom-left round their eyes', the bottom-right round the data's square
 *  corner (0). The tile's hairline is a shadow outside its edge, which a browser rounds the same way: no border inside it. */
function cornersOf(tuning: QrTuning) {
  const eyes = QR_EYES.map((_, eye) => frameCorner(eye, tuning));
  return { eyes, tile: [eyes[0], eyes[1], 0, eyes[2]].map((inner) => nestedRadius(inner, tuning.quietZone)) };
}

/** The symbol as drawn with a look's parts, in the tile's units (the quiet zone round it). Null where there is none. */
function draw(value: string, ecc: QrEcc, tuning: QrTuning, withMark: boolean): Symbol | null {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const { data } = symbol;
  const modules = data.length;
  const mark = withMark ? markFor(symbol, tuning).side : 0;
  // The modules the mark's white ring leaves out: every one it touches, or (its smooth edge) every one wholly under it, the
  // ring then drawn over those it cuts.
  const smooth = mark > 0 && tuning.markEdge === "smooth";
  const covered = !mark ? () => false : (smooth ? underBadge : ringed)(modules, mark, tuning.markCorner, tuning.markGap);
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
  // The finder patterns, in QR_EYES' order: each frame, and its pupil inside the light ring (qr-eyes.ts).
  const drawn = [[0, 0], [modules - 7, 0], [0, modules - 7]].map(([x, y], eye) => drawEye(eye, x + Z, y + Z, tuning));
  const ring = smooth ? badge(modules, mark, tuning.markCorner, tuning.markGap) : null;
  return {
    modules, path, mark, eyes: drawn.map(({ frame, rule, pupil }) => ({ frame, rule, pupil })), accent: drawn.map(({ accent }) => accent).join(""),
    badge: ring ? roundRect(Z + ring.centre - ring.half, Z + ring.centre - ring.half, 2 * ring.half, 2 * ring.half, ring.radius) : "",
    corners: cornersOf(tuning).tile,
  };
}

/** The nested radii over a tile (the editor's guides), in its units: at each of its corners the circle's quarter what sits
 *  there is drawn with (an eye's outer corner; the data's square corner, a dot) and the tile's own, concentric with it the
 *  quiet zone out; at the mark's corners its own and its white ring's. `inner` the quarters inside, `outer` those round them. */
function qrGuides(modules: number, mark: number, parts: QrTuning) {
  const Z = parts.quietZone, side = modules + 2 * Z, { eyes, tile } = cornersOf(parts);
  // A quarter of a circle round (cx, cy), radius r, in the quadrant (sx, sy) points to; a dot where there is no radius.
  const quarter = (cx: number, cy: number, r: number, sx: number, sy: number) => (r > 0
    ? `M${n(cx + sx * r)} ${n(cy)}A${n(r)} ${n(r)} 0 0 ${sx * sy > 0 ? 1 : 0} ${n(cx)} ${n(cy + sy * r)}` : `M${n(cx - 0.15)} ${n(cy)}a.15 .15 0 1 0 .3 0a.15 .15 0 1 0 -.3 0`);
  // The tile's corners, top-left, top-right, bottom-right, bottom-left: which way each points, and what sits in it.
  const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, within = [eyes[0], eyes[1], 0, eyes[2]];
  let inner = "", outer = "";
  at.forEach(([sx, sy], i) => {
    const offset = Z + within[i], cx = sx < 0 ? offset : side - offset, cy = sy < 0 ? offset : side - offset;
    inner += quarter(cx, cy, within[i], sx, sy);
    outer += quarter(cx, cy, tile[i], sx, sy);
  });
  if (mark) {
    const from = Z + (modules - mark) / 2, to = from + mark, corner = mark * parts.markCorner, ring = badge(modules, mark, parts.markCorner, parts.markGap).radius;
    for (const [sx, sy] of at) {
      const cx = sx < 0 ? from + corner : to - corner, cy = sy < 0 ? from + corner : to - corner;
      inner += quarter(cx, cy, corner, sx, sy);
      outer += quarter(cx, cy, ring, sx, sy);
    }
  }
  return { inner, outer };
}

/** For the catalogue's QR editor (Eye shapes' grid): one eye drawn alone, `size` pixels wide, on a white tile of its own in
 *  the tile's colours (the stylesheet's, the tuning's over them, the eye's own over those); no symbol round it. */
export function QrEyeSwatch({ tuning, eye = "top-left", size = 44 }: { tuning?: Partial<QrTuning>; eye?: QrEye; size?: number }) {
  const parts = { ...QR_LOOK_TUNING.square, ...tuning };
  const { frame, rule, pupil, accent } = drawEye(QR_EYES.indexOf(eye), 0, 0, parts);
  const own = (part: "frame" | "pupil") => { const fill = parts.eyeColours?.[eye]?.[part]; return fill ? { fill } : undefined; };
  return <div className="ui-qr-tile" aria-hidden="true" style={{ "--ui-qr-size": `${size}px`, "--ui-qr-eye": parts.eye, "--ui-qr-pupil": parts.pupil } as CSSProperties}>
    <svg viewBox="-0.5 -0.5 8 8" focusable="false">
      <path className="ui-qr-eyes" d={frame} fillRule={rule} style={own("frame")} />
      <path className="ui-qr-pupils" d={pupil} style={own("pupil")} />
      {accent && <path className="ui-qr-accent" d={accent} fill={parts.accent || QR_ACCENT} />}
    </svg>
  </div>;
}

export function QrCode({ value, ecc = "L", mark, look = "square", tuning, guides = false, size = 192, label, showValue = true, copyLabel, className }: QrCodeProps) {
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
  // One eye's frame or pupil in a colour of its own: over the stylesheet's rule (a style wins over it, an attribute would not).
  const own = (eye: number, part: "frame" | "pupil") => { const fill = parts.eyeColours?.[QR_EYES[eye]]?.[part]; return fill ? { fill } : undefined; };
  // The nested card's corners, as shares of the side (a square tile: each a circle's quarter).
  const radius = symbol && parts.card === "nested" ? symbol.corners.map(share).join(" ") : undefined;
  return (
    <div className={cn("ui-qr", className)}>
      {/* A text too long for a QR code at its level draws no symbol: the text below still serves. */}
      {symbol && <div className="ui-qr-tile" data-look={look} data-modules={parts.modules} data-eye-frame={parts.eyeFrame} data-eye-pupil={parts.eyePupil}
        role="img" aria-label={label ?? uiText("ui.qrCode")}
        style={{ ...colours, "--ui-qr-size": `${pixels}px`, "--ui-qr-zone": share(zone), "--ui-qr-radius": radius } as CSSProperties}>
        <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false">
          <defs>
            {/* Noche in the centre to berenjena at the symbol's corners (the tile's colours). */}
            <radialGradient id={`${id}-modules`} gradientUnits="userSpaceOnUse" cx={side / 2} cy={side / 2} r={n((symbol.modules / 2) * Math.SQRT2)}>
              <stop offset="0.3" style={{ stopColor: "var(--ui-qr-deep)" }} />
              <stop offset="1" style={{ stopColor: "var(--ui-qr-edge)" }} />
            </radialGradient>
          </defs>
          <path className="ui-qr-modules" d={symbol.path} fill={`url(#${id}-modules)`} shapeRendering={parts.modules === "square" ? "crispEdges" : undefined} />
          {/* The mark's white ring, its smooth edge (the editor's): over the modules it cuts. */}
          {symbol.badge && <path className="ui-qr-badge" d={symbol.badge} fill="#ffffff" />}
          {/* Each eye, its frame and its pupil; square ones sharp as square modules are, every other shape a curve. */}
          {symbol.eyes.map(({ frame, rule, pupil }, eye) => <Fragment key={eye}>
            <path className="ui-qr-eyes" d={frame} fillRule={rule} style={own(eye, "frame")} shapeRendering={parts.eyeFrame === "square" ? "crispEdges" : undefined} />
            <path className="ui-qr-pupils" d={pupil} style={own(eye, "pupil")} shapeRendering={parts.eyePupil === "square" ? "crispEdges" : undefined} />
          </Fragment>)}
          {/* The accent (the editor's alone): its colour spelt here, the brand tile's own odd bar's unless set. */}
          {symbol.accent && <path className="ui-qr-accent" d={symbol.accent} fill={parts.accent || QR_ACCENT} fillRule="evenodd" />}
        </svg>
        {/* The mark on its square, centred, its edges between modules. */}
        {markSide > 0 && <span className="ui-qr-mark" aria-hidden="true"
          style={{ left: share((side - markSide) / 2), top: share((side - markSide) / 2), width: share(markSide) }}>
          {mark}
        </span>}
        {/* The editor's guides, over everything: the eyes' and the mark's corners (the accent's ink), the tile's and the white
            ring's nested round them (the voice's). */}
        {guides && (() => {
          const { inner, outer } = qrGuides(symbol.modules, markSide, parts);
          return <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false" opacity={0.6} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <path d={inner} fill="none" stroke="var(--sv-voice)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            <path d={outer} fill="none" stroke="var(--sv-accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          </svg>;
        })()}
      </div>}
      {showValue && <Snippet text={value} label={copyLabel} />}
    </div>
  );
}
