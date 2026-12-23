import { Stage, ACTS, type Creature3D, type StageItem } from "./rig.js";
import "./accessories.js";
import "./acts.js";
import type { AvatarMood } from "../avatar-spec";
import { creatureFromSeed, rigSpec, type CreatureChoice, type RigSpec } from "./catalogue";
import type { StageFrame } from "./stage-frame";
import { StageFramer } from "./stage-framer";
import { Governor, SCENE_MAX_AREA, sceneSize } from "./quality";
import { aimAt, fitZoom, footprintOf, posedPoints, provisionalReach, type Vec3 } from "./extent";

/* Where creatures are drawn on a page: two three.js stages (one WebGL context each, whatever the number of creatures),
 * each creature built once into a stage's scene and blitted into its own 2D canvas, as the design reference's creator
 * draws (reference/2026-11-04/src/creator.js): its stage into a canvas as tall as the tile shows, within the stage's
 * ceilings (the reference rendered 1152 × 768 and resampled it; this renders at the canvas's own pixels, quality.ts), and
 * its square stage for small faces, into a square kept once and brought down to each canvas's own pixels (FACE_PX). A canvas is
 * drawn from one of two framings:
 *
 *  - "scene": the stage's tile. The camera at the reference's desktop distance (VIEWS.desktop, zoom 1.32: "the figure
 *    ~56% of the tile, as the product sizes it"), stepping back where the tile is narrower than a square, and aimed so
 *    the creature's feet stand where the scene's ground is. The stage's own framing (the creature at the tile's optical
 *    centre, stepping back for a turn's card: fitFrame, capCentre) comes with the stage's voice text, and plugs in here
 *    as a framing ({ zoom, lookY }).
 *  - "face": the whole creature fitted in a square, never cropped from the stage: the creator's face render (renderFace,
 *    T35: fit, zoom 1.5, look height 0.22), the transcript's 44 px face and the floating card's. The square holds all of it:
 *    a creature that reaches past the face render's square (a wide body in headphones or a brimmed hat, and the shadow the key
 *    light throws to its right) steps back until it does (fittedFace: extent.ts); one that fits keeps the render exactly.
 *
 * A face can also be live and sharp (`sharp`: the floating card's creature): drawn about 30 times a second like the
 * stage's, on a stage of its own ("card") whose renderer takes the canvas's size, and the canvas takes its box's size in
 * device pixels (capped at CARD_MAX_PX), so it is neither a still nor a small picture stretched over a 2x screen.
 *
 * A canvas that moves is drawn about 30 times a second (the creator's frame loop); one that holds still is drawn once per
 * change, in its state's key pose, as the creator draws under reduced motion. The eyes follow the pointer, or the finger
 * on touch, over the stage (the creator's gazeAt and easedGaze, T23); nothing else answers a touch.
 *
 * What it acts out is its state and, on top, its acts (acts.js), on the rig's layers as the creator plays them: the
 * working style or the pastime its state has on the go (`base`: avatar-state.ts picks it, by creature/schedule.ts), the
 * busy cogs while it works (`cogs`), and a mood a host plays over all of it (`mood`). */

/** The product's states, as the creator plays them (creator.js MODES): offline is the wanted poster, not the creature. */
const MODES: Record<AvatarMood, { state?: string; voice?: boolean; enter?: boolean; poster?: boolean }> = {
  idle: { state: "idle" },
  listening: { state: "listening", voice: true, enter: true },
  speaking: { state: "speaking", voice: true },
  working: { state: "working" },
  present: { state: "idle" },
  offline: { poster: true },
};

export { ATTENTION_EXPR, STILL_EXPR } from "./faces";

/** Where the camera stands and looks: the creator's item options (zoom: distance over 6.7; lookY: the height it aims at). */
export interface Framing { zoom: number; lookY: number }
/** A scene framing by place: the creature's feet at `ground` and the top of its body (its head, without what it wears)
 *  at `crown`, both shares of the canvas's height from its top. */
export interface FigureFraming { ground: number; crown: number }

/** What it has on the go besides its state (avatar-state.ts AvatarState: work, idle, since, until): a working style
 *  while it works, a pastime while it rests (quiet: none). */
export interface CreatureStep {
  work?: string;
  idle?: string;
  /** When it began, wall-clock (Date.now()): the act's clock starts there, so a copy drawn later shows the same moment
   *  of it. Default: now. */
  since?: number;
  /** When it is due to end, wall-clock: a pastime runs for its spell (the creator's dur, secs + 0.5). None: its own. */
  until?: number;
  /** While it listens, when it came into listening from another mood (avatar-state.ts `enteredAt`, wall-clock): its startle
   *  runs from here. */
  entered?: number;
}

/** The startle on entering listening, as the creator plays it on a change of mode (creator.js react): surprised, a hop of
 *  1.1 over its first 0.45 s, 0.55 s in all. */
const STARTLE = { expr: "surprised", hop: 1.1, secs: 0.55 } as const;

/** The reference's desktop stage distance (creator.js VIEWS.desktop). */
export const SCENE_ZOOM = 1.32;
/** The face render (creator.js renderFace): fitted, stepped back and aimed a little higher, so a hat or ears fit. A creature
 *  that still reaches past its square steps back further (fittedFace). */
export const FACE = { fit: true, zoom: 1.5, lookY: 0.22 } as const;
/** The room a face keeps round everything it draws (its ink and shadow included: extent.ts INK_PAD), a share of its half side. */
const FACE_ROOM = 0.02;
/** The zoom from `framing`'s own at which every point (a pose's, or a footprint's) is inside a face's square with FACE_ROOM to
 *  spare: the framing's own zoom where they already are. */
export function fittedFace(stage: RigStage, item: Item, framing: { zoom: number }, points: Vec3[]): number {
  const aim = aimAt(stage, 1);
  return fitZoom((zoom) => aim({ ...item.opts, ...framing, zoom }), points, framing.zoom, FACE_ROOM);
}
/** A sharp face that stands on nothing (the floating card's avatar, `whole`): the face render stepped back further and aimed higher,
 *  so that every act it plays, its props beside it on the floor, its antics overhead and the shadows they cast, is inside its square.
 *  The acts keep inside the reference creator's frame (acts.js ZOOM), which is wider than the face render's: at FACE a boombox, a
 *  splash or the busy cogs reach past the canvas's edges (acts-fit.test.ts measures every act's widest frame against both). Either
 *  framing is then stepped back as far as this creature's own footprint needs (fittedFace: a wide body, a brim, their shadows). */
export const WHOLE_FACE = { fit: true, zoom: 1.8, lookY: 0.4 } as const;
/** A still face's render, a square kept per face: about twice what a list shows it at on the sharpest screen, so each canvas takes it brought
 *  down to its own box's pixels (paintFace). Its full line in that render: about one pixel of a plain screen at a list's size. */
const FACE_PX = 288, FACE_LINE = 5.5;
/** A sharp live face's canvas: its box in device pixels, within these (the stage draws exactly as many pixels as it shows). */
const CARD_MIN_PX = 64, CARD_MAX_PX = 512;

// ---------- the stages ----------
type Item = StageItem<RigSpec>;
type RigStage = Stage;

/** The page's three stages: "scene" draws the stage's creature, "face" every still face (and a live face), "card" the sharp
 *  live faces (the floating card's creature), a renderer of their own, sized as the canvas they fill. */
export type Slot = "scene" | "face" | "card";

/* WebGL can be missing (hardware acceleration off, a test's DOM), refused (no context to be had now), or taken away (the
 * browser loses a context on a GPU reset, or when a page holds too many). None of these leaves an avatar empty for the
 * rest of the page's life, and each of the two stages answers for itself: one that is down never takes the other's
 * creatures with it.
 *  - A stage that could not be made is tried again by a creature mounted on it a while later (RETRY_MS).
 *  - A lost context draws nothing until the browser gives it back. Each canvas keeps its last frame meanwhile. When it is
 *    back, the stage gets a new renderer, with the same scene, camera and creatures, and its creatures are drawn again.
 *  - A context not given back within LOST_GRACE_MS counts as missing until it is. While a stage is down, CharacterAvatar
 *    shows the fallback (fallback.ts) for the creatures it draws, told by onCreaturesChange. */

/** How each stage is made, again for a new renderer when a lost context comes back. */
const MAKE: Record<Slot, () => RigStage> = { scene: () => new Stage(768, "wide", { fixed: true }), face: () => new Stage(FACE_PX, "", { leastLine: FACE_LINE }), card: () => new Stage(256) };
const RETRY_MS = 10_000, LOST_GRACE_MS = 3000;

/** A stage and how it is: `lost`, its context taken away (it draws nothing until it is back); `down`, it cannot draw (no
 *  WebGL, a context refused, or lost and not back in time). */
interface Seat { stage: RigStage | null; lost: boolean; down: boolean; triedAt: number; giveUp?: ReturnType<typeof setTimeout>; unwatch?: () => void }
const seat0 = (): Seat => ({ stage: null, lost: false, down: false, triedAt: -Infinity });
const seats: Record<Slot, Seat> = { scene: seat0(), face: seat0(), card: seat0() };
let warned = false;
const watchers = new Set<() => void>();

function setDown(slot: Slot, down: boolean) {
  const seat = seats[slot];
  if (down === seat.down) return;
  seat.down = down;
  if (down && slot === "face") dropFaces();
  for (const watcher of watchers) watcher();
}

/** A renderer let go of: its context too, unless the browser already took it. */
function release(renderer: Stage["renderer"]) {
  try { if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } catch { /* nothing left to let go */ }
  renderer.dispose();
}

