/* The QR's finder patterns ("eyes") as the product draws them, and the geometry every eye shape is drawn with. Each eye is
 * two parts, the frame — a dark ring round a light one — and the pupil, the 3×3 in the middle. A shape deforms them within
 * the finder's modules and never past: the eye stays 7 modules, the pupil 3×3 two modules in, and on the eye's middle row
 * and middle column a reader meets dark for the ring's width, light up to the pupil, dark for three, light, dark (the
 * 1:1:3:1:1 it finds the symbol by), whatever the shape does off them.
 *
 * The product's eye (the operator's close, T54; its frame a squircle since 2026-12-03, T55, for cohesion with the UI's
 * corners): a squircle frame — |x|⁴ + |y|⁴, straight-ish sides easing into round corners — a module wide, round a sound
 * pupil — three level bars, full height in the middle, round ended. The pill (T54's frame) stays here for the catalogue's
 * editor, which may try it and every other shape the helpers here draw.
 *
 * Every corner nests by one rule (nestedRadius, as the UI's buttons): a corner round another, a gap away, with a border on
 * its inside edge, is concentric with it at the inner radius + the gap + the border. The tile's corners are each eye's outer
 * corner radius + the quiet zone, and the mark's white ring the mark's corner + its gap. A frame's outer corner radius is the
 * circle's quarter it is drawn with where it has one; where it has none (the pill's ellipse, a squircle, a chamfer) it is the
 * largest circle's quarter that still holds the outline (containingRadius): the two touch, so the white is the quiet zone
 * wide there and along the sides, and no narrower anywhere. */

/** Numbers in a path, short: at most three decimals, no trailing zeros, no leading one (".5", "-.9"). */
export const n = (value: number) => String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, "$1.");

/** A corner's radii, across and down: a quarter of an ellipse (of a circle where they are equal; sharp at 0). */
export type Corner = readonly [rx: number, ry: number];

/** A rectangle with round corners, each its own (top-left, top-right, bottom-right, bottom-left), clockwise, as a closed
 *  path. */
