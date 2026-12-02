/* Paths filled into pixels, for tests: jsdom draws nothing (no canvas, no image decoding), and a test that reads a QR back
 * needs the pixels a camera would get. Enough of SVG for what QrCode draws — a path's M, L, H, V, A and Z (absolute or
 * relative), filled even-odd or non-zero, in a flat colour or one per pixel — antialiased by sampling each pixel on a grid. */

type Point = readonly [number, number];
/** A path as closed polygons (an arc as short straight pieces). */
export type Polygons = Point[][];

/** An SVG path's subpaths as polygons, in its own units. */
export function flatten(d: string): Polygons {
  const tokens = d.match(/[MmLlHhVvAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const polygons: Polygons = [];
  let current: Point[] = [], x = 0, y = 0, startX = 0, startY = 0, command = "", i = 0;
  const number = () => Number(tokens[i++]);
  const close = () => { if (current.length > 2) polygons.push(current); current = []; };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    const relative = command === command.toLowerCase();
    switch (command.toUpperCase()) {
      case "M": {
        close();
        x = (relative ? x : 0) + number(); y = (relative ? y : 0) + number();
        startX = x; startY = y; current = [[x, y]];
        command = relative ? "l" : "L"; // Further pairs are lines.
        break;
      }
      case "L": x = (relative ? x : 0) + number(); y = (relative ? y : 0) + number(); current.push([x, y]); break;
      case "H": x = (relative ? x : 0) + number(); current.push([x, y]); break;
      case "V": y = (relative ? y : 0) + number(); current.push([x, y]); break;
      case "A": {
        const rx = number(), ry = number(), rotation = number(), large = number(), sweep = number();
        const toX = (relative ? x : 0) + number(), toY = (relative ? y : 0) + number();
        current.push(...arc(x, y, rx, ry, rotation, large, sweep, toX, toY));
        x = toX; y = toY;
        break;
      }
      case "Z": close(); x = startX; y = startY; break;
      default: throw new Error(`svg-raster: no ${command} in ${d.slice(0, 40)}`);
    }
  }
  close();
  return polygons;
}

/** An elliptical arc's points after (x0, y0), to (x1, y1) included: SVG's endpoint form, turned to its centre (SVG 1.1,
 *  appendix F.6.5). A radius of 0, or no distance to go, is a straight line. */
function arc(x0: number, y0: number, rx: number, ry: number, degrees: number, large: number, sweep: number, x1: number, y1: number): Point[] {
  if ((x0 === x1 && y0 === y1)) return [];
  if (rx === 0 || ry === 0) return [[x1, y1]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const phi = (degrees * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x0 - x1) / 2, dy = (y0 - y1) / 2;
  const x = cos * dx + sin * dy, y = -sin * dx + cos * dy;
  const scale = (x * x) / (rx * rx) + (y * y) / (ry * ry);
  if (scale > 1) { rx *= Math.sqrt(scale); ry *= Math.sqrt(scale); }
  const sign = large === sweep ? -1 : 1;
  const k = sign * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x)));
  const cx = k * ((rx * y) / ry), cy = k * (-(ry * x) / rx);
  const centreX = cos * cx - sin * cy + (x0 + x1) / 2, centreY = sin * cx + cos * cy + (y0 + y1) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (x - cx) / rx, (y - cy) / ry);
  let span = angle((x - cx) / rx, (y - cy) / ry, (-x - cx) / rx, (-y - cy) / ry);
  if (!sweep && span > 0) span -= 2 * Math.PI;
  if (sweep && span < 0) span += 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(span) / (Math.PI / 24)));
  const points: Point[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = start + (span * s) / steps;
    const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    points.push(s === steps ? [x1, y1] : [cos * ex - sin * ey + centreX, sin * ex + cos * ey + centreY]);
  }
  return points;
}

/** Whether (x, y) is inside the polygons, by the fill rule. */
export function inside(polygons: Polygons, x: number, y: number, rule: "evenodd" | "nonzero" = "nonzero") {
  let winding = 0, crossings = 0;
  for (const polygon of polygons) for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[j], [bx, by] = polygon[i];
    if ((ay <= y) !== (by <= y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) { crossings++; winding += by > ay ? 1 : -1; }
  }
  return rule === "evenodd" ? crossings % 2 === 1 : winding !== 0;
}