/** The stage in `slot` let go of, its renderer and context with it, its seat as if never made: the next creature drawn on it
 *  makes a new one. For the sharp faces' stage once its last creature goes (a page that shows one only now and then — the
 *  setup's last step — does not keep a WebGL context for the rest of its life beside the
 *  stage's); the stage and the still faces keep theirs. Only `stage` itself: a creature of a stage already let go of (one
 *  disposed late, after a new stage was made for a creature mounted since) never takes the new one with it. */
function vacate(slot: Slot, stage: RigStage) {
  const seat = seats[slot];
  if (!seat.stage || seat.stage !== stage) return;
  seat.unwatch?.();
  clearTimeout(seat.giveUp);
  release(seat.stage.renderer);
  seats[slot] = seat0();
}

/** A new renderer for the stage in `slot`, made as the stage made its own; its scene, camera and creatures are kept.
 *  Throws where no context can be had. */
function renew(slot: Slot) {
  const seat = seats[slot], stage = seat.stage!, fresh = MAKE[slot]();
  seat.unwatch?.();
  release(stage.renderer);
  stage.renderer = fresh.renderer;
  if (fresh.w !== stage.w || fresh.h !== stage.h) stage.renderer.setSize(stage.w, stage.h);
  watchContext(slot);
}

/** Its context is back, or it has a new one: drawn into again. */
function backUp(slot: Slot) {
  const seat = seats[slot];
  seat.lost = false;
  clearTimeout(seat.giveUp);
  seat.giveUp = undefined;
  setDown(slot, false);
  for (const live of lives) if (live.drawnBy(seat.stage)) live.redraw();
  if (slot === "face") {
    // What was rendered before is not trusted: a face rendered as the context went is blank, and a browser that restarts
    // its GPU can take 2D canvases' pixels with it (the kept faces' and the page's). Every face shown is rendered again.
    faces.clear();
    boxes = new WeakMap();
    for (const again of [...shownFaces]) again();
  }
  if (slot === "face" && queue.length && !queued) queued = requestAnimationFrame(drain);
}

function watchContext(slot: Slot) {
  const seat = seats[slot], canvas = seat.stage!.renderer.domElement;
  const onLost = (event: Event) => {
    event.preventDefault(); // it is wanted back (three.js asks too)
    seat.lost = true;
    clearTimeout(seat.giveUp);
    seat.giveUp = setTimeout(() => { seat.giveUp = undefined; if (seat.lost) { seat.triedAt = performance.now(); setDown(slot, true); } }, LOST_GRACE_MS);
  };
  const onBack = () => {
    try { renew(slot); } catch (error) {
      // No new one to be had: the old renderer, which three.js has set up again on the restored context, carries on.
      console.warn("[creature] kept the restored renderer:", error instanceof Error ? error.message : error);
    }
    backUp(slot);
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onBack);
  seat.unwatch = () => {
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onBack);
    seat.unwatch = undefined;
  };
}

/** The stage in `slot`, made the first time a creature is drawn on it; null while it cannot draw. A lost one is given
 *  (it draws when its context is back). */
function stageOf(slot: Slot): RigStage | null {
  const seat = seats[slot];
  if (seat.stage && !seat.down) return seat.stage;
  if (seat.down && performance.now() - seat.triedAt < RETRY_MS) return null;
  seat.triedAt = performance.now();
  try {
    if (typeof WebGLRenderingContext === "undefined") throw new Error("no WebGL");
    if (!seat.stage) { seat.stage = MAKE[slot](); watchContext(slot); } else renew(slot);
    backUp(slot);
  } catch (error) {
    if (!warned) console.warn("[creature] cannot draw creatures:", error instanceof Error ? error.message : error);
    warned = true;
    setDown(slot, true);
  }
  return seat.down ? null : seat.stage;
}

/** Whether creatures can be drawn on the stage for `framing` ("scene": the stage's creature; "face": still faces):
 *  makes it on first use, and tries again a while after it could not be had. */
export const canDrawCreatures = (framing: Slot) => stageOf(framing) !== null;
/** Whether creatures can be drawn for `framing`, as last found, without trying (for a render). True until tried. */
export const creaturesDrawable = (framing: Slot) => !seats[framing].down;
/** `watcher` is told each time creatures can no longer be drawn on a stage, or can again. Returns what stops it. */
export function onCreaturesChange(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}

function dispose(item: StageItem, stage: RigStage) {
  stage.scene.remove(item.c.root);
  item.c.root.traverse((o) => {
    o.geometry?.dispose();
    // Materials are the creature's own (made per mesh); textures are cached and shared: left.
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose();
  });
  stage.items = stage.items.filter((x) => x !== item);
}

/** The camera height that puts the creature's feet at `ground` of a canvas `aspect` wide, at `zoom` (the creator's
 *  phoneFit place(): halving on the height it looks at). */
export function lookForGround(stage: RigStage, c: Creature3D, aspect: number, zoom: number, ground: number): number {
  const cam = stage.camera.clone(), V3 = c.root.position.constructor, want = 1 - 2 * ground;
  cam.aspect = aspect; cam.updateProjectionMatrix();
  let lo = -8, hi = 8;
  for (let i = 0; i < 32; i++) {
    const L = (lo + hi) / 2;
    cam.position.set(0, 0.6, 6.7 * zoom); cam.lookAt(0, L, 0); cam.updateMatrixWorld();
    if (new V3(0, c.minY, 0).project(cam).y < want) hi = L; else lo = L;
  }
  return (lo + hi) / 2;
}

/** The camera that stands the creature with its feet at `ground` and the top of its body at `crown` (shares of the
 *  canvas's height): halving on the distance, each distance aimed by lookForGround. */
export function placeFigure(stage: RigStage, c: Creature3D, aspect: number, { ground, crown }: FigureFraming): Framing {
  const cam = stage.camera.clone(), V3 = c.root.position.constructor, top = c.body.geometry.boundingBox.max.y;
  cam.aspect = aspect; cam.updateProjectionMatrix();
  const topAt = (zoom: number, lookY: number) => { cam.position.set(0, 0.6, 6.7 * zoom); cam.lookAt(0, lookY, 0); cam.updateMatrixWorld(); return (1 - new V3(0, top, 0).project(cam).y) / 2; };
  let lo = 0.2, hi = 12;
  for (let i = 0; i < 32; i++) {
    const zoom = (lo + hi) / 2;
    // further away (a larger zoom), the body is smaller and its top lower
    if (topAt(zoom, lookForGround(stage, c, aspect, zoom, ground)) < crown) lo = zoom; else hi = zoom;
  }
  const zoom = (lo + hi) / 2;
  return { zoom, lookY: lookForGround(stage, c, aspect, zoom, ground) };
}

/** Whether the page shows `canvas`'s pixels, asked of the style alone (no layout, so a room the page skips is not laid out for it): false
 *  for a canvas with no box, and for one whose room is skipped, `content-visibility: hidden` (Settings over a call) or `auto` and off
 *  screen. A skipped room keeps its boxes: a canvas in it has a size, and `getClientRects` lists it. Null where the browser has no
 *  `checkVisibility` (before Chrome 105, Firefox 106, Safari 17.4): it cannot say, and every frame is drawn as it was. */
function shownByPage(canvas: HTMLCanvasElement): boolean | null {
  return typeof canvas.checkVisibility === "function" ? canvas.checkVisibility({ contentVisibilityAuto: true }) : null;
}

// ---------- the frame loop ----------
// One loop for the page, running only while a creature has something to draw: a page where every creature holds still
// asks for no frame at all (the motion guard's rule, e2e/motion-guard.spec.mjs).
// About 30 frames a second, as the creator. Where they cost the thread more than its share (BUDGET_MS) or arrive late, the
// governor (quality.ts) draws the creature at fewer pixels first, then at fewer frames, until they hold, and back up when
// there is room, or when what made them late was not what they cost (the page's own work, a window back). At the bottom of
// its ladder a frame that still costs more than a sixth of the page's thread is spaced out until it does not (a renderer
// without a GPU, which the page only meets when the motion is forced on: lib/motion.ts holds the drawings still there).
const lives = new Set<LiveCreature>();
const governor = new Governor();
/** The pixels a frame fills at a scale: every scene the loop draws in it (sceneSize, as each fits), summed, since a frame draws them
 *  all (the stage and a picture-in-picture, the floating card: its sharp canvas, the same at every rung). A scene not drawn (held still, the poster, out of the page) adds none. */
export function drawnFill(scale: number): number {
  let sum = 0;
  for (const live of lives) if (live.drawsFrames()) sum += live.areaAt(scale);
  return sum;
}
// What a step costs is judged on the pixels the stage draws at each rung.
governor.measureBy(drawnFill);
/** Whether the governor has been started (on the first frame of motion: the first frames, which compile programs, are not judged). */
let judging = false;
/** For diagnostics and tests: the creature's quality rung now, or fixed at one (null: judged again). */
export const creatureQuality = {
  tier: () => governor.tier,
  pin(tier: number | null) { if (governor.pin(tier)) retier(); },
};
function retier() { for (const live of lives) live.requality(); }
let frameId = 0, last = 0;
/** A refresh's jitter: a frame asked for every 33.3 ms is drawn on the refresh within this of it (a 60, 90 or 120 Hz screen alike). */
const SLACK_MS = 4;
const wanted = () => { for (const live of lives) if (live.wantsFrames()) return true; return false; };
function frame(ms: number) {
  frameId = 0;
  const gap = ms - last;
  if (gap >= governor.every - SLACK_MS) {
    last = ms;
    const t0 = performance.now();
    // Only motion is judged: a creature held still (reduced motion, a key pose drawn on a change) asks for few frames, and
    // drawing it at fewer pixels would only change what it shows.
    let animated = false, covered = false;
    for (const live of lives) {
      if (live.tick(ms / 1000)) { if (live.animates()) animated = true; }
      else if (live.covered() && live.animates()) covered = true;
    }
    if (animated) {
      if (!judging) { judging = true; governor.start(0, ms); }
      else if (governor.observe(ms, performance.now() - t0, gap)) retier();
    } else if (covered) governor.pause(ms); // moving where nobody sees it: no frame was drawn, which is a pause, not a quick one
  }
  // (not when a creature woke the loop while it drew: that one is already asked for)
  if (!frameId && wanted()) frameId = requestAnimationFrame(frame);
}
function wake() { if (!frameId && wanted()) frameId = requestAnimationFrame(frame); }

