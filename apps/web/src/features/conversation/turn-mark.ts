/* The pill's drawing (TurnMark): lines that stand and follow the voice while the person speaks, and lie down as lines of text
 * when they stop. Here is where each line is at any moment, and the loop that moves them; TurnMark draws them.
 *
 * Everything is in units of a thirteenth of the pill's type (`--pill-fs`: 13px in the transcript), from the drawing's left edge and
 * its middle row. A line is as long as `len` and ends round, half its thickness past each end. */

/** A line's place: its middle, its angle (degrees; 90 stands) and its length. */
export interface LinePose { x: number; y: number; angle: number; len: number }

export const UNIT = 13;
/** The room the drawing takes, how many lines and how thick. */
export const WIDTH = 27, LINES = 5, THICK = 3;
/** A line's middle part before it is scaled: about the longest a line gets. */
export const SPAN = 24;
/** The turn from voice to text, and back, in seconds. */
export const TURN_S = 0.75;
/** The blink's pace, and how far each line's is behind the one before, in radians. */
const BLINK = 7, BLINK_STEP = 1.1;
export const blinkDelayMs = (i: number) => Math.round(i * BLINK_STEP / BLINK * 1000);

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** In and out, cubic: the whole change's easing. */
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/** Standing: how far apart, a line's length in silence, and how much the loudest voice adds. */
const APART = 6, REST = 5, REACH = 17;
/** Lying: the lines of text, their lengths and how far apart. */
const TEXT = [24, 18, 24, 21, 13], ROW = 4.5;
const EDGE = THICK / 2, MIDDLE = (LINES - 1) / 2;
/** What makes one level a shape that moves: each line hears the voice as much later as it is far from the middle one (seconds), so the
 *  voice opens to both sides, and its own share of it. */
const lateness = (i: number) => Math.abs(i - MIDDLE) * 0.055;
const SHARES = [0.72, 0.9, 1, 0.86, 0.66];

/** Where line `i` is when it hears `heard` (0 to 1) and has turned `u` of the way, 0 (standing) to 1 (lying). The five turn a
 *  quarter as one, drawing a little together, and then slide and grow to the left edge: five lines of text. */
export function linePose(i: number, u: number, heard: number): LinePose {
  const turned = ease(clamp(u / 0.68)), laid = ease(clamp((u - 0.45 - i * 0.03) / 0.43));
  const off = (i - MIDDLE) * APART * mix(1, 0.75, turned), angle = turned * Math.PI / 2;
  return { x: mix(EDGE + MIDDLE * APART + off * Math.cos(angle), EDGE + TEXT[i] / 2, laid), y: mix(off * Math.sin(angle), (i - MIDDLE) * ROW, laid),
    angle: 90 + turned * 90, len: mix(REST + REACH * heard, TEXT[i], laid) };
}

const round = (value: number, by = 1000) => Math.round(value * by) / by;
const em = (units: number) => round(units / UNIT, 1e4) + "em";

/** The transforms that draw a line at `pose`: its two round ends and the middle between them, one element each, so an end is
 *  round at any length. Each is laid at the drawing's corner and centred here, so the three round to the same pixels. */
export function lineTransforms({ x, y, angle, len }: LinePose): [string, string, string] {
  const a = angle * Math.PI / 180, dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
  const at = (left: number, top: number) => `translate(-50%,-50%) translate(${em(left)},${em(top)})`;
  return [at(x - dx, y - dy), at(x + dx, y + dy), `${at(x, y)} rotate(${round(angle, 100)}deg) scaleX(${round(len / SPAN)})`];
}

/** How loud a level (0 to 1, the meter's 60 dB) looks: the room's floor is nothing, quiet speech already moves the lines, and
 *  only a loud voice fills them. */
export const loudness = (level: number) => clamp((level - 0.0667) / 0.733) ** 1.25;

/** The lines as they stand for a voice nobody hears move: still, in the voice's shape (reduced motion). */
export const stillVoice = (i: number) => SHARES[i] * 0.5;

/** In silence, once the lines have settled, nothing is drawn: the level is only read this often, on a timer, and a frame is asked
 *  for when there is a voice again (a page asked for frames to draw nothing keeps rendering: desktop#149). */
const SILENT_POLL_MS = 50;
/** Under this the voice draws nothing that shows. */
const SETTLED = 0.004;
/** A voice is drawn 30 times a second, each time where it is then: the next frame is asked for this long after one. The turn to text and
 *  back, a larger move, on every frame. */
