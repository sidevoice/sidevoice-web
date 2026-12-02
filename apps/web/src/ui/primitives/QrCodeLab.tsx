import { Fragment, useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { QR_FINAL } from "./QrCode";
import { n } from "./qr-eyes";
import { QR_ACCENT, QR_EYES, frameShape, pupilShape, strokeOf, type QrEye, type QrEyeFrame, type QrEyePupil } from "./qr-eye-shapes";
import { MARK_MIN_SIDE, QrTile, badge, cornersOf, drawSymbol, encoded, levelOf, markFits, roundedRun, widestMark, type Encoded, type QrDrawing, type QrEcc, type RunShape } from "./qr-symbol";
import { cn } from "../lib/cn";
import { uiText } from "../text";

/* The catalogue's QR editor (T48, T49; Primitives/QrCode › Editor and › Eye shapes): the same symbol as QrCode draws, drawn
 * any other way, to try — the modules square, rounded or dots; fifteen frames and fifteen pupils for the eyes (qr-eye-shapes.ts),
 * the ring's width, colours for each part and each eye, a gradient; the mark's size, corners, white ring and its edge; the
 * quiet zone and the tile's corners; any level; the nested radii drawn over it. The operator closed the product's look with it
 * (QR_FINAL, T54): QrCode draws that and nothing else, and this is the catalogue's alone — the app never draws it, so its
 * code (the shapes, the colours, the guides) is not in the app's bundle: QrCode's files never name this one or the shapes', and
 * the barrel's export of it is shaken out (the app's build has none of it: T54). Unset, every part is the product's
 * (QR_FINAL_TUNING), and drawn so it draws exactly what QrCode does (QrCodeLab.test.tsx). */

/** The shapes a module can take: square (sharp), rounded (a row's runs joined, their ends round: the product's), dots (one per
 *  module). */
export const QR_MODULE_SHAPES = ["square", "rounded", "dots"] as const;
export type QrModuleShape = (typeof QR_MODULE_SHAPES)[number];

/** How the tile's corners are rounded: `nested` (the product's), each corner concentric with what sits in it — an eye's outer
 *  corner, or the data's square corner at the bottom right — the quiet zone away (nestedRadius); `zone`, no rounder than the
 *  quiet zone and the card's radius (the old looks'). */
export const QR_CARDS = ["zone", "nested"] as const;
export type QrCard = (typeof QR_CARDS)[number];

/** How the mark's white ring ends: `smooth` (the product's), a white rounded square concentric with the mark (its corner +
 *  markGap) over the modules it cuts, those only partly under it drawn and cut by it; `modules` (the old looks'), whole
 *  modules left out (its edge a staircase). Either way every module under it counts as lost. */
export const QR_MARK_EDGES = ["modules", "smooth"] as const;
export type QrMarkEdge = (typeof QR_MARK_EDGES)[number];

/** Every part of how a symbol is drawn, beyond what it says: the editor changes them one by one, and its Copy settings hands
 *  them back as they are here. */
export type QrTuning = {
  modules: QrModuleShape;
  /** The rounded frame's and double ring's radius, in modules (0 square … 3.5 round; its inside one less), and the rounded
   *  pupil's (0 square … 1.5 round). A round ring lost a reader the symbol sooner on a rough frame (T43). */
  eyeRing: number;
  eyeCentre: number;
  /** The finder patterns' frame and pupil (qr-eye-shapes.ts), and the ring's width, in modules (QR_EYE_STROKE: 1, the
   *  standard's and the product's; thinner or heavier to try). */
  eyeFrame: QrEyeFrame;
  eyePupil: QrEyePupil;
  eyeStroke: number;
  /** The modules in a radial gradient, the centre's colour to the edge's; off, the centre's throughout. */
  gradient: boolean;
  /** Colours over the product's (the stylesheet's berenjena, --ui-qr-ink), as CSS colours: the modules' centre and edge, the
   *  eyes' frames and their pupils (the frames' unless set). A camera reads dark on the white: lighter than about 4:1 on it, a
   *  reader starts to miss them. */
  centre?: string;
  edge?: string;
  eye?: string;
  pupil?: string;
  /** One eye's frame or pupil in a colour of its own, over the eyes' (one pupil in mustard, as the tile has one mustard bar
   *  among the lila). */
  eyeColours?: Partial<Record<QrEye, { frame?: string; pupil?: string }>>;
  /** The accent: the logo pupil's fourth bar; unset, the brand tile's own (QR_ACCENT, mustard, about 2:1 on the white). */
  accent?: string;
  /** The mark's side as a share of the symbol's; unset, as large as the error correction affords within QR_MARK_MAX_SHARE
   *  (what the app draws). Set, it is drawn that size even past what the error correction mends. */
  markShare?: number;
  /** The mark's corners, a share of its side, and the ring of white round it, in modules. */
  markCorner: number;
  markGap: number;
  /** The white round the symbol, in modules (the standard asks for four at least). */
  quietZone: number;
  /** The tile's corners and the mark's white ring's edge (QR_CARDS, QR_MARK_EDGES). */
  card: QrCard;
  markEdge: QrMarkEdge;
};

/** QR_FINAL as the editor's parts: all of it but the level, in one colour (the stylesheet's), so no gradient. */
function finalTuning(): QrTuning {
  const { ecc: _level, ...parts } = QR_FINAL;
  return { ...parts, gradient: false };
}

/** The product's look as the editor's parts: what an unset part is. Built by a call marked pure, so the app's build, which
 *  never reads it, keeps nothing of it (not even the reads of QR_FINAL's parts). */
export const QR_FINAL_TUNING: QrTuning = /* @__PURE__ */ finalTuning();

/* The eyes' shapes and colours, and the nested-radius rule, are qr-eye-shapes.ts's and qr-eyes.ts's. */
export { QR_ACCENT, QR_EYES, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_EYE_STROKE, type QrEye, type QrEyeFrame, type QrEyePupil } from "./qr-eye-shapes";
export { nestedRadius } from "./qr-eyes";
export { QR_MARK_MAX_SHARE, type QrEcc } from "./qr-symbol";

/** A dot's radius, in modules: a tenth of a module between two dots. */
const DOT = 0.45;

/** Each module shape's runs. */
const RUNS: Record<QrModuleShape, RunShape> = {
  square: (x, end, y, z) => `M${x + z} ${y + z}h${end - x}v1h${x - end}z`,
  rounded: roundedRun,
  // A dot per module, from its left: two half circles.
  dots: (x, end, y, z) => {
    let path = "";
    for (let at = x; at < end; at++) path += `M${n(at + z + 0.5 - DOT)} ${n(y + z + 0.5)}a${n(DOT)} ${n(DOT)} 0 1 0 ${n(2 * DOT)} 0a${n(DOT)} ${n(DOT)} 0 1 0 ${n(-2 * DOT)} 0z`;
    return path;
  },
};

/** Parts as QrCode's core draws them (the rounded run where a name is none of the shapes'). */
function drawingOf(t: QrTuning): QrDrawing {
  return { run: RUNS[t.modules] ?? roundedRun, frame: frameShape(t.eyeFrame), pupil: pupilShape(t.eyePupil), parts: t, stroke: strokeOf(t.eyeStroke),
    quietZone: t.quietZone, markCorner: t.markCorner, markGap: t.markGap, markEdge: t.markEdge, card: t.card };
}

/** The mark for a symbol: its side in modules (a whole, odd number; 0 for none) and whether the error correction affords it.
 *  Unless a share is asked for, the widest it affords (the app's). Only at Q or H. */
function markOf(symbol: Encoded, t: QrTuning): { side: number; fits: boolean } {
  if (t.markShare == null) return { side: widestMark(symbol, t.markCorner, t.markGap), fits: true };
  const level = levelOf(symbol.data);
  if (level !== "Q" && level !== "H") return { side: 0, fits: true };
  // Asked for: the odd side nearest that share, from the smallest to all but a module's border.
  const size = symbol.data.length;
  const side = Math.min(size - 2, Math.max(MARK_MIN_SIDE, 2 * Math.round((t.markShare * size - 1) / 2) + 1));
  return { side, fits: markFits(symbol, side, t.markCorner, t.markGap) };
}

/** For the editor (its guides, its Copy settings): the tile's side and quiet zone, in modules; each eye's outer corner radius
 *  and the tile's four corners nested round them; and the mark's side, its corner radius and its white ring's (nestedRadius:
 *  the mark's corner + markGap). Null where there is no symbol. */
export function qrLayout(value: string, ecc: QrEcc, tuning: Partial<QrTuning> = {}, withMark = ecc === "Q" || ecc === "H") {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const parts = { ...QR_FINAL_TUNING, ...tuning };
  const modules = symbol.data.length, mark = withMark ? markOf(symbol, parts).side : 0;
  const { eyes, tile } = cornersOf(drawingOf(parts));
  return { side: modules + 2 * parts.quietZone, quietZone: parts.quietZone, modules, eyes, tile,
    mark: mark ? { side: mark, corner: mark * parts.markCorner, ring: badge(modules, mark, parts.markCorner, parts.markGap).radius } : null };
}

/** For the editor: what a text's symbol is at a level, and what a mark in it may be — the widest the error correction affords
 *  on its own (`largest`, past QR_MARK_MAX_SHARE; 0 for none), the side drawn with `tuning`, and whether the error correction
 *  affords that one. Null where there is no symbol. */
export function qrMarkBudget(value: string, ecc: QrEcc, tuning: Partial<QrTuning> = {}) {
  const symbol = encoded(value, ecc);
  if (!symbol) return null;
  const parts = { ...QR_FINAL_TUNING, ...tuning };
  const drawn = markOf(symbol, parts);
  return { modules: symbol.data.length, version: symbol.version, level: levelOf(symbol.data), largest: widestMark(symbol, parts.markCorner, parts.markGap, symbol.data.length - 2), side: drawn.side, fits: drawn.fits };
}

/** The nested radii over a tile (the editor's guides), in its units: at each of its corners the circle's quarter what sits
 *  there is drawn with (an eye's outer corner; the data's square corner, a dot) and the tile's own, concentric with it the
 *  quiet zone out; at the mark's corners its own and its white ring's. `inner` the quarters inside, `outer` those round them. */
function qrGuides(modules: number, mark: number, parts: QrTuning) {
  const Z = parts.quietZone, side = modules + 2 * Z, { eyes, tile } = cornersOf(drawingOf(parts));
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

/** The colours a tile's symbol is drawn in, as custom properties on it: the parts' own, else the stylesheet's ink
 *  (--ui-qr-ink); the pupils the frames' unless set; no gradient, the centre's colour at the edge too. */
function coloursOf(parts: QrTuning) {
  return { "--ui-qr-deep": parts.centre || "var(--ui-qr-ink)", "--ui-qr-edge": parts.gradient ? parts.edge || "var(--ui-qr-ink)" : "var(--ui-qr-deep)",
    "--ui-qr-eye": parts.eye || "var(--ui-qr-ink)", "--ui-qr-pupil": parts.pupil || "var(--ui-qr-eye)" } as CSSProperties;
}

/** An eye's frame or pupil fill: its own colour where it has one (QrTuning's eyeColours), else the eyes' or the pupils'. */
const fillOf = (parts: QrTuning, eye: QrEye, part: "frame" | "pupil") => ({ fill: parts.eyeColours?.[eye]?.[part] || `var(--ui-qr-${part === "frame" ? "eye" : "pupil"})` });

/** Eye shapes' grid: one eye drawn alone, `size` pixels wide, on a white tile of its own in the parts' colours (the eye's own
 *  over them); no symbol round it. */
export function QrEyeSwatch({ tuning, eye = "top-left", size = 44 }: { tuning?: Partial<QrTuning>; eye?: QrEye; size?: number }) {
  const parts = { ...QR_FINAL_TUNING, ...tuning };
  const index = QR_EYES.indexOf(eye);
  const frame = frameShape(parts.eyeFrame), w = strokeOf(parts.eyeStroke);
  const { own, accent = "" } = pupilShape(parts.eyePupil)(index, 2, 2, parts);
  return <div className="ui-qr-tile" aria-hidden="true" style={{ ...coloursOf(parts), "--ui-qr-size": `${size}px` } as CSSProperties}>
    <svg viewBox="-0.5 -0.5 8 8" focusable="false">
      <path className="ui-qr-eyes" d={frame.draw(index, 0, 0, parts, w)} fillRule={frame.rule ?? "evenodd"} style={fillOf(parts, eye, "frame")} />
      <path className="ui-qr-pupils" d={own} style={fillOf(parts, eye, "pupil")} />
      {accent && <path className="ui-qr-accent" d={accent} fill={parts.accent || QR_ACCENT} />}
    </svg>
  </div>;
}

/** A mark only where the error correction can afford it: at Q or H. */
type Mark = { ecc?: "L" | "M"; mark?: never } | {
  ecc: "Q" | "H";
  /** What sits in the centre (the brand's tile, SidevoiceTile, as the product's): drawn as it is, filling its box. */
  mark?: ReactNode;
};

export type QrCodeLabProps = Mark & {
  /** What the symbol says. */
  value: string;
  /** The parts over the product's (QR_FINAL_TUNING). */
  tuning?: Partial<QrTuning>;
  /** The nested radii drawn over the tile, faint. */
  guides?: boolean;
  /** About how wide the tile is, in CSS pixels (192 by default), as QrCode's. */
  size?: number;
  /** Its name for a screen reader; "QR code" by default. */
  label?: string;
  className?: string;
};

/** The symbol drawn with any parts: the tile alone (no text under it). */
export function QrCodeLab({ value, ecc = "L", mark, tuning, guides = false, size = 192, label, className }: QrCodeLabProps) {
  // A mark is drawn only at Q or H, even where the types were got round; nothing to draw (`cond && <Logo />`), no ring.
  const marked = mark != null && mark !== false && mark !== "" && (ecc === "Q" || ecc === "H");
  // The parts, the editor's over the product's (a new object each render there: compared by what it says).
  const key = tuning ? JSON.stringify(tuning) : "";
  const parts = useMemo<QrTuning>(() => ({ ...QR_FINAL_TUNING, ...(key ? JSON.parse(key) as Partial<QrTuning> : {}) }), [key]);
  const symbol = useMemo(() => {
    const encoding = encoded(value, ecc);
    return encoding && drawSymbol(encoding, drawingOf(parts), marked ? markOf(encoding, parts).side : 0);
  }, [value, ecc, parts, marked]);
  // The gradient's id, the tile's own (useId's colons and guillemets are not an id's).
  const id = `ui-qr-${useId().replace(/[^\w-]/g, "")}`;
  if (!symbol) return null;
  const side = symbol.modules + 2 * parts.quietZone;
  // The editor's guides, over everything: the eyes' and the mark's corners (the voice's ink), the tile's and the white ring's
  // nested round them (the accent's).
  const overlay = guides && (() => {
    const { inner, outer } = qrGuides(symbol.modules, symbol.mark, parts);
    return <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" focusable="false" opacity={0.6} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <path d={inner} fill="none" stroke="var(--sv-voice)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <path d={outer} fill="none" stroke="var(--sv-accent)" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
    </svg>;
  })();
  return (
    <div className={cn("ui-qr", className)}>
      <QrTile symbol={symbol} size={size} label={label ?? uiText("ui.qrCode")} mark={mark} style={coloursOf(parts)} overlay={overlay || undefined}
        data-modules={parts.modules} data-eye-frame={parts.eyeFrame} data-eye-pupil={parts.eyePupil}>
        {/* The centre's colour to the edge's at the symbol's corners. */}
        {parts.gradient && <defs>
          <radialGradient id={`${id}-modules`} gradientUnits="userSpaceOnUse" cx={side / 2} cy={side / 2} r={n((symbol.modules / 2) * Math.SQRT2)}>
            <stop offset="0.3" style={{ stopColor: "var(--ui-qr-deep)" }} />
            <stop offset="1" style={{ stopColor: "var(--ui-qr-edge)" }} />
          </radialGradient>
        </defs>}
        <path className="ui-qr-modules" d={symbol.path} fill={parts.gradient ? `url(#${id}-modules)` : undefined} style={parts.gradient ? undefined : { fill: "var(--ui-qr-deep)" }}
          shapeRendering={parts.modules === "square" ? "crispEdges" : undefined} />
        {symbol.badge && <path className="ui-qr-badge" d={symbol.badge} fill="#ffffff" />}
        {/* Each eye, its frame and its pupil; square ones sharp as square modules are, every other shape a curve. */}
        {symbol.eyes.map(({ frame, rule, pupil }, eye) => <Fragment key={eye}>
          <path className="ui-qr-eyes" d={frame} fillRule={rule} style={fillOf(parts, QR_EYES[eye], "frame")} shapeRendering={parts.eyeFrame === "square" ? "crispEdges" : undefined} />
          <path className="ui-qr-pupils" d={pupil} style={fillOf(parts, QR_EYES[eye], "pupil")} shapeRendering={parts.eyePupil === "square" ? "crispEdges" : undefined} />
        </Fragment>)}
        {/* The accent (the logo pupil's): its colour spelt here, the brand tile's own odd bar's unless set. */}
        {symbol.accent && <path className="ui-qr-accent" d={symbol.accent} fill={parts.accent || QR_ACCENT} fillRule="evenodd" />}
      </QrTile>
    </div>
  );
}

