import decodeQR from "qr/decode.js";
import type { QrTuning } from "@sidevoice/ui/primitives";

/* The catalogue's QR editor (QrCodeEditor.stories.tsx, Primitives/QrCode › Editor and › Eye shapes): what it needs beside
 * QrCodeLab itself. A sample pairing code of any length; the brand's colours for its pickers, and the eye presets in mustard;
 * the tile as drawn, back to one standalone SVG; and whether that SVG scans — rasterized in the page and read by paulmillr's
 * qr (one of the three decoders T43 and T48 checked the QR with, and the most lenient of them), sharp, small and softened. */

/** The brand's palette (sidevoice/brand-resources, color/palette.json): the editor's preset colours, each with its contrast on
 *  the tile's white. A module wants about 4:1 at least; lila and mostaza are there to see why not. */
export const BRAND_COLOURS = [
  { name: "Tinta", hex: "#1b1d24" },
  { name: "Noche", hex: "#2a1a40" },
  { name: "Berenjena", hex: "#4a2f6b" },
  { name: "Lila", hex: "#c9b6ec" },
  { name: "Mostaza", hex: "#e0a82e" },
] as const;

const brand = (name: (typeof BRAND_COLOURS)[number]["name"]) => BRAND_COLOURS.find((colour) => colour.name === name)!.hex;

/** The operator's base while he looked for the look (T49, from the editor's Copy settings, 2026-12-02): square modules noche
 *  to berenjena, rounded eyes (ring radius 2.5, centre 1, the ring a module wide) in berenjena, the mark's corners 0.18 with
 *  three modules of white round it, eight of quiet zone, at Q; with the corners nested round what sits in them (the tile's
 *  round its eyes, the mark's white ring round the mark: his rule, T49). What Eye shapes draws every shape over (its record
 *  of three decoders, qr-eye-reads.ts, was read on it), spelt whole so it stays itself whatever an unset part is. The
 *  product's look, which he closed from here, is QR_FINAL (the editor's start). */
export const OPERATOR_BASE: QrTuning = {
  modules: "square", eyeRing: 2.5, eyeCentre: 1, eyeFrame: "rounded", eyePupil: "rounded", eyeStroke: 1, gradient: true, centre: "#2a1a40",
  edge: "#4a2f6b", eye: "#4a2f6b", markCorner: 0.18, markGap: 3, quietZone: 8, card: "nested", markEdge: "smooth",
};

/** Eyes with the brand's mustard in them (the operator's, T49): about 2:1 on the white, under what a module wants, so each is
 *  read back as it is and flagged, never hidden. Mustard pupils round berenjena frames; one eye's pupil, frame, or both in
 *  mustard (the top-right: the tile's one mustard bar is right of its middle); the logo pupil (the tile's bars, its fourth
 *  mustard); mustard frames round berenjena pupils; and circles with one mustard pupil. Over the operator's base. */
export const EYE_PRESETS: readonly { name: string; tuning: Partial<QrTuning> }[] = [
  { name: "Mustard pupils, berenjena frames", tuning: { pupil: brand("Mostaza") } },
  { name: "One pupil mustard (top right)", tuning: { eyeColours: { "top-right": { pupil: brand("Mostaza") } } } },
  { name: "One frame mustard (top right)", tuning: { eyeColours: { "top-right": { frame: brand("Mostaza") } } } },
  { name: "One eye mustard (top right)", tuning: { eyeColours: { "top-right": { frame: brand("Mostaza"), pupil: brand("Mostaza") } } } },
  { name: "Logo pupils, the fourth bar mustard", tuning: { eyePupil: "logo" } },
  { name: "Mustard frames, berenjena pupils", tuning: { eye: brand("Mostaza"), pupil: brand("Berenjena") } },
  { name: "Circles, one pupil mustard", tuning: { eyeFrame: "circle", eyePupil: "circle", eyeColours: { "top-right": { pupil: brand("Mostaza") } } } },
];

/** Rings thinner and heavier than a module (eyeStroke), on three frames: what a reader makes of them. Over the operator's
 *  base. */
export const STROKE_SAMPLES: readonly { name: string; tuning: Partial<QrTuning> }[] = (["rounded", "circle", "square"] as const)
  .flatMap((eyeFrame) => [0.6, 1.4].map((eyeStroke) => ({ name: `${eyeFrame}, ring ${eyeStroke}`, tuning: { eyeFrame, eyeStroke } })));

/** A colour's channels (0–255) and opacity (0–1), for #rgb, #rrggbb, #rrggbbaa, rgb() and rgba(); null for anything else
 *  (a name, hsl(): resolveColour turns those into one of these in the page). */
function channels(colour: string) {
  const text = colour.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    const at = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) / 255 : 1 };
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(text);
  if (!rgb) return null;
  const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1);
  return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: alpha };
}