const nowS = () => performance.now() / 1000;
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
/** The scene canvas's crop (cropFor): the creature's reach is taken at CROP_MARGIN of its measure, plus CROP_PAD_PX css px, in whole
 *  1/CROP_STEPS of the tile's width; a crop that would be more than CROP_WHOLE of it is the whole tile. */
const CROP_MARGIN = 1.1, CROP_PAD_PX = 14, CROP_STEPS = 64, CROP_WHOLE = 0.9;
/** The share of a tile `fullW` css px wide that the scene canvas takes for a creature reaching `reach` css px from its middle (cropFor). */
export function cropShare(reach: number, fullW: number): number {
  // Only a number that can be laid out: anything else (a reach not measured right, a tile with no width) is the whole tile. A share
  // that is not a number reached the stylesheet as `--crop: NaN`, and `calc(100cqw * NaN)` lays the canvas out zero wide: the
  // stage with no creature on it.
  if (!(Number.isFinite(reach) && reach >= 0 && Number.isFinite(fullW) && fullW > 0)) return 1;
  const share = Math.ceil((2 * (reach * CROP_MARGIN + CROP_PAD_PX) / fullW) * CROP_STEPS) / CROP_STEPS;
  return !(share <= CROP_WHOLE) ? 1 : Math.max(1 / CROP_STEPS, share);
}
/** A phone's scene canvas's rows (cropFor): the creature's rows `top`..`bottom` (css px from the scene's top, of a scene `h` tall), with
 *  CROP_MARGIN of their height and CROP_PAD_PX round them, in whole 1/CROP_STEPS of the scene's height: the share it lays out (`y`) and
 *  where it starts (`top`, a share from the scene's top); more than CROP_WHOLE of it, or anything not a number, is the whole scene. */
export function cropRows(top: number, bottom: number, h: number): { y: number; top: number } {
  if (!(Number.isFinite(top) && Number.isFinite(bottom) && bottom > top && Number.isFinite(h) && h > 0)) return { y: 1, top: 0 };
  const pad = ((bottom - top) * (CROP_MARGIN - 1)) / 2 + CROP_PAD_PX;
  const a = Math.max(0, Math.floor(((top - pad) / h) * CROP_STEPS) / CROP_STEPS), b = Math.min(1, Math.ceil(((bottom + pad) / h) * CROP_STEPS) / CROP_STEPS);
  return b - a <= CROP_WHOLE && b > a ? { y: b - a, top: a } : { y: 1, top: 0 };
}
const GAZE_IN = 0.35, GAZE_HOLD = 0.4, GAZE_OUT = 0.8;

export interface LiveOptions {
  seed: string;
  /** A creature chosen by hand (the lab, a creature shared as a link), instead of the one `seed` rolls. */
  choice?: CreatureChoice;
  canvas: HTMLCanvasElement;
  /** "scene": the stage's tile; "face": the whole creature in a square. */
  framing: "scene" | "face";
  /** The scene's framing, asked each time the canvas changes shape: a camera (the creator's), or a place for the
   *  creature (default: the reference's desktop distance, the feet on the stage scene's ground line). */
  scene?: Framing | FigureFraming | (() => Framing | FigureFraming | null);
  /** The stage's framing (stage-frame.ts): with one, a scene is framed as the stage's voice text needs (the creature at the
   *  tile's optical centre, stepping back for a turn's card), and `scene` is not asked. */
  frame?: StageFrame;
  /** Where the pointer is followed (the stage's tile); none: the eyes keep their own gaze. */
  gazeFrom?: HTMLElement | null;
  /** The voice's level now, 0..1: the agent's while it speaks, the person's while it listens. */
  level?: (mood: AvatarMood) => number;
  /** The state it starts in, and what it has on the go (a startle only if the step says an entrance is under way). */
  mood?: AvatarMood;
  step?: CreatureStep;
  /** Moving (default), or holding still in its key pose. */
  moving?: boolean;
  /** A face drawn sharp: on the "card" stage, its canvas as many device pixels as its box (the floating card's creature). */
  sharp?: boolean;
  /** A sharp face framed whole (WHOLE_FACE): everything it acts out inside its square, not cut as a portrait's is. */
  whole?: boolean;
}

const slotOf = ({ framing, sharp }: Pick<LiveOptions, "framing" | "sharp">): Slot => (framing === "face" && sharp ? "card" : framing);

/** `changed` is called each time the page's pixel ratio changes (a window moved to another screen, the browser zoomed): a canvas's
 *  css box stays as it was then, which is all a ResizeObserver says. A media query for one ratio says once that it stopped
 *  matching, so each change arms the next. Returns what stops it. */