const VOICE_WAIT_MS = 1000 / 30 - 7;
/** A line that would grow or shrink by less than this share of its reach stays as it is drawn. */
const FINEST = 1 / 340;

export interface TurnMotion { set(phase: "listening" | "transcribing"): void; stop(): void }

/** Moves a drawing's `lines` (each its two ends and its middle) with the voice `read` hears, and through the turn when the
 *  phase changes. Frames are asked for only while something moves, and nothing at all runs out of sight. `turned`: told when the
 *  lines have come to lie as text (they blink from then, in CSS) and when they no longer do. */
export function moveTurn(root: HTMLElement, lines: readonly (readonly HTMLElement[])[], first: "listening" | "transcribing", read: () => number,
  turned: (lying: boolean) => void): TurnMotion {
  const count = lines.length;
  const heard = Array.from({ length: count }, () => 0);
  const drawn: string[] = [];
  const longest = Math.max(...heard.map((_, i) => lateness(i)));
  let phase = first, u = first === "transcribing" ? 1 : 0, lying = u === 1;
  // The level twice eased (the second takes out the steps of a level that comes only a dozen times a second), and how it was.
  let near = 0, level = 0, past: { level: number; dt: number }[] = [];
  let frame = 0, timer = 0, last = 0;

  const paint = () => {
    for (let i = 0; i < count; i += 1) {
      const moves = lineTransforms(linePose(i, u, heard[i]));
      if (moves.join() === drawn[i]) continue;
      drawn[i] = moves.join();
      moves.forEach((move, part) => lines[i][part].style.setProperty("transform", move));
    }
  };
  /** The level `s` seconds ago. */
  const ago = (s: number) => {
    let age = 0;
    for (let k = 0; k < past.length; k += 1) {
      const next = age + past[k].dt;
      if (next >= s) return mix(past[k].level, past[k + 1]?.level ?? 0, (s - age) / (past[k].dt || 1));
      age = next;
    }
    return 0;
  };
  const step = (dt: number) => {
    const target = phase === "transcribing" ? 1 : 0;
    u = target > u ? Math.min(1, u + dt / TURN_S) : Math.max(0, u - dt / TURN_S);
    // As they turn into text the lines keep the voice they were left with.
    if (target) return;
    const now = loudness(read());
    near += (now - near) * (1 - Math.exp(-dt * (now > near ? 34 : 13)));
    level += (near - level) * (1 - Math.exp(-dt * 30));
    past.unshift({ level, dt });
    let age = 0, kept = 0;
    while (kept < past.length && age <= longest) age += past[kept++].dt;
    past = past.slice(0, kept + 1);
    for (let i = 0; i < count; i += 1) heard[i] = Math.round(ago(lateness(i)) * SHARES[i] / FINEST) * FINEST;
  };
  const tick = (at: number) => {
    frame = 0;
    // The first frame after a rest has no frame before it: a frame's own time, never none (it would hear nothing and rest again).
    step(last ? Math.min(0.05, Math.max(0, at - last) / 1000) : 1 / 60);
    last = at;
    paint();
    if (lying !== (u === 1)) { lying = u === 1; turned(lying); }
    if (phase === "transcribing") { if (u < 1) frame = requestAnimationFrame(tick); return; }
    if (u === 0 && near < SETTLED && heard.every((one) => one < SETTLED)) { past = []; heard.fill(0); paint(); timer = window.setTimeout(listen, SILENT_POLL_MS); return; }
    if (u > 0) frame = requestAnimationFrame(tick);
    else timer = window.setTimeout(() => { timer = 0; frame = requestAnimationFrame(tick); }, VOICE_WAIT_MS);
  };
  const listen = () => { timer = 0; if (loudness(read()) >= SETTLED) go(); else timer = window.setTimeout(listen, SILENT_POLL_MS); };
  const go = () => { last = 0; frame = requestAnimationFrame(tick); };

  let shown = typeof IntersectionObserver === "undefined";
  const start = () => { if (!frame && !timer && shown && !document.hidden && !(phase === "transcribing" && u === 1)) go(); };
  const stop = () => { cancelAnimationFrame(frame); clearTimeout(timer); frame = timer = 0; };
  const visibility = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener("visibilitychange", visibility);
  const sight = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
    shown = entries[entries.length - 1].isIntersecting;
    if (shown) start(); else stop();
  });
  sight?.observe(root);
  paint();
  if (lying) turned(true);
  start();
  return {
    set(next) { if (next === phase) return; phase = next; if (timer) stop(); start(); },
    stop() { stop(); sight?.disconnect(); document.removeEventListener("visibilitychange", visibility); },
  };
}