/** A picture to paint: white RGBA pixels, `scale` of them to a unit of the paths. */
export function canvas(width: number, height: number, scale: number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const SAMPLES = 3;
  /** Paints the polygons over what is there, antialiased (SAMPLES × SAMPLES a pixel), in `colour` ([r, g, b] or one per
   *  pixel's centre, in the paths' units), only where they are (their bounds). */
  function fill(polygons: Polygons, colour: readonly number[] | ((x: number, y: number) => readonly number[]), rule: "evenodd" | "nonzero" = "nonzero") {
    const edges: [number, number, number, number][] = [];
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (const polygon of polygons) for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[j], [bx, by] = polygon[i];
      if (ay !== by) edges.push([ax * scale, ay * scale, bx * scale, by * scale]);
      top = Math.min(top, ay * scale); bottom = Math.max(bottom, ay * scale);
      left = Math.min(left, ax * scale); right = Math.max(right, ax * scale);
    }
    if (!edges.length) return;
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(width, Math.ceil(right));
    const cover = new Float32Array((x1 - x0) * height);
    for (let py = Math.max(0, Math.floor(top)); py < Math.min(height, Math.ceil(bottom)); py++) for (let s = 0; s < SAMPLES; s++) {
      const sy = py + (s + 0.5) / SAMPLES;
      const crossings: [number, number][] = [];
      for (const [ax, ay, bx, by] of edges) if ((ay <= sy) !== (by <= sy)) crossings.push([ax + ((sy - ay) * (bx - ax)) / (by - ay), by > ay ? 1 : -1]);
      crossings.sort((a, b) => a[0] - b[0]);
      let winding = 0, count = 0;
      for (let k = 0; k < crossings.length - 1; k++) {
        winding += crossings[k][1]; count++;
        if (!(rule === "evenodd" ? count % 2 === 1 : winding !== 0)) continue;
        const from = crossings[k][0], to = crossings[k + 1][0];
        // The samples across between them: x = px + (t + 0.5) / SAMPLES.
        for (let column = Math.max(Math.ceil(from * SAMPLES - 0.5), x0 * SAMPLES); column <= Math.min(Math.floor(to * SAMPLES - 0.5), x1 * SAMPLES - 1); column++)
          cover[py * (x1 - x0) + Math.floor(column / SAMPLES) - x0]++;
      }
    }
    for (let py = 0; py < height; py++) for (let px = x0; px < x1; px++) {
      const amount = cover[py * (x1 - x0) + px - x0] / (SAMPLES * SAMPLES);
      if (!amount) continue;
      const c = typeof colour === "function" ? colour((px + 0.5) / scale, (py + 0.5) / scale) : colour;
      const at = (py * width + px) * 4;
      for (let k = 0; k < 3; k++) data[at + k] = Math.round(data[at + k] * (1 - amount) + c[k] * amount);
    }
  }
  return { width, height, data, fill };
}

/** A colour as [r, g, b], from #rgb or #rrggbb. */
export function rgb(hex: string): [number, number, number] {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const value = parseInt(full.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** The picture softened as a camera's frame blurs it (the QR editor's "soft"): to half its width, each pixel the mean of
 *  four, and back, each pixel between its four nearest. */
export function soften({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }) {
  const w = Math.floor(width / 2), h = Math.floor(height / 2);
  const half = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    const at = (yy: number, xx: number) => data[(yy * width + xx) * 4 + k];
    half[(y * w + x) * 3 + k] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4;
  }
  const out = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const fx = Math.min(Math.max((x + 0.5) / 2 - 0.5, 0), w - 1), fy = Math.min(Math.max((y + 0.5) / 2 - 0.5, 0), h - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1), tx = fx - x0, ty = fy - y0;
    for (let k = 0; k < 3; k++) {
      const v = (yy: number, xx: number) => half[(yy * w + xx) * 3 + k];
      out[(y * width + x) * 4 + k] = (v(y0, x0) * (1 - tx) + v(y0, x1) * tx) * (1 - ty) + (v(y1, x0) * (1 - tx) + v(y1, x1) * tx) * ty;
    }
  }
  return { width, height, data: out };
}

/** What a tile's paths were painted under, by what they are and the pixels a module: the modules, the mark's white ring and
 *  the mark, the same for every eye drawn round them (Eye shapes reads 225 eyes round one symbol). */
const under = new Map<string, Uint8ClampedArray>();

/** A QR tile as QrCode or QrCodeLab drew it, painted `px` pixels a module (RGBA, white round it), for a decoder to read: the
 *  modules (one colour, or the lab's radial gradient), the mark's white ring, the mark (the brand tile's rectangles, where the
 *  tile put its box), then each eye's frame (by its rule) and pupil and the accent. A colour is what the path says — its style
 *  or its fill —, a custom property resolved on the tile (the lab sets them there), and the stylesheet's ink (`ink`,
 *  styles/components.css' --ui-qr-ink, held by test/qr-css.test.cjs) for what nothing colours, as the SVG inherits it. */