function watchPixelRatio(changed: () => void): () => void {
  let query: MediaQueryList | undefined;
  function arm() {
    query = globalThis.matchMedia?.(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    query?.addEventListener("change", on, { once: true });
  }
  function on() { arm(); changed(); } // (armed first: the next change is not lost to what `changed` does)
  arm();
  return () => query?.removeEventListener("change", on);
}

/** A creature drawn into a canvas for as long as it is mounted: moving (its state's motion, about 30 frames a second) or
 *  still (its key pose, drawn again on each change and while the pointer moves its eyes). */
export class LiveCreature {
  private stage: RigStage;
  private slot: Slot;
  private item: Item;
  private mood: AvatarMood = "idle";
  private moving = true;
  private needDraw = true;
  /** It has been drawn: its canvas shows it. */
  private shown = false;
  /** Its canvas had no box when last asked to draw: it waits for one (its box observer) instead of asking for frames. */
  private hidden = false;
  /** Its canvas has a box, but the page does not show it: the room it is in is skipped (content-visibility: hidden, as under Settings).
   *  Nothing says when that ends (its box does not change), so a creature in motion goes on asking for frames and is drawn at the first
   *  one it is seen in; one at rest waits for `watch`. */
  private unseen = false;
  /** Unseen with nothing moving, it waits for an IntersectionObserver (`watch`) to say its canvas is on screen again, instead of asking
   *  for a frame at each refresh: `asleep` once that observer has said it is not. `blind`: it said it is, while the page still skipped
   *  the room, so this browser does not report a skipped room and the creature keeps asking for frames. */
  private watch: IntersectionObserver | null = null;
  private asleep = false;
  private blind = false;
  /** Disposed already: a second dispose (a late cleanup) does nothing. */
  private disposed = false;
  private react: { expr?: string; hop?: number; t0: number; until: number } | null = null;
  private ix = { gaze: null as [number, number] | null, gz: [0, 0] as [number, number], w: 0, left: -1e9, last: 0 };
  private look: Framing | null = null;
  private lookKey = "";
  private off: Array<() => void> = [];
  private sized = "";
  /** The canvas's box as last laid out (css px), and the governor's scale its pixels were sized for. */
  private css = { w: 0, h: 0 };
  private scaled = 1;
  /** The share of the stage's width the scene canvas is laid out at (1: the whole tile; see cropFor). */
  private laid = 1;
  /** The share of the stage's height it is laid out at, and its top, a share of that height from the scene's top (1 and 0: all of it;
   *  a phone's, cropFor). */
  private laidY = 1;
  private laidTop = 0;
  /** The canvas is fit again (its crop, its pixels) in the task that draws its next frame, before it is drawn into, so it is never
   *  shown cleared nor its last frame shown moved: the framing moved (the framer's reframed: the rows it needs), or the stage asked
   *  again (its ceilings, its rows). */
  private refit = false;
  private step: CreatureStep = {};
  /** The base act built for the step (its name and start), so the same step is not built again. */
  private baseKey: string | null = null;
  private moodTimer: ReturnType<typeof setTimeout> | undefined;
  /** The start of the last entrance it was startled for (wall-clock). */
  private startledAt: number | null = null;
  /** The stage's framing, where it has one (`frame`), and whether it is still easing toward its target. */
  private framer: StageFramer | null = null;
  private easing = false;
  /** A face's own framing (FACE, or WHOLE_FACE for a sharp face framed whole), and the zoom at which everything it can act out
   *  fits its square (from its footprint, extent.ts; null until measured). */
  private faceFraming: { zoom: number } | null = null;
  private reachZoom: number | null = null;
  /** Until then, a moving face's zoom from its provisional reach (extent.ts), worked out once: it never changes from frame to frame. */
  private provisionalZoom: number | null = null;

  constructor(stage: RigStage, private opts: LiveOptions) {
    this.stage = stage;
    this.slot = slotOf(opts);
    const face = opts.framing === "face";
    this.item = stage.add(rigSpec(opts.choice ?? creatureFromSeed(opts.seed)), opts.canvas, face ? { ...(opts.sharp && opts.whole ? WHOLE_FACE : FACE), off: 0 } : { turn: 0, off: 0 });
    this.moving = opts.moving ?? true;
    // A canvas reused for another creature keeps nothing the last one wrote on it (the stage builds one again on its canvas whenever
    // another conversation comes on it, or creatures can be drawn again after a lost context: CharacterAvatar). It is not measured
    // until this one is, nor easing (e2e and tests wait on both), nor laid out at the last one's crop: this creature starts at the
    // whole tile (`laid` 1) and reads the tile's width from the canvas's box at that share (cropTo). Left at the last crop, its box was
    // taken for the whole tile, the share worked out from it came to nearly all of it, so it was never written, and the canvas stayed
    // as narrow as the last creature needed: a wider one, or the same one in a narrower window, was cut at its edges (operator,
    // 2026-11-12: the busy cogs and the crank's machine sliced by one vertical line).
    delete opts.canvas.dataset.reach;
    opts.canvas.removeAttribute("data-easing");
    for (const name of ["--crop", "--crop-y", "--crop-top"]) opts.canvas.style.removeProperty(name);
    if (face) {
      // A moving face holds every act it can play inside its square: its footprint, measured once per shape on the page (until
      // then, and while it holds still, the pose it is drawn in: faceZoom).
      this.faceFraming = { zoom: (opts.sharp && opts.whole ? WHOLE_FACE : FACE).zoom };
      if (this.moving) this.measureFace();
    }
    this.fit();
    if (opts.frame && !face) {
      this.framer = new StageFramer({ stage, item: this.item, canvas: opts.canvas, poke: () => this.poke(),
        render: (zoom, lookY, state, into) => { const shown = this.item.canvas; this.item.canvas = into; const putBack = state === "idle" ? this.putActsAway() : null;
          try { this.draw(nowS(), true, { zoom, lookY, state }); } finally { putBack?.(); this.item.canvas = shown; } },
        mood: () => this.mood, drawn: () => !MODES[this.mood].poster, aspect: () => this.fullAspect(),
        rows: () => ({ share: this.laidY, top: this.laidTop }),
        // (by the frame that draws it: a canvas resized now would show cleared until then; draw)
        reframed: () => { if (this.moving && (this.laidY < 1 || this.framer?.rowsReach(this.tile.w, this.tile.h))) { this.refit = true; this.poke(); } },
        // (its crop, the same: by the frame that draws it)
        measured: () => { opts.canvas.dataset.reach = "measured"; this.refit = true; this.poke(); } }, opts.frame);
      this.framer.hold(!this.moving);
      this.fit(false); // (asks the framer for the creature's reach: its acts are measured from here, and the canvas cropped when they are)
    }
    this.setMood(opts.mood ?? "idle", { step: opts.step });
    const box = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { const resized = this.fit(); this.hidden = false; this.unseen = false; this.stopWatch(); this.canvasChanged(); this.redrawn(resized); });
    // A sharp face also follows its pixel ratio (a window moved to another screen), where the browser says so.
    if (opts.sharp) { try { box?.observe(opts.canvas, { box: "device-pixel-content-box" }); } catch { box?.observe(opts.canvas); } } else box?.observe(opts.canvas);
    // The stage's scene is scaled to its tile (call.css .stage-scene): a tile that grows in its own shape leaves the canvas's laid-out
    // box as it was, so the tile is observed too (the floating card's picture resized by its grip kept the pixels of its old size).
    if (!face && opts.gazeFrom) box?.observe(opts.gazeFrom);
    this.off.push(() => box?.disconnect());
    this.off.push(() => this.stopWatch());
    // The stage's ceilings follow what it says it is (its first ask, a window turned between a phone's rules and a desktop's), and a
    // phone's rows what it asks: taken by the frame that draws them (refit).
    if (opts.frame && !face) this.off.push(opts.frame.listen(() => { this.refit = true; this.poke(); }));
    // Where the pixels depend on the pixel ratio (the stage's, a sharp face's), the ratio is watched too: a window moved between
    // a 1× and a 2× screen keeps its css box, so no observer above would refit the canvas (blurry on the sharper screen, wasted
    // fill on the other); and not every browser has the device-pixel box the sharp face asks for.
    if (opts.framing !== "face" || opts.sharp) this.off.push(watchPixelRatio(() => { if (this.fit()) { this.canvasChanged(); this.redrawn(true); } }));
    const from = opts.gazeFrom;
    if (from) {
      // T23: only the gaze follows the pointer (the finger while touching); touching does nothing else
      const at = (e: PointerEvent) => { this.ix.gaze = this.gazeAt(e); this.poke(); };
      const leave = () => { this.ix.gaze = null; this.ix.left = nowS(); this.poke(); };
      from.addEventListener("pointermove", at);
      from.addEventListener("pointerdown", at);
      from.addEventListener("pointerleave", leave);
      this.off.push(() => { from.removeEventListener("pointermove", at); from.removeEventListener("pointerdown", at); from.removeEventListener("pointerleave", leave); });
    }
    lives.add(this);
    wake();
  }

  /** Whether this scene is drawn at a desktop's ceilings: its stage's framing says the device is a desktop (a fine pointer or the
   *  desktop app, never a handset in any orientation: FrameAsk.desktop). Held still too (reduced motion, a renderer with no GPU): the
   *  screen's own pixels, all of them. A scene with no framing, not asked yet, or a handset's keeps the phone's. */
  private desktop(): boolean { return this.opts.frame?.request?.desktop === true; }

  /** The pixels to a css px it is drawn for: the screen's, and where a desktop's stage moves, or for a sharp face, never under 2. On a
   *  plain screen each pixel is then brought down from four, so a line one pixel thin is as clean there as on a sharp one. The stage's
   *  are the governor's to take back where its frames do not hold, as a sharp screen's are (quality.ts). A stage held still has no
   *  governor, may have no GPU, and is drawn again for every move of the pointer it looks at: the screen's own pixels. A sharp face
   *  held still looks at nothing, and is drawn once; and a small stage (the floating card's) costs less at 2 than the room's does at 1. */
  private pixelRatio(): number {
    const dpr = globalThis.devicePixelRatio || 1, small = this.css.w * this.css.h * 4 <= SCENE_MAX_AREA;
    return this.opts.sharp || (this.desktop() && (this.moving || small)) ? Math.max(2, dpr) : dpr;
  }

  /** The canvas takes its box's shape, so nothing is stretched, and as many pixels as the box shows (quality.ts sceneSize, at
   *  the governor's scale), within the stage's ceilings. `measure`: the box is read again (a layout), else it is as last read. */
  private fit(measure = true): boolean {
    // the box as laid out, fractions kept (the creator's getBoundingClientRect): a scaled scene keeps its shape
    const { canvas } = this.opts;
    if (measure) { const box = canvas.getBoundingClientRect(); this.css = { w: box.width, h: box.height }; }
    this.readTile();
    if (this.opts.framing !== "face" && this.cropTo()) { const box = canvas.getBoundingClientRect(); this.css = { w: box.width, h: box.height }; }
    const { w, h } = this.css;
    let W: number, H: number;
    if (this.opts.framing === "face") {
      // A sharp one: its box's pixels (pixelRatio; a box not laid out yet: the still face's size, until it is and the observer asks again)
      W = H = this.opts.sharp && (w > 0 || h > 0) ? Math.min(CARD_MAX_PX, Math.max(CARD_MIN_PX, Math.ceil(Math.max(w, h) * this.pixelRatio()))) : FACE_PX;
    } else {
      this.scaled = governor.scale;
      ({ width: W, height: H } = sceneSize(w, h, this.pixelRatio(), this.scaled, this.desktop()));
    }
    const key = W + "x" + H;
    if (key === this.sized) return false;
    this.sized = key;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W; canvas.height = H;
      // A canvas the loop draws frames of took other pixels (a window dragged, another screen, its crop): the frames that remake its
      // buffers and solve its framing again are not what it costs (web#573), so they are not judged. Only then: a creature built
      // again on the same canvas at its size (the floating card's, on every update of the call) holds nothing back.
      if (this.slot !== "face") governor.settle(performance.now());
    }
    return true;
  }

  /** The scene canvas is laid out over the middle of the tile that the creature can reach, not the whole of it (the creature is about
   *  half the stage's height and a fraction of its width; the rest was fill for nothing): the share of the tile's width it needs while
   *  it moves (the framer measures the widest of its acts: a desktop's tile, a phone's, web#683), 1 while it is held still (drawn once).
   *  Centred on the creature. Its height: a desktop's is the tile's (its framing steps back and rises for the cards, within the tile);
   *  anything else's, a phone's either way up, the rows it reaches at every framing it has stood at on this tile (rowsReach: a tall
   *  tile's creature fills its width, so its height is where the pixels go, web#683), once it stands at the first: they only grow, so a
   *  call settles on one crop instead of laying out the canvas, and making its buffers again, at each change of framing. Whole
   *  1/CROP_STEPS, so a resize does not shift it by a pixel. */
  private cropFor(fullW: number, h: number): { x: number; y: number; top: number } {
    const whole = { x: 1, y: 1, top: 0 };
    const ask = this.opts.frame?.request;
    if (!this.framer || !this.moving || !ask || !(fullW > 0 && h > 0)) return whole;
    const reach = this.framer.reach(fullW, h); // css px from the middle, or null while it is being measured
    if (reach == null) return whole;
    if (ask.desktop) return { ...whole, x: cropShare(reach, fullW) };
    const rows = this.framer.rowsReach(fullW, h); // null until it stands at its first framing here: cropped once, both ways
    return rows ? { x: cropShare(reach, fullW), ...cropRows(rows.top, rows.bottom, h) } : whole;
  }

  /** Lays the canvas out at the shares cropFor says (custom properties styles/call.css reads); whether that changed. */
  private cropTo(): boolean {
    const { canvas } = this.opts, asked = this.cropFor(this.tile.w, this.tile.h);
    // (a share is a finite number between a step and the whole tile, or the whole tile; a top, one the rows it lays out fit under)
    const want = Number.isFinite(asked.x) && asked.x > 0 && asked.x < 1 ? asked.x : 1;
    const cut = Number.isFinite(asked.y) && asked.y > 0 && asked.y < 1 && Number.isFinite(asked.top) && asked.top >= 0 && asked.top + asked.y <= 1;
    const wantY = cut ? asked.y : 1, wantTop = cut ? asked.top : 0;
    if (want === this.laid && wantY === this.laidY && wantTop === this.laidTop) return false;
    this.laid = want; this.laidY = wantY; this.laidTop = wantTop;
    if (want === 1) canvas.style.removeProperty("--crop"); else canvas.style.setProperty("--crop", String(want));
    if (wantY === 1) { canvas.style.removeProperty("--crop-y"); canvas.style.removeProperty("--crop-top"); }
    else { canvas.style.setProperty("--crop-y", String(wantY)); canvas.style.setProperty("--crop-top", String(wantTop)); }
    return true;
  }

  /** The tile (css px): what the canvas would be laid out at uncropped. Kept while what the canvas's box says of it is within half a px:
   *  a crop gives its box back to a layout unit, and the framing, made for the tile's exact shape, would be solved again for each one,
   *  move the creature and ask for the next. */
  private tile = { w: 0, h: 0 };
  private readTile() {
    const w = this.css.w / this.laid, h = this.css.h / this.laidY;
    if (!(Math.abs(w - this.tile.w) < 0.5 && Math.abs(h - this.tile.h) < 0.5)) this.tile = { w, h };
  }
  /** The tile the framing was solved for. */
  private framedTile: { w: number; h: number } | null = null;
  /** The canvas changed: the framing is solved again where the tile did (its size, so its rows), and only its box read again where only
   *  the crop did (a framing is the same for any part of the tile the canvas shows: solving it again would move nothing, yet write the
   *  cards' place again). */
  private canvasChanged() {
    if (this.framedTile === this.tile) { this.framer?.reboxed(); return; }
    this.framedTile = this.tile;
    this.framer?.invalidate();
  }

  /** The camera's aspect: the tile's own, whatever part of it the canvas shows and at however many pixels (their rounding is not a new
   *  shape: each step of the governor, and each crop, had the framing solved again). */
  fullAspect(): number { const ar = this.tile.w / this.tile.h; return Number.isFinite(ar) && ar > 0 ? ar : 1.5; }

  /** The scene's camera for the canvas's shape now. */
  private framingNow(): Framing | null {
    if (this.opts.framing === "face") return null;
    // Worked out again only when the canvas changed shape (fit): a place is asked of the page's layout once, not per frame.
    if (this.look && this.lookKey === this.sized) return this.look;
    const { canvas } = this.opts, ar = this.fullAspect(), asked = this.opts.scene;
    const scene = typeof asked === "function" ? asked() : asked;
    this.lookKey = this.sized;
    if (scene && "lookY" in scene) return (this.look = scene);
    if (scene) this.look = placeFigure(this.stage, this.item.c, ar, scene);
    else {
      // Narrower than a square, the creature takes the width's share instead of the height's.
      const zoom = SCENE_ZOOM / Math.min(1, ar);
      this.look = { zoom, lookY: lookForGround(this.stage, this.item.c, ar, zoom, 357 / 440) };
    }
    return this.look;
  }

  // pointer → gaze, kept moderate: the head also turns toward the gaze, and full range looks cross-eyed (creator.js gazeAt)
  private gazeAt(e: PointerEvent): [number, number] {
    // (over the whole tile: the canvas may be only the middle of it, cropFor)
    const c = this.opts.canvas.getBoundingClientRect(), width = c.width / this.laid, left = c.left - (width - c.width) / 2;
    const height = c.height / this.laidY, top = c.top - this.laidTop * height;
    return [clamp(((e.clientX - left) / width * 2 - 1) * 0.9) * 0.6, clamp(((e.clientY - top) / height * 2 - 1) * 0.9 - 0.05) * 0.5];
  }
  // the eased pointer gaze for this frame: [gx, gy] scaled by how present the pointer is (0 → the creature's own gaze):
  // it eases in on entering (~0.35 s) and, on leaving, holds a moment (0.4 s), then eases calmly back (~0.8 s)
  private easedGaze(): [number, number] | null {
    const ix = this.ix, t = nowS(), dt = Math.min(0.1, Math.max(0, t - ix.last)); ix.last = t;
    if (ix.gaze) { const k = 1 - Math.exp(-dt / 0.07); ix.gz = [ix.gz[0] + (ix.gaze[0] - ix.gz[0]) * k, ix.gz[1] + (ix.gaze[1] - ix.gz[1]) * k]; }
    const want = ix.gaze || t - ix.left < GAZE_HOLD ? 1 : 0;
    ix.w = want > ix.w ? Math.min(1, ix.w + dt / GAZE_IN) : Math.max(0, ix.w - dt / GAZE_OUT);
    const e = ix.w * ix.w * (3 - 2 * ix.w); // smoothstep: soft at both ends
    return e > 0.001 ? [ix.gz[0] * e, ix.gz[1] * e] : null;
  }

  private poke() { this.needDraw = true; wake(); }

  /** Asked to be drawn again after its box or its pixel ratio changed. A canvas that took other pixels was cleared by it, so one that
   *  showed something is drawn in this same task: left to the loop, a card resized at each refresh was cleared again before every
   *  frame of the loop was shown, and the creature was gone for as long as the resize lasted. */
  private redrawn(resized: boolean) { this.poke(); if (resized && this.shown) this.tick(nowS()); }

  /** What it acts out: the product's state, and what it has on the go (`step`: kept from before when not given). Making
   *  an entrance into listening, it is startled for a moment (syncStartle). */
  setMood(mood: AvatarMood, { step }: { step?: CreatureStep } = {}) {
    let changed = mood !== this.mood;
    this.mood = mood;
    if (step) this.step = step;
    const c = this.item.c, M = MODES[mood];
    // the busy cogs: over the head in every working style (T17), none otherwise; the poster clears every act (applyMode)
    const cogs = mood === "working" ? "cogs" : null;
    if (c.act("cogs") !== cogs) { c.setAct("cogs", cogs); changed = true; }
    if (M.poster && c.act("mood")) { this.playMood(null); changed = true; }
    // Entering listening, whatever it had going goes at once, as the creator's applyMode drops the base act and the cogs
    // (the 2D figure's props fell away over its entrance instead): the startle is the whole transition.
    if (this.syncBase()) changed = true;
    if (this.syncStartle()) changed = true;
    // Drawn again only when what it shows changed: told the same state again (its rest restamped while it is quiet, a new
    // state object), a creature held still asks for no frame (the motion guard's rule, e2e/moving-layers.spec.mjs).
    if (changed) this.poke();
  }

  /** What it has on the go, its state unchanged. */
  setStep(step: CreatureStep) { this.step = step; const startled = this.syncStartle(); if (this.syncBase() || startled) this.poke(); }

  /** The creator's startle (STARTLE) on coming into listening, as the reference plays it on every change into listening, a
   *  barge-in on its speech included (creator.js: the mode change, interrupt()). Its clock starts when it came in
   *  (avatar-state.ts `enteredAt`: the room's stamp, the same in every window, kept while it listens), so a copy drawn
   *  late, a remount or another window, plays what is left of it, or nothing once it is over. The reference's 0.55 s, not
   *  the 2D figure's 420 ms entrance (ENTER_MS). Each entrance startles once. Whether it started one. */
  private syncStartle(): boolean {
    const s = this.step;
    if (!MODES[this.mood].enter || s.entered == null || s.entered === this.startledAt) return false;
    this.startledAt = s.entered;
    const k = Math.max(0, Date.now() - s.entered) / 1000;
    if (k >= STARTLE.secs) return false;
    const t0 = nowS() - k;
    this.react = { expr: STARTLE.expr, hop: STARTLE.hop, t0, until: t0 + STARTLE.secs };
    return true;
  }

  /** The act its state and step ask for on the base layer: the working style while it works, the pastime while it rests. */
  private baseAct(): string | null {
    const s = this.step;
    if (MODES[this.mood].poster) return null;
    const name = this.mood === "working" && s.work ? "work-" + s.work : this.mood === "idle" && s.idle && s.idle !== "quiet" ? "rest-" + s.idle : null;
    return name && name in ACTS ? name : null;
  }

  /** Builds the base act the step asks for (the creator's setBase), its clock started where the step began; whether it
   *  changed. */
  private syncBase(): boolean {
    const c = this.item.c, s = this.step, name = this.baseAct();
    const key = name && name + "@" + (s.since ?? "");
    if (key === this.baseKey) return false;
    this.baseKey = key;
    if (!name) { c.setAct("base", null); return true; }
    // A pastime runs for its spell and half a second more: the rotation moves on first (the creator's idleStep). A working
    // style loops until the next one; a pastime with no spell given runs its own (the creator's pinned pastime).
    const spell = s.since != null && s.until != null ? (s.until - s.since) / 1000 : null;
    const L = c.setAct("base", name, name.startsWith("rest-") && spell != null ? { dur: spell + 0.5 } : {});
    if (L) {
      // Its clock from the step's start (the same moment in every window), on the clock the frames are drawn with.
      L.t0 = nowS() - (s.since != null ? Math.max(0, Date.now() - s.since) / 1000 : 0);
      // The cogs came on with the work (setMood, a moment ago, not drawn yet): they turn from the same moment.
      const cogs = c.layers.cogs;
      if (cogs && cogs.t0 == null && name.startsWith("work-")) cogs.t0 = L.t0;
    }
    return true;
  }

  /** Plays a mood over whatever it is doing (the creator's playMood): for `dur` seconds (default: the mood's own, about
   *  3 s), or until replaced (`hold`); null ends the one playing. Meant to be picked from the conversation (DESIGN.md:
   *  "Programmatic moods"); offline (the poster) plays none. */
  playMood(name: string | null, { dur, hold = false }: { dur?: number; hold?: boolean } = {}) {
    clearTimeout(this.moodTimer);
    this.moodTimer = undefined;
    const c = this.item.c, play = !!name && name in ACTS && !MODES[this.mood].poster;
    const L = c.setAct("mood", play ? name : null, { hold, dur });
    // Moving, the rig ends a timed mood itself (it fades out over its last 0.35 s). Held still, no frame comes to end it
    // (the reference's mood stayed until pressed again): it is ended here, on time.
    if (L && !L.hold && L.dur) {
      const it = L;
      this.moodTimer = setTimeout(() => {
        this.moodTimer = undefined;
        if (this.item.c.layers.mood === it && !this.active()) { this.item.c.setAct("mood", null); this.poke(); }
      }, L.dur * 1000);
    }
    this.poke();
  }

  /** The acts playing now, by layer (base, cogs, mood): their names, how far into them it is and how long they run
   *  (seconds; null: on until replaced). */
  acting(): Record<string, { name: string; k: number | null; dur: number | null }> {
    const out: Record<string, { name: string; k: number | null; dur: number | null }> = {};
    for (const [layer, L] of Object.entries(this.item.c.layers)) out[layer] = { name: L.name, k: L.t0 == null ? null : nowS() - L.t0, dur: L.hold ? null : L.dur };
    return out;
  }

  /** Draws the frame `t` seconds into everything it acts out (its state's motion and every act from its start), at once,
   *  whatever the clock says; `still`: its key pose, the acts at `t` (the creator's captureSheet `at`). For the lab's
   *  comparison against the design reference at fixed times. */
  frameAt(t: number, still = false) {
    for (const L of Object.values(this.item.c.layers)) { if (still) L.keyAt = t; else { L.t0 = 0; delete L.keyAt; } }
    this.needDraw = false;
    this.draw(still ? 0 : t, still);
  }

  /** Moving, or holding still in its key pose (reduced motion, no GPU). */
  setMoving(moving: boolean) {
    if (moving === this.moving) return;
    this.moving = moving; this.framer?.hold(!moving);
    if (moving && this.faceFraming) this.measureFace();
    if (this.fit(false)) this.canvasChanged(); // (a creature held still is drawn for the screen's own pixels: pixelRatio)
    this.poke();
  }

  /** The governor moved to another rung: a creature in motion has this canvas sized to it by its next frame (in the task that
   *  draws it, so it is never shown cleared), and drawn then. One held still (reduced motion, a key pose) is left as it is: it
   *  was not what the governor judged, and resizing it would clear and redraw a picture nothing changed; it takes the rung
   *  the governor is on when it is next drawn (tick). */
  requality() { if (this.slot === "scene" && this.animates() && this.scaled !== governor.scale) this.poke(); }

  /** Drawn again at once (a framing or a level source changed). */
  redraw() { this.poke(); }

  /** Its scene's framing is asked again (`scene`), though the canvas kept its shape: the room around it changed. */
  reframe() { this.look = null; this.lookKey = ""; this.poke(); }

  private active(): boolean {
    const M = MODES[this.mood];
    return !M.poster && (!!this.ix.gaze || this.ix.w > 0 || !!this.react || this.moving || this.easing);
  }

  /** The pixels its scene is drawn with at `scale` of the full size (0: not a scene). */
  areaAt(scale: number): number {
    // The floating card's creature (a sharp live face) is drawn at its box's pixels whatever the rung: its fill is constant.
    if (this.slot === "card") return this.opts.canvas.width * this.opts.canvas.height;
    if (this.slot !== "scene") return 0;
    const { width, height } = sceneSize(this.css.w, this.css.h, this.pixelRatio(), scale, this.desktop());
    return width * height;
  }

  /** It is a scene or a floating card the loop draws frames of now: in motion, with a box on the page, its renderer there. */
  drawsFrames(): boolean { return (this.slot === "scene" || this.slot === "card") && this.animates() && !this.hidden && !this.unseen && !seats[this.slot].lost; }

  /** It was not drawn at its last frame because the page does not show its canvas, which has a box (`unseen`). */
  covered(): boolean { return this.unseen && !this.hidden; }

  /** Its frames are motion (it moves, and is not the poster), so the governor judges what they cost. */
  animates(): boolean { return this.moving && !MODES[this.mood].poster; }

  /** It has a frame to draw: a change not drawn yet, or motion (its own, the pointer's gaze, a startle). */
  wantsFrames(): boolean { return !this.hidden && !seats[this.slot].lost && !(this.asleep && !this.active()) && (this.needDraw || this.active()); }

  /** Nothing moves and the page does not show its canvas: it waits to be told it does (the watch), asking for no frame meanwhile (the
   *  motion guard's rule, e2e/motion-guard.spec.mjs: a page whose creatures hold still asks for none). A skipped room keeps its box, so the
   *  box observer says nothing when it is shown again; an IntersectionObserver does report it, out of view and in view again, in the
   *  browsers that have one. Without one, or where it does not report it, the creature goes on asking for frames. */
  private sleepUnseen() {
    if (this.watch || this.blind || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver((entries) => {
      if (this.watch !== watch) return;
      if (!entries[entries.length - 1].isIntersecting) { this.asleep = true; return; }
      if (shownByPage(this.opts.canvas) === false) this.blind = true;
      this.stopWatch();
      this.poke();
    });
    this.watch = watch;
    watch.observe(this.opts.canvas);
  }

  private stopWatch() { this.watch?.disconnect(); this.watch = null; this.asleep = false; }

  /** Whether `stage` is the one it is drawn by. */
  drawnBy(stage: RigStage | null): boolean { return stage === this.stage; }

  /** Draws its frame if it has one; whether it drew. */
  tick(t: number): boolean {
    const { canvas } = this.opts;
    const on = this.active();
    if (!on && !this.needDraw) return false;
    // Its stage's context is gone: the canvas keeps its last frame, and it is drawn again when the context is back.
    if (seats[this.slot].lost) { this.needDraw = true; return false; }
    // Nobody sees a canvas out of the page or with no box (a closed panel, the phone's hidden list): it is drawn when it
    // has one again (its box observer asks for it).
    if (!canvas.isConnected) { this.needDraw = true; this.hidden = true; return false; }
    const seen = shownByPage(canvas);
    if (seen === false) {
      // Nor one whose room the page skips (content-visibility: hidden, as under Settings), though it keeps its box and its size: no frame
      // is drawn into it, and a creature in motion goes on asking for frames, since nothing says when it is shown again (one at rest waits
      // for the watch: sleepUnseen). Whether it has a box is asked once, as it stops being seen (a layout, which the skipped room would not
      // otherwise get: never per frame), and again when its box observer fires.
      this.needDraw = true;
      if (!this.unseen) { this.unseen = true; if (canvas.getClientRects().length === 0) this.hidden = true; }
      if (!this.hidden && !this.active()) this.sleepUnseen();
      return false;
    }
    this.unseen = false;
    this.stopWatch();
    // A canvas that is seen has a box. Where the browser cannot say (null), its box is read, each frame.
    if (seen === null && canvas.getClientRects().length === 0) { this.needDraw = true; this.hidden = true; return false; }
    this.needDraw = false;
    if (this.slot === "scene" && !this.refit && this.scaled !== governor.scale) this.fit(false);
    this.draw(t, !this.moving || !on);
    this.shown = true;
    return true;
  }

  private draw(t: number, still: boolean, camera?: { zoom: number; lookY: number | undefined; state?: string }) {
    const M = MODES[this.mood];
    if (M.poster) return; // offline: the poster stands in for the creature
    if (this.opts.canvas.width === 0 || this.opts.canvas.height === 0) return;
    if (this.react && nowS() > this.react.until) this.react = null;
    // A trial framing (camera.state) is drawn without the pointer's gaze or a startle: the same pose whenever it is drawn.
    const r = camera?.state ? null : this.react, extra: Record<string, unknown> = {};
    const g = this.opts.gazeFrom && !camera?.state ? this.easedGaze() : null;
    if (g) { extra.gx = g[0]; extra.gy = g[1]; }
    if (r) {
      const k = nowS() - r.t0;
      if (r.hop) extra.dy = -Math.sin(Math.min(1, k / 0.45) * Math.PI) * 9 * r.hop;
      extra.expr = r.expr;
    }
    const item = this.item;
    let framed = camera ?? this.framer?.step() ?? null;
    // The canvas fit again where it was asked to be (refit), here: after the framing stepped (a step may solve a new pose, whose rows
    // the canvas must hold) and before the frame is drawn, in the same task, so this frame is the first shown in the new crop. The
    // framing is then stepped again for the canvas as it now is: a new tile solves it again (canvasChanged), and a framing stepped
    // for the old one would draw this frame off its crop (the step reads the clock: a second one in a frame eases nothing further).
    if (!camera && this.refit) { this.refit = false; this.fit(false); this.canvasChanged(); framed = this.framer?.step() ?? null; }
    const view = framed ? null : this.framingNow();
    if (!camera) {
      const easing = !!framed && "moving" in framed && !!framed.moving;
      // said on the canvas while it eases to a new framing (`data-easing`), written only as that starts and ends
      if (easing !== this.easing && this.slot === "scene") this.opts.canvas.toggleAttribute("data-easing", easing);
      this.easing = easing;
    }
    if (view || framed) {
      // As the creator draws its stage (viewCam): the camera takes the canvas's shape. The renderer takes it too (sizeStage), so
      // the frame is rendered at the pixels it is shown in; the reference rendered 1152 × 768 and resampled it into the canvas.
      const cam = this.stage.camera, ar = this.fullAspect();
      if (cam.aspect !== ar) { cam.aspect = ar; cam.updateProjectionMatrix(); }
    }
    item.spec.state = camera?.state ?? M.state;
    item.spec.expr = item.spec.state ? undefined : "neutral";
    item.opts.extra = extra;
    if (framed) { item.opts.zoom = framed.zoom; item.opts.lookY = framed.lookY; }
    else if (view) { item.opts.zoom = view.zoom; item.opts.lookY = view.lookY; }
    const lvl = M.voice && this.opts.level ? this.opts.level(this.mood) : 0;
    // The scene's and the card's stage draw as many pixels as the canvas holds (and are drawn into it one to one; a trial
    // render's smaller canvas takes the same frame resampled).
    if (this.slot !== "face") this.sizeStage();
    // A face stands as far back as what it shows needs to stay inside its square (faceZoom).
    if (this.faceFraming && !camera) item.opts.zoom = this.faceZoom(t, lvl, still);
    // A cropped canvas shows its part of the tile's frame: the same camera, windowed (the view offset is only on for the draw). A
    // trial framing (`camera`) is read over the tile's whole height, whatever rows the canvas shows: the framer reads where a trial
    // puts the creature anywhere on the tile (its rows resampled into the trial's own canvas, as tall as the tile).
    const { canvas } = this.opts, camera3 = this.stage.camera, windowed = this.slot === "scene" && (this.laid < 1 || this.laidY < 1) && canvas.width > 0;
    if (windowed) {
      const fullW = canvas.width / this.laid, fullH = canvas.height / this.laidY, x = (fullW - canvas.width) / 2;
      if (camera) camera3.setViewOffset(fullW, fullH, x, 0, canvas.width, fullH);
      else camera3.setViewOffset(fullW, fullH, x, this.laidTop * fullH, canvas.width, canvas.height);
    }
    try { this.stage.draw(item, t, lvl, still); } finally { if (windowed) camera3.clearViewOffset(); }
  }

  /** Every act (props, cogs, a pastime) out of the drawing until what it returns is called: the creature at rest is framed the same
   *  whatever it has on the go. */
  private putActsAway(): () => void {
    const c = this.item.c, acts = c.layers, shown = Object.values(acts).flatMap((act) => act.groups).filter((g) => g.visible);
    c.layers = {}; for (const g of shown) g.visible = false;
    return () => { c.layers = acts; for (const g of shown) g.visible = true; };
  }

  /** A moving face's footprint asked for (once): its zoom from it when it comes. A face held still never needs it. */
  private measureFace() {
    if (this.faceMeasuring) return;
    this.faceMeasuring = true;
    this.off.push(footprintOf(this.stage, this.item.spec, (F) => {
      this.reachZoom = fittedFace(this.stage, this.item, this.faceFraming!, F.reach.all);
      this.opts.canvas.dataset.reach = "measured";
      if (this.moving) this.poke();
    }, () => { this.faceMeasuring = false; }));
  }
  private faceMeasuring = false;

  /** A face's zoom for this frame: moving, the one that holds every act it can play (its footprint); held still, or until its
   *  footprint is measured, the one that holds the pose it is drawn in (posed here first, as the draw will pose it). */
  private faceZoom(t: number, lvl: number, still: boolean): number {
    const framing = this.faceFraming!;
    if (!still) {
      if (this.reachZoom != null) return this.reachZoom;
      if (this.provisionalZoom == null) {
        const { spec } = this.item, was = { state: spec.state, expr: spec.expr, extra: this.item.opts.extra };
        spec.state = "idle"; spec.expr = undefined; this.item.opts.extra = undefined;
        this.stage.pose(this.item, 0, 0, true);
        this.provisionalZoom = fittedFace(this.stage, this.item, framing, provisionalReach(this.item.c).all);
        spec.state = was.state; spec.expr = was.expr; this.item.opts.extra = was.extra;
      }
      return this.provisionalZoom;
    }
    this.item.opts.zoom = framing.zoom;
    this.stage.pose(this.item, t, lvl, still);
    return fittedFace(this.stage, this.item, framing, posedPoints(this.item.c, { stride: 3 }));
  }

  /** The scene's and the card's stage renderer take their canvas's size, when that changed, and never draw a line thinner than a css
   *  pixel (three quarters of one in the card, a small face): what the canvas holds of one, whatever rung or screen it is drawn for. */
  private sizeStage() {
    const { width, height } = this.opts.canvas;
    this.stage.setRenderSize(width, height);
    this.stage.leastLine = (this.css.h > 0 ? height / this.css.h : globalThis.devicePixelRatio || 1) * (this.slot === "card" ? 0.75 : 1);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.moodTimer);
    this.framer?.dispose();
    // Its canvas may be drawn into next by another creature (a conversation switched on the stage): it never shows this one.
    const { canvas } = this.opts;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    lives.delete(this);
    for (const off of this.off) off();
    dispose(this.item, this.stage);
    // The last sharp face gone: its stage goes too (vacate).
    if (this.slot === "card" && ![...lives].some((live) => live.drawnBy(this.stage))) vacate("card", this.stage);
  }
}

