/* What a frame of the stage's creature may cost, and how the stage gives ground, a step at a time, when it costs more.
 *
 * A phone has a fixed fill rate and a thread shared with the page's layout and input; the stage's creature is drawn by
 * WebGL, whose work (the pixels it fills, the shadow map it renders first) is what a cheap phone cannot keep up with. So
 *  - the canvas holds the pixels the creature's part of the tile shows (sceneSize; host.ts cropFor), no more, within the stage's own
 *    900 k px render (a desktop's: a 4K frame's, DESKTOP_MAX_AREA);
 *  - a Governor watches what the frames cost and when they arrive, and steps down the resolution the creature is drawn at
 *    (TIERS), then the frame rate, until the frames hold; it steps back up when the rung above is expected to hold with room to
 *    spare, and it did not just fail there. A rung whose frames fell behind though they cost it less than its limit (late: the
 *    page's own work at launch, a resize, a window coming back) is taken back after a calm spell (web#573).
 * Pure: the host (host.ts) feeds it and applies what it says. */

/** The canvas's height at most, as the creator's preview (960 px tall): every stage's at the ladder's last rung (its floor). */
export const SCENE_MAX_H = 960;
/** The canvas's area at most (px): what the stage's own 1152 × 768 render held, so no tile is drawn at more fill than before. */
export const SCENE_MAX_AREA = 900_000;
/** A desktop stage's own ceilings (the stage's framing says it is not a phone: the layout's own rule): the creature is drawn at the
 *  screen's pixel ratio instead of below it (900 k px on a 1920 x 1080 window at 2x was 0.78 device px to a css px). The canvas is only
 *  as wide as the creature reaches (host.ts cropFor: about 0.4 of the tile), so the ceiling is the creature's own pixels, not the
 *  tile's: 4 194 304 (2048 x 2048) holds a 1920 x 1080 window at 2x whole (about 2.1 M) and a 2560 x 1440 one at about 1.8, where the
 *  whole tile's 4K frame (8 294 400, web#512) was twice that fill for pixels nothing is drawn in. A desktop has the fill rate and a
 *  thread of its own; the governor still steps the scale down when its frames do not hold. */
export const DESKTOP_MAX_H = 2160;
export const DESKTOP_MAX_AREA = 4_194_304;
/** A phone's own ceilings at the ladder's top (web#683): the screen's pixel ratio, up to 3, and a canvas as tall as a 4K frame,
 *  within the same 900 k px. At 960 px tall and 2x, an iPhone (3x) showed its creature at 0.47 of its pixels (528 x 960 over a
 *  376 x 683 css tile, 1128 x 2049 device px), and its ink outline in steps, where the page's own text and icons are sharp. Now
 *  the canvas is only the creature's part of the tile (host.ts cropFor: about 0.89 of a phone's width, which its framing fills with
 *  its widest act, and 0.38 of its height, the rows it reaches), drawn at one device px to a canvas px within the 900 k px a phone was
 *  always allowed: about 770 k on a 3x iPhone (it drew 507 k at 2.14 device px to a canvas px), 320 k on a 2x phone (500 k), and less
 *  than before at the floor. Every device pixel of a 3x phone's whole tile (2.3 M px) would be 4.6x. */
export const PHONE_MAX_H = 2160;
export const PHONE_MAX_DPR = 3;
/** The scale of the ladder's last rung (TIERS): where a desktop's and a phone's ceilings are back to the floor's. */
const LOWEST_SCALE = 0.5;
/** The canvas's height at least (px): below this the creature's outline and face would smear. SCENE_MAX_AREA wins over it, for
 *  a tile so wide and short (past about 11:1) that its area cap is lower still. */
export const SCENE_MIN_H = 288;
/** The pixel ratio the stage draws for at most, but on a phone's top rungs (PHONE_MAX_DPR): the floor's, and a desktop's, whose
 *  windows past 2x are rare and large. */
export const MAX_DPR = 2;