export function rect(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: readonly Corner[]) {
  const a = ([rx, ry]: Corner, dx: number, dy: number) => `a${n(rx)} ${n(ry)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `M${n(x + tl[0])} ${n(y)}h${n(w - tl[0] - tr[0])}${a(tr, tr[0], tr[1])}v${n(h - tr[1] - br[1])}${a(br, -br[0], br[1])}`
    + `h${n(br[0] + bl[0] - w)}${a(bl, -bl[0], -bl[1])}v${n(bl[1] + tl[1] - h)}${a(tl, tl[0], -tl[1])}z`;
}

/** A rectangle with round corners (radius `r`), clockwise, as a closed path. */
export const roundRect = (x: number, y: number, w: number, h: number, r: number) => rect(x, y, w, h, [[r, r], [r, r], [r, r], [r, r]]);

/** The nested-radius rule (the UI's, as its buttons): a corner round another, `gap` away, with a border `border` wide on
 *  its inside edge, is concentric with it at this radius. The one place a QR's corners are nested: the tile's round its
 *  eyes (the quiet zone the gap), the mark's white ring round the mark (markGap). */
export const nestedRadius = (inner: number, gap: number, border = 0) => inner + gap + border;

/** The largest radius a corner's circle quarter can have and still hold every one of `points` (in the corner's own units:
 *  the corner at 0,0, the outline toward +x and +y): an outline's effective corner radius where it is not a circle's
 *  quarter. A point is held where it is past the quarter (x or y at least r) or within it (no farther than r from r,r);
 *  the held region is convex, so an outline's straight pieces are held where their ends are. By halving. */
export function containingRadius(points: readonly (readonly [number, number])[]) {
  const holds = (r: number) => points.every(([x, y]) => x >= r || y >= r || Math.hypot(x - r, y - r) <= r + 1e-9);
  let low = 0, high = 3.5;
  for (let i = 0; i < 40; i++) { const r = (low + high) / 2; if (holds(r)) low = r; else high = r; }
  return low;
}

/** A quarter of a curve, as points in its corner's units, every degree: `at(t)` for t from 0 to a right angle. */
export const quarterOf = (at: (t: number) => readonly [number, number]) => Array.from({ length: 91 }, (_, i) => at((i / 90) * (Math.PI / 2)));

/** What a shape may read beyond its own: the rounded frame's and pupil's radii and the mark's corners (the tile frame's), in
 *  modules. The product's shapes read none of them. */
export type EyeParts = { eyeRing: number; eyeCentre: number; markCorner: number };

/** A frame: its path for eye `eye` (0 top-left, 1 top-right, 2 bottom-left) with its top-left at (x, y), the ring `w` wide,
 *  filled even-odd (its outside and inside one path) unless it says nonzero (a ring of dots, which overlap past a module and
 *  must not leave light where they do); and the radius of its outer corner (the symbol's), for the corners nested round it. */
export type FrameShape = { draw(eye: number, x: number, y: number, parts: EyeParts, w: number): string; corner(eye: number, parts: EyeParts, w: number): number; rule?: "nonzero" };

/** A pupil: what of eye `eye`'s pupil, its top-left at (x, y), is drawn in the pupil's colour, and what in the accent. */
export type PupilShape = (eye: number, x: number, y: number, parts: EyeParts) => { own: string; accent?: string };

/** A closed polygon through `points`. */
export const polygon = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;

/** A superellipse round (cx, cy), |x|ᵖ + |y|ᵖ = aᵖ — a squircle at 4, a diamond at 1 —, as a polygon fine enough to look
 *  smooth at any size a QR is drawn. */
export function superellipse(cx: number, cy: number, a: number, p: number) {
  return polygon(Array.from({ length: 72 }, (_, i) => {
    const t = (i / 72) * 2 * Math.PI, cos = Math.cos(t), sin = Math.sin(t);
    return [cx + a * Math.sign(cos) * Math.abs(cos) ** (2 / p), cy + a * Math.sign(sin) * Math.abs(sin) ** (2 / p)] as const;
  }));
}

/** The product's frame: a squircle (|x|⁴ + |y|⁴) as wide as the eye, the inside the ring's width in and concentric with it.
 *  Its outer corner, for the corners nested round it, the largest circle's quarter that holds its outline's top-left quarter
 *  (every degree: the drawn polygon's corners, every fifth, among them). */
export const SQUIRCLE: FrameShape = {
  draw: (_, x, y, __, w) => superellipse(x + 3.5, y + 3.5, 3.5, 4) + superellipse(x + 3.5, y + 3.5, 3.5 - w, 4),
  corner: () => containingRadius(quarterOf((t) => [3.5 - 3.5 * Math.sqrt(Math.cos(t)), 3.5 - 3.5 * Math.sqrt(Math.sin(t))])),
};

/** The pill's corner: a quarter of an ellipse, across the eye's half and down most of it. */
const PILL_CORNER = [3.5, 2.25] as const;

/** T54's frame, now the catalogue's: a pill, straight sides, its top and bottom half ellipses; the inside the ring's width in
 *  and concentric with it. */
export const PILL: FrameShape = {
  draw: (_, x, y, __, w) => {
    const [rx, ry] = PILL_CORNER;
    const every = (corner: Corner) => [corner, corner, corner, corner];
    return rect(x, y, 7, 7, every([rx, ry])) + rect(x + w, y + w, 7 - 2 * w, 7 - 2 * w, every([rx - w, ry - w]));
  },
  corner: () => containingRadius(quarterOf((t) => [PILL_CORNER[0] * (1 - Math.cos(t)), PILL_CORNER[1] * (1 - Math.sin(t))])),
};

/** Bars side by side across the 3×3, centred on its middle row, the light between them `gap`: each bar's height. Round
 *  ended. With a third of a module of light, readers lost the pupil at three pixels a module (T49): the gaps are thinner. */
export function bars(x: number, y: number, heights: readonly number[], gap: number) {
  const width = (3 - gap * (heights.length - 1)) / heights.length;
  return heights.map((tall, i) => roundRect(x + i * (width + gap), y + 1.5 - tall / 2, width, tall, width / 2)).join("");
}

/** The product's pupil: sound, three level bars, the middle one full height (the 3×3's middle column whole). */
export const SOUND: PupilShape = (_, x, y) => ({ own: bars(x, y, [2.2, 3, 2], 0.15) });

/** Eye `eye`, its top-left at (x, y), drawn with `frame` round `pupil`, the ring `w` wide: its frame and the rule to fill it
 *  by, its pupil, and what of the pupil is in the accent ("" for none). */
export function drawEye(frame: FrameShape, pupil: PupilShape, eye: number, x: number, y: number, parts: EyeParts, w: number) {
  const { own, accent = "" } = pupil(eye, x + 2, y + 2, parts);
  const rule: "evenodd" | "nonzero" = frame.rule ?? "evenodd";
  return { frame: frame.draw(eye, x, y, parts, w), rule, pupil: own, accent };
}