/** A creature drawn into `canvas` until disposed; null where creatures cannot be drawn. */
export function mountCreature(opts: LiveOptions): LiveCreature | null {
  const stage = stageOf(slotOf(opts));
  return stage ? new LiveCreature(stage, opts) : null;
}

// ---------- still faces ----------
// A face that does not move is one render, kept: the sidebar, the transcript and the header draw the same conversation
// many times. Rendered a few per frame, so a long list does not hold the page up.
const FACES = 48;
const faces = new Map<string, HTMLCanvasElement>();
const built = new Map<string, Item>();
interface FaceJob { key: string; seed: string; expr: string; choice?: CreatureChoice; done: Set<(face: HTMLCanvasElement | null) => void> }
const queue: FaceJob[] = [];
let queued = 0;
/** Each still face drawn into a canvas and not stopped yet: what asks for it again when the face stage is back (backUp). */
const shownFaces = new Set<() => void>();

/** Whether the face stage's context is lost, told or not yet: the browser tells the page (an event) a while after it is
 *  gone, and what is rendered meanwhile is blank. */
function faceLost(): boolean {
  if (seats.face.lost) return true;
  try { return seats.face.stage?.renderer.getContext().isContextLost() ?? false; } catch { return false; }
}

/** The faces waiting are not rendered (the face stage cannot draw): each is told so, with null. */
function dropFaces() {
  for (const job of queue.splice(0)) for (const done of job.done) done(null);
}

