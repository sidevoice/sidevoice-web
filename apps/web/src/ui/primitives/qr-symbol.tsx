import { type CSSProperties, type ReactNode } from "react";
import { QrCodeDataType, encode } from "uqr";
import { drawEye, n, nestedRadius, roundRect, type EyeParts, type FrameShape, type PupilShape } from "./qr-eyes";

/* What QrCode (the product's look) and QrCodeLab (the catalogue's editor) share: a text's symbol, the mark's size the error
 * correction affords, the symbol drawn with a set of shapes, and the tile's box round it. Neither the product's shapes nor the
 * editor's are named here: each passes its own (QrDrawing), so what the editor alone draws stays in its own files.
 *
 * The symbol is the connector's own: uqr is Project Nayuki's qrcodegen, the encoder `pair-device` prints its terminal QR with,
 * so a code at a level draws the same modules in both (raised where a higher level fits in the same size, as qrcodegen's
 * encode_text does).
 *
 * A mark in the centre is a square with round corners that brings its own ground, with a ring of white round it; only error
 * correction brings back the modules under them, so only at Q or H. Its side is a whole, odd number of modules, centred on the
 * middle one: its straight edges land between modules. As large as the symbol allows, and no wider, ring and all, than
 * QR_MARK_MAX_SHARE of its side: every codeword with a module under the ring or the mark counts as lost (left white or under
 * the dark tile, a module reads right only by chance), and no Reed–Solomon block may lose more than two thirds of what it
 * mends (the third left over is for a smudge, a glare, a camera at an angle); nor may it cover a finder, the timing, the
 * format or the version. It may cover alignment patterns, as any logo does; a reader finds the grid by the others. The tests
 * hold the budget with ISO's own tables on every version at both levels (QrCode.test.tsx), and a real decoder reads the
 * product's look through it (design-system/qr-final.test.ts). */

export type QrEcc = "L" | "M" | "Q" | "H";

/** Pixels per module, at least: below three a camera at arm's length starts to miss them. */
export const MIN_MODULE_PX = 3;

/** The widest the mark may be, its ring included, as a share of the symbol's side: about a third, the logo's size in the
 *  operator's reference (T43). Where the error correction affords less, it is smaller. */
export const QR_MARK_MAX_SHARE = 0.36;

/** The smallest mark worth drawing, in modules: where even this does not fit (version 1, 21 modules), no mark. */
export const MARK_MIN_SIDE = 3;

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

export type Encoded = ReturnType<typeof encode>;

/** A text's symbol at a level, or null where it has none (no text; too long for a QR code at that level, some 2,900 bytes
 *  at L and less than half that at H). */
export function encoded(value: string, ecc: QrEcc): Encoded | null {
  if (!value) return null;
  try {
    return encode(value, { ecc, boostEcc: true, border: 0 });
  } catch {
    return null;
  }
}

/** The level a symbol is at: its format bits (the copy by the top-left finder), unmasked. uqr raises the level asked for
 *  where a higher one fits in the same size, and does not say so. */
export function levelOf(data: boolean[][]): QrEcc {
  const at = [...Array.from({ length: 6 }, (_, i) => data[i][8]), data[7][8], data[8][8], data[8][7], ...Array.from({ length: 6 }, (_, i) => data[8][5 - i])];
  const bits = at.reduce((sum, dark, i) => sum | (+dark << i), 0) ^ 0x5412;
  return (["M", "L", "H", "Q"] as const)[bits >> 13];
}

/** The mark's white ring as a rounded square round the symbol's centre: its corner nested round the mark's (nestedRadius:
 *  the mark's corner radius + the gap), its straight part the mark's, its half-side the mark's half + the gap. */
export function badge(modules: number, side: number, corner: number, gap: number) {
  const radius = nestedRadius(side * corner, gap), straight = side / 2 - side * corner;
  return { centre: modules / 2, radius, straight, half: straight + radius };
}

/** The modules a mark `side` modules wide in the symbol's centre takes, its ring of white included: every one whose square
 *  comes nearer than `gap` to the mark, a square with round corners (a share `corner` of its side), so the ring's corners
 *  are round too. What the budget counts lost, whatever the ring's edge. A module whose edge only touches the ring's (its
 *  straight sides run along module edges) is not under it, within EDGE: a share such as 0.15 is not exact in binary. */
export function ringed(modules: number, side: number, corner: number, gap: number) {
  const { centre, radius, straight } = badge(modules, side, corner, gap);
  return (x: number, y: number) => {
    // The point of the module nearest the centre, past the straight part of the mark's side.
    const dx = Math.max(x - centre, 0, centre - x - 1) - straight, dy = Math.max(y - centre, 0, centre - y - 1) - straight;
    // No radius (a square mark with no white round it): those whose inside is under the mark's square.
    return radius > 0 ? Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2 < radius * radius - EDGE : dx < -EDGE && dy < -EDGE;
  };
}