/** A colour's contrast on white (WCAG's ratio), a translucent one as it falls on the white; null where it cannot tell. */
export function contrastOnWhite(colour: string): number | null {
  const c = channels(colour);
  if (!c) return null;
  const linear = (v: number) => {
    const on = (v * c.a + 255 * (1 - c.a)) / 255;
    return on <= 0.04045 ? on / 12.92 : ((on + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b) + 0.05);
}

/** In the page: any CSS colour as a canvas spells it back (#rrggbb, or rgba() when translucent), so a name or an hsl() can
 *  be measured; as it came where there is no canvas or the page does not take it. */
let painter: CanvasRenderingContext2D | null | undefined;
export function resolveColour(colour: string): string {
  // One canvas for every colour measured (none where the page has none: jsdom).
  if (painter === undefined) painter = typeof document === "undefined" ? null : document.createElement("canvas").getContext?.("2d") ?? null;
  const context = painter;
  if (!context || !colour) return colour;
  const spelt = (start: string) => { context.fillStyle = start; context.fillStyle = colour; return String(context.fillStyle); };
  const one = spelt("#000000");
  return one === spelt("#ffffff") ? one : colour;
}

/** A pairing code of `length` characters, as `pair-device` prints one (`SV1.` and base64url): the same for the same length,
 *  so the symbol changes only when the length does. */
export function sampleCode(length: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let seed = 0x2f6b4a, code = "SV1.";
  while (code.length < length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    code += alphabet[(seed >>> 16) & 63];
  }
  return code.slice(0, Math.max(length, 4));
}

/** The colours the tile's symbol is drawn in, as the page resolved them (its custom properties: the stylesheet's, or the
 *  editor's over them), and the accent as its path spells it ("" where there is none). */
export function tileColours(tile: Element) {
  const style = getComputedStyle(tile);
  const get = (name: string) => style.getPropertyValue(name).trim();
  const accent = tile.querySelector(".ui-qr-accent")?.getAttribute("fill") ?? "";
  return { deep: get("--ui-qr-deep"), edge: get("--ui-qr-edge"), eye: get("--ui-qr-eye"), pupil: get("--ui-qr-pupil"), accent };
}
export type TileColours = ReturnType<typeof tileColours>;

/** A QR tile (QrCodeLab's, or QrCode's) as one standalone SVG, `px` pixels a module: the white, the symbol's own SVG with its
 *  colours spelt out (a standalone image reads no stylesheet: what no path colours itself is the modules' colour, as the
 *  stylesheet's ink is), and the mark's own drawing nested where the tile puts its box. */
export function tileSvg(tile: Element, colours: Pick<TileColours, "deep" | "edge" | "eye" | "pupil">, px: number) {
  const symbol = tile.querySelector("svg")!;
  const side = Number(symbol.getAttribute("viewBox")!.split(" ")[2]);
  // Each custom property the paths are drawn in, as the page resolved it (an eye's own colour is spelt on its path already).
  const spelt: Record<string, string> = { deep: colours.deep, edge: colours.edge, eye: colours.eye, pupil: colours.pupil || colours.eye, ink: colours.deep };
  const body = symbol.innerHTML.replace(/var\(--ui-qr-(deep|edge|eye|pupil|ink)\)/g, (_, name: string) => spelt[name]);
  let mark = "";
  const box = tile.querySelector<HTMLElement>(".ui-qr-mark");
  const drawing = box?.querySelector("svg");
  if (box && drawing) {
    const at = (percent: string) => String((parseFloat(percent) / 100) * side);
    const copy = drawing.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("x", at(box.style.left));
    copy.setAttribute("y", at(box.style.top));
    copy.setAttribute("width", at(box.style.width));
    copy.setAttribute("height", at(box.style.width));
    mark = new XMLSerializer().serializeToString(copy);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side * px}" height="${side * px}" viewBox="0 0 ${side} ${side}">`
    + `<rect width="${side}" height="${side}" fill="#ffffff"/><g fill="${colours.deep}">${body}</g>${mark}</svg>`;
}

/** The ways the editor reads the tile back: sharp at four pixels a module; small, at three (the least QrCode draws); soft,
 *  drawn at four then through a canvas at half its width, as a camera's frame blurs it. */
export const SCAN_WAYS = ["sharp", "small", "soft"] as const;
export type ScanWay = (typeof SCAN_WAYS)[number];

/** Jobs one after another (each starts when the last has settled): a page of many QRs reads them back in turn, not all at
 *  once. A job that has not settled in `limit` milliseconds fails, and the next one starts: one image that never decodes
 *  holds up none after it. */
let line: Promise<unknown> = Promise.resolve();
export function inTurn<T>(job: () => Promise<T>, limit = 15_000): Promise<T> {
  const run = () => new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`inTurn: no answer in ${limit} ms`)), limit);
    job().then((value) => { clearTimeout(timer); resolve(value); }, (error: unknown) => { clearTimeout(timer); reject(error); });
  });
  const next = line.then(run, run);
  line = next.catch(() => undefined);
  return next;
}

/** Whether paulmillr's qr reads `value` back from the tile, each way. In the browser only (an image and a canvas). */
export async function scans(tile: Element, value: string): Promise<Record<ScanWay, boolean>> {
  const colours = tileColours(tile);
  const read = async (px: number, soften: boolean) => {
    const svg = tileSvg(tile, colours, px);
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    const width = image.width;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = width;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, width);
    if (soften) {
      const half = document.createElement("canvas");
      half.width = half.height = Math.round(width / 2);
      half.getContext("2d")!.drawImage(image, 0, 0, half.width, half.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(half, 0, 0, width, width);
    } else context.drawImage(image, 0, 0, width, width);
    try {
      return decodeQR(context.getImageData(0, 0, width, width)) === value;
    } catch {
      return false;
    }
  };
  return { sharp: await read(4, false), small: await read(3, false), soft: await read(4, true) };
}
