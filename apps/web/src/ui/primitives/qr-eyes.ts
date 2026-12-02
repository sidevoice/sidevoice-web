import { SIDEVOICE_TILE_BARS } from "../icons/Icons";

/* The QR's finder patterns ("eyes"), as QrCode draws them: each in two parts, the frame — a dark ring round a light one —
 * and the pupil, the 3×3 in the middle. A shape deforms them within the finder's modules and never past: the eye stays 7
 * modules, the pupil 3×3 two modules in, and on the eye's middle row and middle column a reader meets dark for the ring's
 * width, light up to the pupil, dark for three, light, dark (the 1:1:3:1:1 it finds the symbol by, the ring one module
 * wide unless eyeStroke says otherwise), whatever the shape does off them. Both looks draw `rounded` frames and pupils
 * (eyeRing and eyeCentre their radii), the ring a module wide; every other shape is the catalogue's editor's (T49), to try:
 *   frames — rounded (eyeRing); square; circle; squircle (|x|⁴ + |y|⁴); round-out (round outside, square inside); tile (the
 *            mark's corners, markCorner of its side); leaf (sharp at the eye's outer corner and at the one facing the
 *            symbol's centre — it points at the centre and away —, round at the other two); drop (round but at the corner
 *            facing the centre: a drop pointing at it); shield (a flat side out, its point toward the centre: down for the
 *            top eyes, up for the bottom one); pill (straight sides, its top and bottom half ellipses); cut (chamfered
 *            corners); notched (corners cut in, round); double (two thin rings for one); dotted (a dot a ring module); sound
 *            (the circle broken at the diagonals into round-ended arcs, like waves going out);
 *   pupils — rounded (eyeCentre); square; circle; squircle; leaf and drop (as the frames'); diamond (sides bowed out a
 *            little); cut; notched; cross; dots (one a module); bars (three, full height); sound (three level bars); wave
 *            (five, tallest in the middle); logo (the brand tile's five bars, read from its file, the fourth in the accent).
 * Where a shape's light is thin (bars, double, dots) it is thinner than a pixel as the app draws a QR: wider, readers lose
 * the run (T49's decoder runs). Some shapes a reader finds less well or not at all: Primitives/QrCode › Eye shapes reads
 * each back.
 *
 * Every corner nests by one rule (nestedRadius, as the UI's buttons): a corner round another, a gap away, with a border on
 * its inside edge, is concentric with it at the inner radius + the gap + the border. The tile's corners (QrCode's
 * `card: "nested"`) are each eye's outer corner radius + the quiet zone, and the mark's white ring the mark's corner + its
 * gap. A frame's outer corner radius (frameCorner) is the circle's quarter it is drawn with where it has one (rounded,
 * circle, tile, drop, shield, round-out, double, sound; a dot's for the dotted ring; 0 where the corner is sharp: square,
 * leaf); where it has none (a squircle, an ellipse's quarter, a chamfer, a notch) it is the largest circle's quarter that
 * still holds the outline (containingRadius): the two touch, so the white is the quiet zone wide there and along the
 * sides, and no narrower anywhere (wider where such an outline leaves the circle). */

/** Numbers in a path, short: at most three decimals, no trailing zeros, no leading one (".5", "-.9"). */
export const n = (value: number) => String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, "$1.");

/** A corner's radii, across and down: a quarter of an ellipse (of a circle where they are equal; sharp at 0). */
type Corner = readonly [rx: number, ry: number];

/** A rectangle with round corners, each its own (top-left, top-right, bottom-right, bottom-left), clockwise, as a closed
 *  path. */