/** How near an edge counts as on it, in modules (or square modules, for a radius squared). */
const EDGE = 1e-9;

/** The modules wholly under the mark's white ring (its smooth edge's: only those are left out, the rest cut by it); one whose
 *  corner is on the ring's edge, within EDGE, is under it. */
function underBadge(modules: number, side: number, corner: number, gap: number) {
  const { centre, radius, straight, half } = badge(modules, side, corner, gap);
  return (x: number, y: number) => {
    // The module's corner farthest from the centre (the ring is convex: it holds the module if it holds that).
    const fx = Math.max(Math.abs(x - centre), Math.abs(x + 1 - centre)), fy = Math.max(Math.abs(y - centre), Math.abs(y + 1 - centre));
    return fx <= half + EDGE && fy <= half + EDGE && Math.max(fx - straight, 0) ** 2 + Math.max(fy - straight, 0) ** 2 <= radius * radius + EDGE;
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

/** Whether the error correction affords a mark `side` modules wide (corners a share `corner` of it, `gap` of white round it):
 *  only at Q or H. */
export function markFits(symbol: Encoded, side: number, corner: number, gap: number) {
  const level = levelOf(symbol.data);
  return (level === "Q" || level === "H") && affords(symbol, level, ringed(symbol.data.length, side, corner, gap));
}

/** The widest mark the error correction affords, its side in modules (a whole, odd number: centred on the middle module, its
 *  straight edges between modules; 0 for none, and at L or M), no wider than `widest` modules — unless given, as wide as its
 *  ring stays within QR_MARK_MAX_SHARE of the symbol (what the app draws). A wider mark never loses fewer codewords, so the
 *  widest is found by halving. */
export function widestMark(symbol: Encoded, corner: number, gap: number, widest = QR_MARK_MAX_SHARE * symbol.data.length - 2 * gap) {
  const level = levelOf(symbol.data);
  if (level !== "Q" && level !== "H") return 0;
  const fits = (side: number) => markFits(symbol, side, corner, gap);
  // Sides 2k + 1, from MARK_MIN_SIDE to the widest asked.
  let low = (MARK_MIN_SIDE - 1) / 2, high = Math.floor((widest - 1) / 2);
  if (high < low || !fits(2 * low + 1)) return 0;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(2 * middle + 1)) low = middle; else high = middle - 1;
  }
  return 2 * low + 1;
}

/** A run of dark modules along row `y`, from `x` to `end` (not included), as a path in the tile's units (`z`, the quiet zone,
 *  in from its edge); `dark(x, y)` says which modules are drawn round it. */
export type RunShape = (x: number, end: number, y: number, z: number, dark: (x: number, y: number) => boolean) => string;

/** Rounded (the product's): the row's run joined, from the middle of its left side, clockwise. Only its two ends can have a
 *  round corner (inside a run every module has one on each side): one where neither side it joins has a module — the run's
 *  end, and nothing above or below it there —; so a lone module is a dot, and a run ends round. */
export const roundedRun: RunShape = (x, end, y, z, dark) => {
  const last = end - 1, inner = end - x - 1;
  return `M${x + z} ${n(y + z + 0.5)}`
    + (!dark(x, y - 1) ? "a.5 .5 0 0 1 .5-.5" : "v-.5h.5") + `h${inner}`
    + (!dark(last, y - 1) ? "a.5 .5 0 0 1 .5 .5" : "h.5v.5")
    + (!dark(last, y + 1) ? "a.5 .5 0 0 1-.5 .5" : "v.5h-.5") + `h${-inner}`
    + (!dark(x, y + 1) ? "a.5 .5 0 0 1-.5-.5" : "h-.5v-.5")
    + "z";
};

/** How a symbol is drawn: the modules' runs, the eyes' frame and pupil (the ring `stroke` wide, with what of `parts` a shape
 *  reads), the white round the symbol (`quietZone`, in modules), the mark's corners (a share of its side) and the ring of white
 *  round it (`markGap`, in modules) with its edge — `smooth`, a white rounded square nested round the mark over the modules it
 *  cuts, or `modules`, whole modules left out —, and the tile's corners — `nested`, each concentric with what sits in it the
 *  quiet zone away, or `zone`, the stylesheet's (no rounder than the quiet zone). */
export type QrDrawing = {
  run: RunShape;
  frame: FrameShape;
  pupil: PupilShape;
  parts: EyeParts;
  stroke: number;
  quietZone: number;
  markCorner: number;
  markGap: number;
  markEdge: "smooth" | "modules";
  card: "nested" | "zone";
};

/** Each eye's outer corner radius (top-left, top-right, bottom-left), and the tile's four corners nested round them the
 *  quiet zone away (nestedRadius): the top-left, top-right and bottom-left round their eyes', the bottom-right round the
 *  data's square corner (0). The tile's hairline is a shadow outside its edge, which a browser rounds the same way: no border
 *  inside it. */