/** The canvas's size for a tile `cssW` × `cssH` (css px) on a screen of pixel ratio `dpr`, at `scale` of its full resolution
 *  (the governor's): as many device pixels as the tile shows, within the ceilings and SCENE_MIN_H, and never over the area ceiling
 *  (that ceiling is the fill the stage was sized for: the minimum height gives way to it). A tile with no box yet is 3:2.
 *  `desktop`: the desktop stage's ceilings (DESKTOP_MAX_H, DESKTOP_MAX_AREA) instead of the phone's (PHONE_MAX_H, PHONE_MAX_DPR). */
export function sceneSize(cssW: number, cssH: number, dpr: number, scale = 1, desktop = false): { width: number; height: number } {
  // The ceilings are the floor's (SCENE_MAX_H, SCENE_MAX_AREA, MAX_DPR) at the ladder's last scale (0.5) and rise with the square of
  // the scale to the stage's own at 1 (a desktop's, a phone's): the lowest rungs draw what they always did (a device that gets there,
  // a low-end Android, keeps its floor), the top ones what the screen shows.
  const room = Math.min(1, Math.max(0, (scale - LOWEST_SCALE) / (1 - LOWEST_SCALE))) ** 2;
  const top = desktop ? { h: DESKTOP_MAX_H, area: DESKTOP_MAX_AREA, dpr: MAX_DPR } : { h: PHONE_MAX_H, area: SCENE_MAX_AREA, dpr: PHONE_MAX_DPR };
  const maxH = SCENE_MAX_H + (top.h - SCENE_MAX_H) * room, maxArea = SCENE_MAX_AREA + (top.area - SCENE_MAX_AREA) * room;
  const maxDpr = MAX_DPR + (top.dpr - MAX_DPR) * room;
  const ar = cssW > 0 && cssH > 0 ? cssW / cssH : 1.5;
  const fits = Math.max(1, Math.floor(Math.sqrt(maxArea / ar))); // the tallest this shape may be within the area
  let h = cssH > 0 ? cssH * Math.min(Math.max(dpr, 1), maxDpr) : 768;
  h = Math.min(maxH, h, fits);
  h = Math.min(fits, Math.max(SCENE_MIN_H, Math.round(h * scale)));
  // (whole pixels: the width is rounded down where rounding it to the shape would pass the ceiling by a few)
  return { width: Math.max(1, Math.min(Math.round(h * ar), Math.floor(maxArea / h))), height: h };
}

/** A rung of the ladder: the share of the full resolution the creature is drawn at, and the frames a second it is drawn at. */
export interface Tier { scale: number; fps: number }
/** From the full look down to the least that still reads: resolution first (the same drawing, softer), then the rate. The
 *  rates are what a 60 Hz screen shows evenly: every 2nd, 3rd or 4th refresh. */
export const TIERS: readonly Tier[] = [
  { scale: 1, fps: 30 },
  { scale: 0.85, fps: 30 },
  { scale: 0.72, fps: 30 },
  { scale: 0.6, fps: 30 },
  { scale: 0.6, fps: 20 },
  { scale: 0.5, fps: 20 },
  { scale: 0.5, fps: 15 },
];

/** What a frame may cost the thread (ms) at 30 fps: the creature's share of that frame, so layout, input and the cards keep
 *  the rest. At a lower rate the same share of the thread allows a dearer frame (limit). */
export const BUDGET_MS = 8;
/** A frame that came this much later than asked for counts as late (the GPU or the thread was behind). */
const LATE = 1.4;
/** A gap this long, and twice what was asked for, is a pause (the loop slept: nothing moved, a tab came back), not a slow frame.
 *  Twice: the last rung spaces its frames out to 500 ms itself (every), and those are frames, not pauses. */
const PAUSE_MS = 400;
const OVER_FRAMES = 8;
/** After a change the frames are not judged for this long: the new size, the first draw of a shadow map, a program compiling. */
const SETTLE_MS = 1200;
/** Room (the frame, as dear as it is expected to be on the rung above, under ROOM of that rung's limit; nothing late) for this
 *  long before it steps back up, doubled each time a step up failed. */