function renderFace(seed: string, expr: string, choice?: CreatureChoice, px = FACE_PX, line = FACE_LINE): HTMLCanvasElement | null {
  const stage = stageOf("face");
  if (!stage) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  let item = built.get(seed);
  if (!item) {
    if (built.size >= 12) { const [old, it] = built.entries().next().value!; built.delete(old); dispose(it, stage); }
    item = stage.add(rigSpec(choice ?? creatureFromSeed(seed)), canvas, { ...FACE, off: 0 });
    built.set(seed, item);
  }
  item.canvas = canvas;
  // As the reference draws every still face (creator.js specOf, animate on: renderFace, the card's states row): the idle
  // key pose, with the state's expression over it.
  item.spec.state = "idle";
  item.spec.expr = expr;
  item.opts.extra = {};
  // The whole of it in the square, its shadow included: posed as the draw will pose it, and stepped back from the face render
  // only where it reaches past it (fittedFace).
  item.opts.zoom = FACE.zoom;
  stage.pose(item, 0, 0, true);
  item.opts.zoom = fittedFace(stage, item, FACE, posedPoints(item.c));
  // (the stage is the page's faces': another size is this render's alone)
  stage.setRenderSize(px, px); stage.leastLine = line;
  try { stage.draw(item, 0, 0, true); } finally { stage.setRenderSize(FACE_PX, FACE_PX); stage.leastLine = FACE_LINE; }
  return canvas;
}