export function cornersOf({ frame, parts, stroke, quietZone }: QrDrawing) {
  const eyes = [0, 1, 2].map((eye) => frame.corner(eye, parts, stroke));
  return { eyes, tile: [eyes[0], eyes[1], 0, eyes[2]].map((inner) => nestedRadius(inner, quietZone)) };
}

export type DrawnSymbol = {
  modules: number;
  /** The white round the symbol, in modules. */
  quietZone: number;
  /** The modules, as one path. */
  path: string;
  /** The three finder patterns (top-left, top-right, bottom-left), each its frame (filled by its rule) and its pupil; and what
   *  of the pupils is in the accent ("" for none: the editor's logo pupil alone has one). */
  eyes: { frame: string; rule: "evenodd" | "nonzero"; pupil: string }[];
  accent: string;
  /** The mark's side, in modules; 0 for no mark. */
  mark: number;
  /** The mark's white ring drawn over the modules it cuts (the smooth edge's); "" for none. */
  badge: string;
  /** The nested card's corners, in modules: top-left, top-right, bottom-right, bottom-left; none for the stylesheet's. */
  corners?: number[];
};

/** The symbol drawn as `drawing` says, a mark `mark` modules wide in its centre (0 for none), in the tile's units (the quiet
 *  zone round it). */
export function drawSymbol({ data }: Encoded, drawing: QrDrawing, mark: number): DrawnSymbol {
  const modules = data.length;
  const { markCorner, markGap, quietZone: Z } = drawing;
  // The modules the mark's white ring leaves out: every one wholly under it (its smooth edge, then drawn over those it cuts),
  // or every one it touches.
  const smooth = mark > 0 && drawing.markEdge === "smooth";
  const covered = !mark ? () => false : (smooth ? underBadge : ringed)(modules, mark, markCorner, markGap);
  const inEye = (x: number, y: number) => (x < 7 || x >= modules - 7) && (y < 7 || y >= modules - 7) && !(x >= modules - 7 && y >= modules - 7);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < modules && y < modules && data[y][x] && !covered(x, y) && !inEye(x, y);
  let path = "";
  for (let y = 0; y < modules; y++) for (let x = 0; x < modules;) {
    if (!dark(x, y)) { x++; continue; }
    // A run along a row, from x to end.
    let end = x + 1;
    while (end < modules && dark(end, y)) end++;
    path += drawing.run(x, end, y, Z, dark);
    x = end;
  }
  // The finder patterns, each frame and its pupil inside the light ring.
  const drawn = [[0, 0], [modules - 7, 0], [0, modules - 7]].map(([x, y], eye) => drawEye(drawing.frame, drawing.pupil, eye, x + Z, y + Z, drawing.parts, drawing.stroke));
  const ring = smooth ? badge(modules, mark, markCorner, markGap) : null;
  return {
    modules, quietZone: Z, path, mark, eyes: drawn.map(({ frame, rule, pupil }) => ({ frame, rule, pupil })), accent: drawn.map(({ accent }) => accent).join(""),
    badge: ring ? roundRect(Z + ring.centre - ring.half, Z + ring.centre - ring.half, 2 * ring.half, 2 * ring.half, ring.radius) : "",
    corners: drawing.card === "nested" ? cornersOf(drawing).tile : undefined,
  };
}

/** The tile a symbol is drawn on: white (the stylesheet's), about `size` CSS pixels wide — a whole number of pixels per module,
 *  never fewer than MIN_MODULE_PX, never past its container —, an image named `label`; the symbol's own SVG (`children`, in
 *  module units, the quiet zone round it), the mark on its square in the centre, its edges between modules, and anything
 *  laid over it all (`overlay`). */
export function QrTile({ symbol, size, label, mark, style, overlay, children, ...data }: {
  symbol: DrawnSymbol; size: number; label: string; mark?: ReactNode; style?: CSSProperties; overlay?: ReactNode; children: ReactNode;
} & { [attribute: `data-${string}`]: string | undefined }) {
  const side = symbol.modules + 2 * symbol.quietZone;
  const share = (modules: number) => `${(modules / side) * 100}%`;
  const pixels = side * Math.max(MIN_MODULE_PX, Math.round(size / side));
  return (
    <div className="ui-qr-tile" role="img" aria-label={label} {...data}
      style={{ ...style, "--ui-qr-size": `${pixels}px`, "--ui-qr-zone": share(symbol.quietZone), "--ui-qr-radius": symbol.corners?.map(share).join(" ") } as CSSProperties}>
      <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false">{children}</svg>
      {symbol.mark > 0 && <span className="ui-qr-mark" aria-hidden="true"
        style={{ left: share((side - symbol.mark) / 2), top: share((side - symbol.mark) / 2), width: share(symbol.mark) }}>
        {mark}
      </span>}
      {overlay}
    </div>
  );
}