export function paintTile(tile: Element, px: number, ink: string) {
  const svg = tile.querySelector("svg")!;
  const side = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const style = (tile as HTMLElement).style;
  const resolve = (value: string, depth = 0): string => {
    const name = /^var\((--[\w-]+)\)$/.exec(value.trim())?.[1];
    if (!name) return value.trim();
    if (name === "--ui-qr-ink" || depth > 8) return ink;
    return resolve(style.getPropertyValue(name) || "var(--ui-qr-ink)", depth + 1);
  };
  const colourOf = (path: Element) => {
    const fill = resolve((path as SVGElement).style.fill || path.getAttribute("fill") || "var(--ui-qr-ink)");
    const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(fill);
    return channels ? channels.slice(1).map(Number) : rgb(fill);
  };
  const picture = canvas(side * px, side * px, px);
  const modules = svg.querySelector(".ui-qr-modules")!, ring = svg.querySelector(".ui-qr-badge"), box = tile.querySelector<HTMLElement>(".ui-qr-mark");
  const gradient = svg.querySelector("radialGradient");
  const stops = gradient ? [...gradient.querySelectorAll("stop")].map((stop) => resolve((stop as SVGElement).style.stopColor)) : [];
  const key = JSON.stringify([px, side, modules.getAttribute("d"), stops, gradient ? ["cx", "cy", "r"].map((name) => gradient.getAttribute(name)) : colourOf(modules),
    ring?.getAttribute("d"), box?.getAttribute("style"), box?.innerHTML]);
  const ready = under.get(key);
  if (ready) picture.data.set(ready);
  else { paintUnder(); under.set(key, picture.data.slice()); }
  for (const path of svg.querySelectorAll(".ui-qr-eyes")) picture.fill(flatten(path.getAttribute("d")!), colourOf(path), path.getAttribute("fill-rule") === "nonzero" ? "nonzero" : "evenodd");
  for (const path of svg.querySelectorAll(".ui-qr-pupils")) picture.fill(flatten(path.getAttribute("d")!), colourOf(path));
  const accent = svg.querySelector(".ui-qr-accent");
  if (accent) picture.fill(flatten(accent.getAttribute("d")!), colourOf(accent), "evenodd");
  return picture;

  /** What the eyes are drawn round (none of it under them): the modules, the mark's white ring, the mark. */
  function paintUnder() {
    if (gradient && /^url\(/.test(modules.getAttribute("fill") ?? "")) {
      // The radial gradient: its first colour to its 0.3 stop, its last at its rim.
      const [cx, cy, r] = ["cx", "cy", "r"].map((name) => Number(gradient.getAttribute(name)));
      const [from, to] = [rgb(stops[0]), rgb(stops[1])];
      picture.fill(flatten(modules.getAttribute("d")!), (x, y) => {
        const t = Math.min(Math.max((Math.hypot(x - cx, y - cy) / r - 0.3) / 0.7, 0), 1);
        return from.map((c, k) => c + (to[k] - c) * t);
      });
    } else picture.fill(flatten(modules.getAttribute("d")!), colourOf(modules));
    // The mark's white ring, its smooth edge, over the modules it cuts.
    if (ring) picture.fill(flatten(ring.getAttribute("d")!), rgb(ring.getAttribute("fill")!));
    // The mark: the brand tile's rectangles, where the tile put its box.
    if (box) {
      const at = (percent: string) => (parseFloat(percent) / 100) * side;
      const left = at(box.style.left), top = at(box.style.top), k = at(box.style.width) / 24;
      for (const rect of box.querySelectorAll("rect")) {
        const [x, y, w, h, rx] = ["x", "y", "width", "height", "rx"].map((name) => Number(rect.getAttribute(name) ?? 0) * k);
        const X = left + x, Y = top + y;
        picture.fill(flatten(`M${X + rx} ${Y}h${w - 2 * rx}a${rx} ${rx} 0 0 1 ${rx} ${rx}v${h - 2 * rx}a${rx} ${rx} 0 0 1 ${-rx} ${rx}h${2 * rx - w}a${rx} ${rx} 0 0 1 ${-rx} ${-rx}v${2 * rx - h}a${rx} ${rx} 0 0 1 ${rx} ${-rx}z`), rgb(rect.getAttribute("fill")!));
      }
    }
  }
}