/** The face of `key`, kept once rendered (the oldest let go past FACES); null where its stage cannot draw. */
function faceOf(key: string, seed: string, expr: string, choice?: CreatureChoice): HTMLCanvasElement | null {
  const kept = faces.get(key);
  if (kept) return kept;
  const face = renderFace(seed, expr, choice);
  // (rendered on a lost context it is blank: never kept, and rendered again when the context is back)
  if (!face || faceLost()) return null;
  if (faces.size >= FACES) faces.delete(faces.keys().next().value!);
  faces.set(key, face);
  return face;
}

function drain() {
  queued = 0;
  // A lost context renders blank: the faces wait for it to be back (or are dropped if it is not, setDown).
  if (faceLost()) return;
  const until = performance.now() + 12;
  while (queue.length && performance.now() < until) {
    const job = queue.shift()!;
    const face = faceOf(job.key, job.seed, job.expr, job.choice);
    // (lost as it rendered: it waits for the context to be back, whose backUp drains the queue again)
    if (!face && faceLost()) { queue.unshift(job); return; }
    if (!face) { for (const done of job.done) done(null); dropFaces(); return; }
    for (const done of job.done) done(face);
  }
  if (queue.length) queued = requestAnimationFrame(drain);
}

/** How a still face is drawn: `now`, rendered before drawFace returns when it is not yet (a face that must never show
 *  blank: the transcript's, T40), rather than with the faces queued a few a frame; `drawn`, told each time the canvas
 *  is painted with it. */
export interface FaceDrawing { now?: boolean; drawn?: (face: HTMLCanvasElement) => void }

/** Where a still face's creature stands inside its FACE_PX square, in pixels of the render: the extent of what is drawn
 *  (hats and ears included; the floor shadow, which is translucent, is not: it would pull the creature off its centre and its feet
 *  off the baseline), measured once per kept face. A card that stands the creature out of its square
 *  fits it from this (../fit-pop.ts). */