const CALM_MS = 8000, CALM_MAX_MS = 64_000;
/** The share of a rung's limit a frame is expected to cost there for a step up to it to be tried. Under 1 so that what is
 *  tried holds with some to spare: a step down needs the whole limit, so the gap between the two (ROOM to 1) is the hysteresis
 *  that keeps a rung just stepped up to from being stepped down from on the first frames' noise. */
const ROOM = 0.75;

export class Governor {
  private index = 0;
  private cost = 0;
  private late = 1;
  private over = 0;
  private since = -Infinity;
  private calm = CALM_MS;
  private calmFrom = -Infinity;
  private upAt = -Infinity;
  private pinned: number | null = null;
  private area: ((scale: number) => number) | null = null;
  /** By rung: what a frame cost there when it was stepped down from, and the pixels drawn there then (fill). */
  private left: ({ cost: number; fill: number } | undefined)[] = [];
  /** The rung the last retake came from (it held there), while that retake is on trial. */
  private retookFrom: number | null = null;

  constructor(private tiers: readonly Tier[] = TIERS, private budget = BUDGET_MS) {}

  get tier(): number { return this.pinned ?? this.index; }
  get scale(): number { return this.tiers[this.tier].scale; }
  /** What a frame may cost on rung `index` (ms): the budget's share of the thread, at that rung's rate. */
  private limit(index: number): number { return this.budget * 30 / this.tiers[index].fps; }
  /** The pixels the scene is drawn with at a scale (what sceneSize makes of the tile there): where known, the cost of a step is
   *  judged on them, whatever way the ceilings bend between rungs. */
  measureBy(area: ((scale: number) => number) | null) { this.area = area; }
  /** By how much a frame is expected to cost more on rung `index` than on the one below it: the pixels it fills (the real ones,
   *  or where they are not known the square of the scale); a frame's other costs do not grow with them, so this is the high
   *  estimate: a step up it allows is one that holds). */
  private growth(index: number): number {
    const up = this.tiers[index].scale, down = this.tiers[index + 1].scale;
    const a = this.area?.(up), b = this.area?.(down);
    if (a && b && a >= b) return a / b;
    const r = up / down;
    return r * r;
  }
  /** The pixels drawn on rung `index` (the real ones, or where they are not known the square of its scale). */
  private fill(index: number): number {
    const scale = this.tiers[index].scale, a = this.area?.(scale);
    return a && a > 0 ? a : scale * scale;
  }
  /** The highest rung above this one that was stepped down from while its frames cost it less than its limit, and would still
   *  (as dear as then, more where it now draws more pixels): they fell behind for something its pixels do not change, the
   *  page's own work (a launch, a resize, a window coming back), and it held there. Null: none. */
  private retake(): number | null {
    for (let i = 0; i < this.index; i++) {
      const was = this.left[i];
      if (was && was.cost * Math.max(1, this.fill(i) / was.fill) < this.limit(i)) return i;
    }
    return null;
  }

  /** The frames from `now` are not judged for a moment (SETTLE_MS): a canvas just took other pixels (its buffers made again, the
   *  stage's framing solved again). The calm spell runs on through it: a canvas made again on every update of the call (the
   *  floating card's picture-in-picture) does not keep the step back up waiting. */
  settle(now: number) { this.since = Math.max(this.since, now); }
  /** The frames' spacing now (ms). On the last rung, a frame that still costs more than a sixth of the thread's time is spaced
   *  out until it does not (to 500 ms): a renderer with no GPU gets a slow creature, not a frozen page. */
  get every(): number {
    const base = 1000 / this.tiers[this.tier].fps;
    return this.tier === this.tiers.length - 1 && this.cost > this.limit(this.tier) ? Math.min(500, Math.max(base, this.cost * 6)) : base;
  }