export function rect(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: readonly Corner[]) {
  const a = ([rx, ry]: Corner, dx: number, dy: number) => `a${n(rx)} ${n(ry)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `M${n(x + tl[0])} ${n(y)}h${n(w - tl[0] - tr[0])}${a(tr, tr[0], tr[1])}v${n(h - tr[1] - br[1])}${a(br, -br[0], br[1])}`
    + `h${n(br[0] + bl[0] - w)}${a(bl, -bl[0], -bl[1])}v${n(bl[1] + tl[1] - h)}${a(tl, tl[0], -tl[1])}z`;
}

/** A rectangle with round corners (radius `r`), clockwise, as a closed path. */
export const roundRect = (x: number, y: number, w: number, h: number, r: number) => rect(x, y, w, h, [[r, r], [r, r], [r, r], [r, r]]);

/** A closed polygon through `points`. */
const polygon = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;

/** A circle round (cx, cy), as two half circles. */
const circle = (cx: number, cy: number, r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** A superellipse round (cx, cy), |x|ᵖ + |y|ᵖ = aᵖ — a squircle at 4, a diamond at 1 —, as a polygon fine enough to look
 *  smooth at any size a QR is drawn. */
function superellipse(cx: number, cy: number, a: number, p: number) {
  return polygon(Array.from({ length: 72 }, (_, i) => {
    const t = (i / 72) * 2 * Math.PI, cos = Math.cos(t), sin = Math.sin(t);
    return [cx + a * Math.sign(cos) * Math.abs(cos) ** (2 / p), cy + a * Math.sign(sin) * Math.abs(sin) ** (2 / p)] as const;
  }));
}

/** The nested-radius rule (the UI's, as its buttons): a corner round another, `gap` away, with a border `border` wide on
 *  its inside edge, is concentric with it at this radius. The one place a QR's corners are nested: the tile's round its
 *  eyes (the quiet zone the gap), the mark's white ring round the mark (markGap). */
export const nestedRadius = (inner: number, gap: number, border = 0) => inner + gap + border;

/** The largest radius a corner's circle quarter can have and still hold every one of `points` (in the corner's own units:
 *  the corner at 0,0, the outline toward +x and +y): an outline's effective corner radius where it is not a circle's
 *  quarter. A point is held where it is past the quarter (x or y at least r) or within it (no farther than r from r,r);
 *  the held region is convex, so an outline's straight pieces are held where their ends are. By halving. */
function containingRadius(points: readonly (readonly [number, number])[]) {
  const holds = (r: number) => points.every(([x, y]) => x >= r || y >= r || Math.hypot(x - r, y - r) <= r + 1e-9);
  let low = 0, high = 3.5;
  for (let i = 0; i < 40; i++) { const r = (low + high) / 2; if (holds(r)) low = r; else high = r; }
  return low;
}

/** A quarter of a curve, as points in its corner's units, every degree: `at(t)` for t from 0 to a right angle. */
const quarterOf = (at: (t: number) => readonly [number, number]) => Array.from({ length: 91 }, (_, i) => at((i / 90) * (Math.PI / 2)));

/** The finder patterns' frames (see above). */
export const QR_EYE_FRAMES = ["rounded", "square", "circle", "squircle", "round-out", "tile", "leaf", "drop", "shield", "pill", "cut", "notched", "double", "dotted", "sound"] as const;
export type QrEyeFrame = (typeof QR_EYE_FRAMES)[number];

/** The finder patterns' pupils (see above). */
export const QR_EYE_PUPILS = ["rounded", "square", "circle", "squircle", "leaf", "drop", "diamond", "cut", "notched", "cross", "dots", "bars", "sound", "wave", "logo"] as const;
export type QrEyePupil = (typeof QR_EYE_PUPILS)[number];

/** The three finder patterns, in the order they are drawn. */
export const QR_EYES = ["top-left", "top-right", "bottom-left"] as const;
export type QrEye = (typeof QR_EYES)[number];

/** The ring's width, in modules: a module, the standard's, unless the editor asks thinner or heavier (eyeStroke). */
export const QR_EYE_STROKE = { min: 0.6, max: 1.4, standard: 1 } as const;

/** What of QrCode's tuning an eye is drawn with. */
export type EyeParts = { eyeFrame: QrEyeFrame; eyePupil: QrEyePupil; eyeRing: number; eyeCentre: number; eyeStroke: number; markCorner: number };

/** An eye's corners (QR_EYES' order) in the order a rectangle's go round — top-left, top-right, bottom-right, bottom-left —:
 *  which is its outer corner (the symbol's), and which faces the symbol's centre (the opposite one). */
const outerOf = (eye: number) => [0, 1, 3][eye];
const facingOf = (eye: number) => (outerOf(eye) + 2) % 4;

/** Four corners, each round (radius r) unless `sharp` says it is sharp. */
const corners = (r: number, sharp: (corner: number) => boolean): Corner[] => [0, 1, 2, 3].map((i) => (sharp(i) ? [0, 0] : [r, r]) as Corner);

/** The light between two of the sound frame's arcs, in modules (where they come nearest, end to end). */
const SOUND_GAP = 0.7;

/** A frame: its path for eye `eye` with its top-left at (x, y), the ring `w` wide, filled even-odd (its outside and inside
 *  one path) unless it says nonzero (the dotted ring's dots, which overlap past a module and must not leave light where they
 *  do); and the radius of its outer corner (the symbol's), for the corners nested round it. */
type FrameShape = { draw(eye: number, x: number, y: number, parts: EyeParts, w: number): string; corner(eye: number, parts: EyeParts, w: number): number; rule?: "nonzero" };

/** A ring of two rounded squares, the outside's radius `r`, the inside `w` in and concentric with it. */
const ring = (x: number, y: number, r: number, w: number) => roundRect(x, y, 7, 7, r) + roundRect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, Math.max(r - w, 0));

/** The shield, pointing down in its own 7 units (its flat side up), flipped for the bottom eye so it points up, toward the
 *  centre: top corners round (radius 1), straight sides to the middle row, two arcs to the point; the inside `w` in. */
function shield(x: number, y: number, flip: boolean, w: number) {
  const Y = (v: number) => y + (flip ? 7 - v : v), s = (sweep: number) => (flip ? 1 - sweep : sweep);
  const outline = (inset: number, r: number, arc: number) => {
    const left = inset, right = 7 - inset, top = inset, tip = 7 - inset;
    return `M${n(x + left + r)} ${n(Y(top))}H${n(x + right - r)}A${n(r)} ${n(r)} 0 0 ${s(1)} ${n(x + right)} ${n(Y(top + r))}V${n(Y(3.5))}`
      + `A${n(arc)} ${n(arc)} 0 0 ${s(1)} ${n(x + 3.5)} ${n(Y(tip))}A${n(arc)} ${n(arc)} 0 0 ${s(1)} ${n(x + left)} ${n(Y(3.5))}V${n(Y(top + r))}`
      + `A${n(r)} ${n(r)} 0 0 ${s(1)} ${n(x + left + r)} ${n(Y(top))}z`;
  };
  return outline(0, 1, 4.5) + outline(w, Math.max(1 - w, 0), 4.5 - w);
}

/** A chamfered square, `size` wide at (x, y), its corners cut `c` along each side. */
const chamfered = (x: number, y: number, size: number, c: number) =>
  polygon([[x + c, y], [x + size - c, y], [x + size, y + c], [x + size, y + size - c], [x + size - c, y + size], [x + c, y + size], [x, y + size - c], [x, y + c]]);

/** A square `size` wide at (x, y) whose corners are cut in by circles of radius `k`, each centred `inset` out from a corner
 *  along its diagonal (0: on the corner; a ring's inside: on its outside's corner, so its notches are concentric). */
function notchedSquare(x: number, y: number, size: number, k: number, inset = 0) {
  // Where each notch's circle crosses this square's sides, from its corner along them.
  const a = Math.max(Math.sqrt(Math.max(k * k - inset * inset, 0)) - inset, 0), x1 = x + size, y1 = y + size;
  const arc = (toX: number, toY: number) => `A${n(k)} ${n(k)} 0 0 0 ${n(toX)} ${n(toY)}`;
  return `M${n(x + a)} ${n(y)}H${n(x1 - a)}${arc(x1, y + a)}V${n(y1 - a)}${arc(x1 - a, y1)}H${n(x + a)}${arc(x, y1 - a)}V${n(y + a)}${arc(x + a, y)}z`;
}

/** Each frame (see the top of this file). */
const FRAMES: Record<QrEyeFrame, FrameShape> = {
  rounded: { draw: (_, x, y, { eyeRing }, w) => ring(x, y, clamp(eyeRing, 0, 3.5), w), corner: (_, { eyeRing }) => clamp(eyeRing, 0, 3.5) },
  square: { draw: (_, x, y, __, w) => ring(x, y, 0, w), corner: () => 0 },
  circle: { draw: (_, x, y, __, w) => ring(x, y, 3.5, w), corner: () => 3.5 },
  squircle: {
    draw: (_, x, y, __, w) => superellipse(x + 3.5, y + 3.5, 3.5, 4) + superellipse(x + 3.5, y + 3.5, 3.5 - w, 4),
    // Its outline's top-left quarter (every degree: the drawn polygon's corners, every fifth, among them).
    corner: () => containingRadius(quarterOf((t) => [3.5 - 3.5 * Math.sqrt(Math.cos(t)), 3.5 - 3.5 * Math.sqrt(Math.sin(t))])),
  },
  "round-out": {
    // Square inside, unless a thin ring would put the inside's corner past the outside's round one (an even-odd sliver outside the
    // frame): then round just enough for it to stay within ((2.5 − w)√2 − r(√2 − 1) ≤ 2.5).
    draw: (_, x, y, __, w) => roundRect(x, y, 7, 7, 2.5) + roundRect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, Math.max(((2.5 - w) * Math.SQRT2 - 2.5) / (Math.SQRT2 - 1), 0)),
    corner: () => 2.5,
  },
  tile: { draw: (_, x, y, { markCorner }, w) => ring(x, y, 7 * clamp(markCorner, 0, 0.5), w), corner: (_, { markCorner }) => 7 * clamp(markCorner, 0, 0.5) },
  leaf: {
    draw: (eye, x, y, __, w) => {
      const sharp = (i: number) => i === outerOf(eye) || i === facingOf(eye);
      return rect(x, y, 7, 7, corners(3.5, sharp)) + rect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, corners(3.5 - w, sharp));
    },
    corner: () => 0,
  },
  drop: {
    draw: (eye, x, y, __, w) => {
      const sharp = (i: number) => i === facingOf(eye);
      return rect(x, y, 7, 7, corners(3.5, sharp)) + rect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, corners(3.5 - w, sharp));
    },
    corner: () => 3.5,
  },
  shield: { draw: (eye, x, y, __, w) => shield(x, y, eye === 2, w), corner: () => 1 },
  pill: {
    draw: (_, x, y, __, w) => {
      const every = (corner: Corner) => [corner, corner, corner, corner];
      return rect(x, y, 7, 7, every([3.5, 2.25])) + rect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, every([3.5 - w, 2.25 - w]));
    },
    corner: () => containingRadius(quarterOf((t) => [3.5 * (1 - Math.cos(t)), 2.25 * (1 - Math.sin(t))])),
  },
  cut: {
    // The inside's chamfer: the outside's moved in w square to it.
    draw: (_, x, y, __, w) => chamfered(x, y, 7, 1.6) + chamfered(x + w, y + w, 7 - 2 * w, Math.max(1.6 - w * (2 - Math.SQRT2), 0)),
    corner: () => containingRadius([[1.6, 0], [0, 1.6]]),
  },
  notched: {
    // The inside's notches round the same corners, w wider: the ring keeps its width round them.
    draw: (_, x, y, __, w) => notchedSquare(x, y, 7, 1.4) + notchedSquare(x + w, y + w, 7 - 2 * w, 1.4 + w, w),
    // The notch's circle bulges into the eye, away from the corner: its two ends are what the corner's quarter must hold.
    corner: () => containingRadius([[1.4, 0], [0, 1.4]]),
  },
  double: {
    // The ring as two, each two fifths of it, a fifth of light between.
    draw: (_, x, y, { eyeRing }, w) => {
      const r = clamp(eyeRing, 0, 3.5), at = (inset: number) => roundRect(x + inset, y + inset, 7 - 2 * inset, 7 - 2 * inset, Math.max(r - inset, 0));
      return at(0) + at(0.4 * w) + at(0.6 * w) + at(w);
    },
    corner: (_, { eyeRing }) => clamp(eyeRing, 0, 3.5),
  },
  dotted: {
    // A dot as wide as the ring on each of its modules, centred on the ring's middle line: six to a side.
    draw: (_, x, y, __, w) => {
      const step = (7 - w) / 6, at = (i: number) => w / 2 + i * step;
      const dots: string[] = [];
      for (let i = 0; i < 6; i++) dots.push(circle(x + at(i), y + at(0), w / 2), circle(x + at(6), y + at(i), w / 2), circle(x + at(6 - i), y + at(6), w / 2), circle(x + at(0), y + at(6 - i), w / 2));
      return dots.join("");
    },
    corner: (_, __, w) => w / 2,
    rule: "nonzero",
  },
  sound: {
    draw: (_, x, y, __, w) => {
      const cx = x + 3.5, cy = y + 3.5, outer = 3.5, inner = 3.5 - w, middle = 3.5 - w / 2, cap = w / 2;
      // Each arc's half, to its ends' centres: two neighbours' end centres are SOUND_GAP and a whole cap apart.
      const half = Math.PI / 4 - Math.asin((SOUND_GAP + 2 * cap) / (2 * middle));
      const at = (r: number, t: number) => `${n(cx + r * Math.cos(t))} ${n(cy + r * Math.sin(t))}`;
      return [0, 1, 2, 3].map((side) => {
        const from = (side * Math.PI) / 2 - half, to = (side * Math.PI) / 2 + half;
        return `M${at(outer, from)}A${n(outer)} ${n(outer)} 0 0 1 ${at(outer, to)}A${n(cap)} ${n(cap)} 0 0 1 ${at(inner, to)}`
          + `A${n(inner)} ${n(inner)} 0 0 0 ${at(inner, from)}A${n(cap)} ${n(cap)} 0 0 1 ${at(outer, from)}z`;
      }).join("");
    },
    corner: () => 3.5,
  },
};

/** The diamond pupil's exponent (superellipse): a square on its point, its sides bowed out a little. One with straight sides
 *  (1) half fills the 3×3, and paulmillr's qr read it on 5 of 11 real-length codes sharp and on none softened (T49). */
const DIAMOND = 1.3;

/** Bars side by side across the 3×3, centred on its middle row, the light between them `gap`: each bar's height. Round
 *  ended. With a third of a module of light, readers lost the pupil at three pixels a module (T49): the gaps are thinner. */
function bars(x: number, y: number, heights: readonly number[], gap: number) {
  const width = (3 - gap * (heights.length - 1)) / heights.length;
  return heights.map((tall, i) => roundRect(x + i * (width + gap), y + 1.5 - tall / 2, width, tall, width / 2)).join("");
}

/** The logo pupil: the brand tile's bars (SIDEVOICE_TILE_BARS, its file's own) as they stand, scaled together into the 3×3
 *  (their span, the tallest as tall as it), and the odd one out, the one whose fill no other bar has: the fourth, mustard. */
const LOGO = (() => {
  const all = SIDEVOICE_TILE_BARS;
  const left = Math.min(...all.map((bar) => bar.x)), top = Math.min(...all.map((bar) => bar.y));
  const wide = Math.max(...all.map((bar) => bar.x + bar.width)) - left, tall = Math.max(...all.map((bar) => bar.y + bar.height)) - top;
  const k = 3 / Math.max(wide, tall);
  const fills = all.map((bar) => bar.fill);
  const odd = fills.findIndex((fill) => fills.indexOf(fill) === fills.lastIndexOf(fill));
  return {
    bars: all.map((bar) => ({ x: (bar.x - left) * k + (3 - wide * k) / 2, y: (bar.y - top) * k + (3 - tall * k) / 2, w: bar.width * k, h: bar.height * k, r: bar.rx * k })),
    odd, accent: fills[odd],
  };
})();

/** The accent's colour unless set (QrTuning's `accent`): the brand tile's own odd bar's, read from its file (mustard). */
export const QR_ACCENT = LOGO.accent;

/** A pupil: what of eye `eye`'s pupil, its top-left at (x, y), is drawn in the pupil's colour, and what in the accent. */
type PupilShape = (eye: number, x: number, y: number, parts: EyeParts) => { own: string; accent?: string };

/** Each pupil (see the top of this file). */
const PUPILS: Record<QrEyePupil, PupilShape> = {
  rounded: (_, x, y, { eyeCentre }) => ({ own: roundRect(x, y, 3, 3, clamp(eyeCentre, 0, 1.5)) }),
  square: (_, x, y) => ({ own: roundRect(x, y, 3, 3, 0) }),
  circle: (_, x, y) => ({ own: roundRect(x, y, 3, 3, 1.5) }),
  squircle: (_, x, y) => ({ own: superellipse(x + 1.5, y + 1.5, 1.5, 4) }),
  leaf: (eye, x, y) => ({ own: rect(x, y, 3, 3, corners(1.5, (i) => i === outerOf(eye) || i === facingOf(eye))) }),
  drop: (eye, x, y) => ({ own: rect(x, y, 3, 3, corners(1.5, (i) => i === facingOf(eye))) }),
  diamond: (_, x, y) => ({ own: superellipse(x + 1.5, y + 1.5, 1.5, DIAMOND) }),
  cut: (_, x, y) => ({ own: chamfered(x, y, 3, 0.8) }),
  notched: (_, x, y) => ({ own: notchedSquare(x, y, 3, 0.7) }),
  // Its arms 1.4 wide: the middle row and column dark across, the corners light.
  cross: (_, x, y) => ({ own: polygon([[x + 0.8, y], [x + 2.2, y], [x + 2.2, y + 0.8], [x + 3, y + 0.8], [x + 3, y + 2.2], [x + 2.2, y + 2.2], [x + 2.2, y + 3], [x + 0.8, y + 3], [x + 0.8, y + 2.2], [x, y + 2.2], [x, y + 0.8], [x + 0.8, y + 0.8]]) }),
  dots: (_, x, y) => ({ own: [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => circle(x + i + 0.5, y + j + 0.5, 0.5))).join("") }),
  bars: (_, x, y) => ({ own: bars(x, y, [3, 3, 3], 0.15) }),
  sound: (_, x, y) => ({ own: bars(x, y, [2.2, 3, 2], 0.15) }),
  wave: (_, x, y) => ({ own: bars(x, y, [1.8, 2.4, 3, 2.4, 1.8], 0.12) }),
  logo: (_, x, y) => {
    const drawn = LOGO.bars.map((bar) => roundRect(x + bar.x, y + bar.y, bar.w, bar.h, bar.r));
    return { own: drawn.filter((_, i) => i !== LOGO.odd).join(""), accent: drawn[LOGO.odd] ?? "" };
  },
};

/** The ring's width the editor asked for, within what a reader still takes for a module's. */
const strokeOf = ({ eyeStroke }: EyeParts) => clamp(eyeStroke, QR_EYE_STROKE.min, QR_EYE_STROKE.max);

/** Eye `eye` (QR_EYES' order), its top-left at (x, y): its frame and the rule to fill it by, its pupil, and what of the pupil
 *  is in the accent ("" for none). */
export function drawEye(eye: number, x: number, y: number, parts: EyeParts) {
  const middle = PUPILS[parts.eyePupil] ?? PUPILS.rounded, shape = FRAMES[parts.eyeFrame] ?? FRAMES.rounded;
  const { own, accent = "" } = middle(eye, x + 2, y + 2, parts);
  const rule: "evenodd" | "nonzero" = shape.rule ?? "evenodd";
  return { frame: shape.draw(eye, x, y, parts, strokeOf(parts)), rule, pupil: own, accent };
}

/** Eye `eye`'s outer corner radius, in modules (the symbol's corner it sits in; see the top of this file). */
export const frameCorner = (eye: number, parts: EyeParts) => (FRAMES[parts.eyeFrame] ?? FRAMES.rounded).corner(eye, parts, strokeOf(parts));