export interface FaceBox { t: number; b: number; l: number; r: number; w: number; h: number }
/** The alpha above which a pixel is the creature and not its shadow (its ink outline is opaque). */
const SOLID = 140;
let boxes = new WeakMap<HTMLCanvasElement, FaceBox | null>();
export function faceBox(face: HTMLCanvasElement): FaceBox | null {
  if (boxes.has(face)) return boxes.get(face)!;
  let box: FaceBox | null = null;
  const g = face.getContext("2d");
  if (g) {
    const { width: w, height: h } = face, d = g.getImageData(0, 0, w, h).data;
    let t = h, b = -1, l = w, r = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > SOLID) { if (y < t) t = y; if (y > b) b = y; if (x < l) l = x; if (x > r) r = x; }
    if (b >= 0) box = { t, b, l, r, w, h };
  }
  boxes.set(face, box);
  return box;
}

/** Draws `face` into `canvas` at `w` × `h` px. A long step down, the page's or a canvas's own, leaves a thin line soft or broken, so it
 *  is taken to twice, four or eight times the size first and halved from there: each pixel is the mean of the four it stands for. */
function paintFace(canvas: HTMLCanvasElement, face: HTMLCanvasElement, w: number, h: number) {
  let n = 1, from = face;
  while (w * n < face.width) n *= 2;
  for (; n > 1; n /= 2) {
    const step = document.createElement("canvas");
    step.width = w * n; step.height = h * n;
    step.getContext("2d")?.drawImage(from, 0, 0, step.width, step.height);
    from = step;
  }
  canvas.width = w; canvas.height = h; // (and clears it)
  canvas.getContext("2d")?.drawImage(from, 0, 0, w, h);
}

/** `paint` is told the device pixels the box of `canvas` covers, before the page is next painted and again whenever they change (its size,
 *  where it falls between two pixels, the screen's pixel ratio); never while it has no box. Returns what stops it. */
function followPixels(canvas: HTMLCanvasElement, paint: (w: number, h: number) => void): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  let css = { width: 0, height: 0 }, unwatch = () => {};
  const tell = (w: number, h: number) => { if (w > 0 && h > 0) paint(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const scaled = () => { const dpr = globalThis.devicePixelRatio || 1; tell(css.width * dpr, css.height * dpr); };
  const box = new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1], exact = entry.devicePixelContentBoxSize?.[0];
    css = entry.contentRect;
    // (its box to the pixel; under an emulated screen Chromium says css pixels there, which would be drawn soft)
    if (exact && Math.abs(exact.inlineSize - css.width * (globalThis.devicePixelRatio || 1)) <= 1) tell(exact.inlineSize, exact.blockSize); else scaled();
  });
  // (a browser that does not say a box's device pixels does not say either that their ratio changed)
  try { box.observe(canvas, { box: "device-pixel-content-box" }); } catch { box.observe(canvas); unwatch = watchPixelRatio(scaled); }
  return () => { box.disconnect(); unwatch(); };
}

/** The still face of `seed` with `expr` (STILL_EXPR), drawn into `canvas` as soon as it is rendered: at once when it already is. The canvas
 *  keeps what it showed until then, and from then on as many pixels as its box covers on the screen (a face's FACE_PX until it is laid
 *  out, and at most). Returns what stops it. `choice`: a creature picked by hand, keyed by `seed`. */
export function drawFace(canvas: HTMLCanvasElement, seed: string, expr: string, choice?: CreatureChoice, { now = false, drawn }: FaceDrawing = {}): () => void {
  const key = seed + "\u0000" + expr;
  let unfollow = () => {}, job: FaceJob | undefined;
  const put = (face: HTMLCanvasElement | null) => {
    if (!face) return;
    unfollow();
    paintFace(canvas, face, FACE_PX, FACE_PX);
    unfollow = followPixels(canvas, (w, h) => {
      const k = Math.min(1, FACE_PX / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
      if (canvas.width !== W || canvas.height !== H) paintFace(canvas, face, W, H);
    });
    drawn?.(face);
  };
  /** Queued: rendered with the others a few a frame, or once a lost context is back. */
  const wait = () => {
    job = queue.find((x) => x.key === key);
    if (!job) queue.push((job = { key, seed, expr, choice, done: new Set() }));
    job.done.add(put);
    if (!queued) queued = requestAnimationFrame(drain);
  };
  const ready = faces.get(key);
  if (ready) put(ready);
  else if (canDrawCreatures("face")) {
    // Asked for at once: rendered here, unless its stage's context is lost (it renders blank then: the face waits with the
    // queued ones for the context to be back).
    const face = now && !faceLost() ? faceOf(key, seed, expr, choice) : null;
    if (face) put(face); else wait();
  }
  // Rendered and painted again each time the face stage is back (backUp): a lost context, or one that could not be had.
  shownFaces.add(wait);
  return () => { shownFaces.delete(wait); job?.done.delete(put); unfollow(); };
}

/** The creature `seed` rolls, and what its rig is built from (for a page that shows it: the lab, the tests). */
export function creatureOf(seed: string): { choice: CreatureChoice; spec: RigSpec } {
  const choice = creatureFromSeed(seed);
  return { choice, spec: rigSpec(choice) };
}

/** Every act the rig knows (ACTS: the moods, the working styles, the pastimes, the cogs). */
export const actNames = () => Object.keys(ACTS as Record<string, unknown>);

/** The still face of `seed` with `expr`, once rendered (a FACE_PX square), or null where creatures cannot be drawn. */
export function faceImage(seed: string, expr: string): Promise<HTMLCanvasElement | null> {
  if (!canDrawCreatures("face")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    const stop = drawFace(canvas, seed, expr);
    const key = seed + "\u0000" + expr, ready = faces.get(key);
    if (ready) { stop(); resolve(ready); return; }
    const job = queue.find((x) => x.key === key);
    if (!job) { resolve(null); return; }
    job.done.add((face) => { stop(); resolve(face); });
  });
}

/** The same still face rendered at `px` pixels a side, its full line at least `line` of them: for a picture shown larger than a list's
 *  face, where the list's line would be a heavy one. Null where faceImage is. */
export async function faceImageAt(seed: string, expr: string, px: number, line: number): Promise<HTMLCanvasElement | null> {
  const face = await faceImage(seed, expr); // (waits its turn, and for a lost context to be back)
  return face && !faceLost() ? renderFace(seed, expr, undefined, px, line) ?? face : face;
}

// ---------- the offline poster's portrait ----------
// The wanted poster's photo (../scene/poster.js): the creature laughing — smiling eyes and a big open grin, facing straight
// on, without its floor shadow — rendered on the scene's stage into a 768 px square, and measured from its pixels (hats
// and ears included), as the creator's posterPortrait draws it (reference/2026-11-04/src/creator.js). Kept per creature:
// the poster is drawn again on every resize and theme change, the portrait is not.
const PORTRAIT_PX = 768;
const portraits = new Map<string, { img: HTMLCanvasElement; box: [number, number, number, number] }>();
/** The poster's portrait of `seed`'s creature (`choice`: one picked by hand), or null where the stage cannot draw. */
export function posterPortrait(seed: string, choice?: CreatureChoice): { img: HTMLCanvasElement; box: [number, number, number, number] } | null {
  const key = choice ? JSON.stringify(choice) : seed, ready = portraits.get(key);
  if (ready) return ready;
  const stage = stageOf("scene");
  if (!stage || seats.scene.lost) return null;
  const off = document.createElement("canvas"); off.width = off.height = PORTRAIT_PX;
  const item = stage.add(rigSpec(choice ?? creatureFromSeed(seed)), off, { off: 0 });
  // Stage.draw takes the canvas's shape: the stage is put back as it was after (its creature is drawn at its own shape).
  const s = stage as Stage & { floor: { visible: boolean }; camera: Stage["camera"] }, keep = { w: stage.w, h: stage.h, aspect: stage.camera.aspect };
  try {
    stage.camera.clearViewOffset(); stage.camera.aspect = 1; stage.camera.updateProjectionMatrix(); stage.setRenderSize(PORTRAIT_PX, PORTRAIT_PX); // (a fixed stage is sized by its host)
    item.spec.state = undefined; item.spec.expr = "happy"; item.opts.zoom = 1.5; item.opts.turn = 0; item.opts.lookY = undefined;
    // very happy: smiling eyes (the happy lower-lid curve, relaxed lids) and a big open grin, facing straight on
    item.opts.extra = { expr: "happy", bot: 0.42, lid: 0.06, grin: true, gx: 0, gy: 0, tilt: 0, dx: 0, dy: 0, breathe: 0, squash: 0 };
    s.floor.visible = false;
    // the whole of it on the photo: stepped back from 1.5 only where a hat or ears reach past the square (no floor shadow here)
    stage.pose(item, 0, 0.7, true);
    const aim = aimAt(stage, 1);
    item.opts.zoom = fitZoom((zoom) => aim({ ...item.opts, zoom }), posedPoints(item.c, { shadows: false }), 1.5, FACE_ROOM);
    stage.draw(item, 0, 0.7, true);
  } finally {
    s.floor.visible = true;
    dispose(item, stage);
    stage.setRenderSize(keep.w, keep.h);
    stage.camera.aspect = keep.aspect; stage.camera.updateProjectionMatrix();
  }
  // its real extent (hats and ears included), from the pixels
  const g = off.getContext("2d");
  if (!g) return null;
  const d = g.getImageData(0, 0, off.width, off.height).data; let x0 = off.width, y0 = off.height, x1 = 0, y1 = 0;
  for (let y = 0; y < off.height; y += 2) for (let x = 0; x < off.width; x += 2) if (d[(y * off.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const portrait = { img: off, box: (x1 > x0 ? [x0, y0, x1 - x0 + 2, y1 - y0 + 2] : [0, 0, off.width, off.height]) as [number, number, number, number] };
  if (portraits.size >= 8) portraits.delete(portraits.keys().next().value!);
  portraits.set(key, portrait);
  return portrait;
}

// The microphone permission hero (the setup's permissions step, Settings › Permissions): its own stage, in this chunk.
export { mountMicHero, type MicHero } from "./mic-hero";