  /** Fixed at a rung (diagnostics, tests); null lets it judge again. Whether the rung changed. */
  pin(tier: number | null): boolean {
    const before = this.tier;
    this.pinned = tier == null ? null : Math.max(0, Math.min(this.tiers.length - 1, tier));
    if (tier == null) { this.over = 0; this.cost = 0; this.late = 1; this.since = -Infinity; this.calmFrom = -Infinity; }
    return this.tier !== before;
  }

  /** Starts on this rung (a phone's, from what the device says of itself); no judging for a moment. */
  start(tier: number, now: number) { this.index = Math.max(0, Math.min(this.tiers.length - 1, tier)); this.since = now; }

  /** No frame was drawn at `now` because nobody sees the creature (moving under a full page), or one came back from a gap (observe):
   *  the frames after it are not judged for a moment (a window back draws its layers again, a room shown again is laid out), and the
   *  calm spell starts again. Called at each frame not drawn, it holds that moment off until the first frame drawn after the last. */
  pause(now: number) { this.since = now; this.calmFrom = now; }

  /** A frame was drawn at `now` (ms): it cost the thread `took`, and came `gap` after the last one drawn, asked for `every`
   *  after it. Whether the rung changed (the host sizes the canvas and the shadow map to it). */
  observe(now: number, took: number, gap: number): boolean {
    if (this.pinned != null) return false;
    if (now - this.since < SETTLE_MS) return false;
    // Came back from a pause: this frame says nothing, nor do the next ones for a moment (a window back draws its layers again).
    if (gap > Math.max(PAUSE_MS, 2 * this.every)) { this.pause(now); return false; }
    this.cost = this.cost ? this.cost * 0.8 + took * 0.2 : took;
    this.late = this.late * 0.8 + Math.min(4, gap / this.every) * 0.2;
    const behind = this.cost > this.limit(this.index) || this.late > LATE;
    if (behind) {
      this.calmFrom = now;
      // Down after a few frames in a row: one slow frame (a program compiling, a garbage collection) is not the device.
      if (++this.over >= OVER_FRAMES && this.index < this.tiers.length - 1) {
        // Failing within a moment of going up: wait longer before trying again, and not on what it cost here before. A retake
        // that does not hold goes straight back to the rung it came from, and what the rungs cost before is not trusted again
        // (what made them late was the device after all: a GPU behind, whose work a frame's cost does not show).
        // The known cost: on a GPU that really is behind, the first slide (late frames, each cheap on the thread) records the rungs
        // it leaves as under their limit, so one retake to the top is certain after the first calm spell: about 2 s of the creature
        // at full resolution and late (the settle, then eight frames), then back where it held. Once: the records go with it.
        if (now - this.upAt < this.calm) {
          this.calm = Math.min(CALM_MAX_MS, this.calm * 2);
          this.left[this.index] = undefined;
          const from = this.retookFrom;
          this.retookFrom = null;
          if (from != null) { this.left = []; return this.move(from, now); }
        } else this.left[this.index] = { cost: this.cost, fill: this.fill(this.index) };
        return this.move(this.index + 1, now);
      }
      return false;
    }
    this.over = 0;
    if (this.calmFrom === -Infinity) this.calmFrom = now;
    if (this.late >= 1.1 || now - this.calmFrom <= this.calm) return false;
    // Back to a rung left while its frames cost it less than its limit, at once (retake). Else up a rung when the frame, as dear
    // as it is expected to be on the rung above, would be under ROOM of that rung's limit there (a steady 4 ms on the second rung
    // is 5.5 ms on the first: under 6), not when it is under a fixed share of the budget now.
    const back = this.retake(), up = this.index - 1;
    const to = back ?? (up >= 0 && this.cost * this.growth(up) < this.limit(up) * ROOM ? up : null);
    if (to == null) return false;
    this.upAt = now;
    this.retookFrom = back == null ? null : this.index;
    return this.move(to, now);
  }

  private move(index: number, now: number): boolean {
    this.index = index; this.since = now; this.calmFrom = now; this.over = 0; this.cost = 0; this.late = 1;
    return true;
  }
}
