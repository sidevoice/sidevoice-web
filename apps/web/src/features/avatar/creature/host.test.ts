import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TIERS } from "./quality";
import { StageFrame } from "./stage-frame";

/* Where WebGL is missing, refused or taken away, the host says so (creaturesDrawable, onCreaturesChange) instead of
 * leaving canvases empty for the rest of the page's life. It tries again on a later mount, and when a lost context comes
 * back it gives the stage a new renderer and draws again. The rig is mocked: the test's DOM has no WebGL, so the stages
 * here are stand-ins whose renderers can be refused, lost and given back. */

const rig = vi.hoisted(() => ({
  refuse: false,
  made: [] as Array<{ renderer: FakeRenderer; draws: number; kind: "scene" | "face"; w: number; h: number; leastLine: number; draw: (item: { spec: { state?: string; expr?: string } }, t: number, level: number, still: boolean) => void }>,
  /** What each draw was asked to show: its state (a pose) and its expression. */
  drawn: [] as Array<{ state?: string; expr?: string; still: boolean }>,
  /** What the framer says the creature reaches from the tile's middle (css px), null: not measured yet. */
  reach: null as number | null,
  /** The rows the framer says the creature reaches on a phone (css px from the scene's top), null: none (a desktop, not measured). */
  rows: null as { top: number; bottom: number } | null,
  /** The host the last framer was made with (its own hooks: rows, reframed). */
  /** What the framer's step does (null: no framing; a phone test moves the framing in it, as a pose solved in a step does). */
  step: null as null | (() => { zoom: number; lookY: number | undefined; moving: boolean } | null),
  framer: null as null | { rows(): { share: number; top: number }; reframed(): void; render(zoom: number, lookY: number | undefined, state: string, into: HTMLCanvasElement): void },
  /** How many times the framing was forgotten (invalidate: the tile changed), and the zoom each draw was drawn at. */
  invalidated: 0,
  zooms: [] as unknown[],
  /** The camera's view offsets set and cleared, in order. */
  views: [] as string[],
}));
interface FakeRenderer { domElement: HTMLCanvasElement; setSize: (width?: number, height?: number) => void; getContext: () => { isContextLost: () => boolean }; forceContextLoss: () => void; dispose: () => void; disposed: boolean }

vi.mock("./rig.js", () => {
  const renderer = (): FakeRenderer => {
    const r: FakeRenderer = { domElement: document.createElement("canvas"), setSize() {}, getContext: () => ({ isContextLost: () => false }), forceContextLoss() {}, dispose() { r.disposed = true; }, disposed: false };
    return r;
  };
  class Stage {
    renderer: FakeRenderer;
    kind: "scene" | "face";
    w = 256;
    h = 256;
    draws = 0;
    leastLine = 1;
    items: unknown[] = [];
    scene = { remove() {} };
    camera = { aspect: 1, updateProjectionMatrix() {},
      setViewOffset: (fw: number, fh: number, x: number, y: number, w: number, h: number) => { rig.views.push([fw, fh, x, y, w, h].join(",")); },
      clearViewOffset: () => { rig.views.push("clear"); } };
    /** As the real stage's: the renderer takes the size (and says so). */
    setRenderSize(w: number, h: number) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.renderer.setSize(w, h); }
    constructor(_px: number, mode?: string, _opts?: object) {
      if (rig.refuse) throw new Error("THREE.WebGLRenderer: Error creating WebGL context.");
      this.kind = mode === "wide" ? "scene" : "face";
      this.renderer = renderer();
      rig.made.push(this);
    }
    add(spec: object, canvas: HTMLCanvasElement, opts: object) {
      const item = { c: { root: { traverse() {} }, layers: {}, act: () => null, setAct() {} }, canvas, spec, opts, off: 0 };
      this.items.push(item);
      return item;
    }
    draw(item: { spec: { state?: string; expr?: string } }, _t: number, _level: number, still: boolean) {
      this.draws += 1;
      rig.drawn.push({ state: item.spec.state, expr: item.spec.expr, still });
      rig.zooms.push((item as { opts?: { zoom?: number } }).opts?.zoom);
    }
    /** The pose a draw shows, drawing nothing (what the faces are fitted on: extent.ts, mocked below). */
    pose() {}
  }
  return { Stage, ACTS: {} };
});
// The framer solves a framing on the pixels it renders (a 2D readback this DOM does not have): here it answers nothing, and the
// host's own part of the stage's ask (its pixels) is what is tested.
vi.mock("./stage-framer", () => ({ StageFramer: class { constructor(host: never) { rig.framer = host; } hold() {} invalidate() { rig.invalidated += 1; } reboxed() {} step() { return rig.step?.() ?? null; } dispose() {} reach() { return rig.reach; } rowsReach() { return rig.rows; } } }));
// What a creature reaches (extent.ts) is measured on the real rig (never-clipped.test.ts): here every creature fits its framing.
vi.mock("./extent", () => ({ aimAt: () => () => ({}), fitZoom: (_aim: unknown, _points: unknown, from: number) => from, footprintOf: () => () => {}, posedPoints: () => [], provisionalReach: () => [] }));
vi.mock("./accessories.js", () => ({}));
vi.mock("./acts.js", () => ({}));

type Host = typeof import("./host");
let host: Host;
let clock = 0;
beforeEach(async () => {
  vi.resetModules();
  rig.refuse = false;
  rig.made.length = 0;
  rig.drawn.length = 0;
  rig.views.length = 0;
  rig.reach = null;
  rig.rows = null;
  rig.step = null;
  rig.invalidated = 0;
  rig.zooms.length = 0;
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  host = await import("./host");
});
/** The creatures a test mounted, let go of after it, so none draws on into the next test. */
const mounted: Array<{ dispose(): void }> = [];
const mount = (opts: Parameters<Host["mountCreature"]>[0]) => { const live = host.mountCreature(opts); if (live) mounted.push(live); return live; };
afterEach(() => { for (const live of mounted.splice(0)) live.dispose(); for (const element of canvases.splice(0)) element.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

const webgl = () => vi.stubGlobal("WebGLRenderingContext", function WebGLRenderingContext() {});
/** A canvas in the page with a box, as a creature's is. */
const canvases: HTMLCanvasElement[] = [];
function canvas() {
  const element = document.createElement("canvas");
  element.getClientRects = () => [new DOMRect(0, 0, 144, 144)] as unknown as DOMRectList;
  document.body.append(element);
  canvases.push(element);
  return element;
}
const lose = (stage: (typeof rig.made)[number]) => {
  const event = new Event("webglcontextlost", { cancelable: true });
  stage.renderer.domElement.dispatchEvent(event);
  return event;
};
const giveBack = (stage: (typeof rig.made)[number]) => stage.renderer.domElement.dispatchEvent(new Event("webglcontextrestored"));
/** The page's stage for `kind`: the first made (a new renderer later is moved into it). */
const stageFor = (kind: "scene" | "face") => rig.made.find((stage) => stage.kind === kind)!;
/** The stage's creature, framed by hand (the test's DOM lays nothing out to place it by). */
const onStage = { seed: "t1", framing: "scene" as const, scene: { zoom: 1, lookY: 0 }, moving: false };

test("without WebGL nothing is drawn and the page is told so; a mount a while later tries again", async () => {
  const told = vi.fn();
  host.onCreaturesChange(told);
  expect(host.creaturesDrawable("face")).toBe(true); // not tried yet
  expect(mount({ seed: "t1", canvas: canvas(), framing: "face" })).toBeNull();
  expect(host.creaturesDrawable("face")).toBe(false);
  expect(told).toHaveBeenCalledTimes(1);
  expect(await host.faceImage("t1", "neutral")).toBeNull();
  // WebGL can be had now (a context refused for a moment): not tried again at once...
  webgl();
  expect(host.canDrawCreatures("face")).toBe(false);
  expect(rig.made).toHaveLength(0);
  // ...but by a mount a while later.
  clock += 10_000;
  expect(mount({ seed: "t1", canvas: canvas(), framing: "face" })).not.toBeNull();
  expect(host.creaturesDrawable("face")).toBe(true);
  expect(told).toHaveBeenCalledTimes(2);
});

test("a context refused is not drawn into: the page is told, and both stages are tried again later", () => {
  webgl();
  rig.refuse = true;
  expect(host.canDrawCreatures("scene")).toBe(false);
  expect(host.canDrawCreatures("face")).toBe(false);
  expect(host.creaturesDrawable("scene")).toBe(false);
  expect(host.creaturesDrawable("face")).toBe(false);
  rig.refuse = false;
  clock += 10_000;
  expect(host.canDrawCreatures("scene")).toBe(true);
  expect(host.canDrawCreatures("face")).toBe(true);
  expect(rig.made.map((stage) => stage.kind)).toEqual(["scene", "face"]);
});

test("a sharp live face is drawn on a stage of its own, its canvas and renderer as many device pixels as its box (capped)", () => {
  webgl();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const box = (px: number) => { const element = canvas(); element.getBoundingClientRect = () => new DOMRect(0, 0, px, px); return element; };
  const sizes: Array<[number, number]> = [];
  const small = box(100);
  const live = mount({ seed: "t1", canvas: small, framing: "face", sharp: true })!;
  const card = rig.made.find((stage) => stage.kind === "face")!;
  card.renderer.setSize = (w = 0, h = 0) => { sizes.push([w, h]); };
  expect(rig.made).toHaveLength(1); // the card's stage, not the still faces'
  expect([small.width, small.height]).toEqual([200, 200]);
  expect(live.tick(0)).toBe(true);
  expect(sizes).toEqual([[200, 200]]);
  // A second screen's pixel ratio, and a box beyond the cap.
  dpr.mockReturnValue(3);
  const large = box(400);
  const second = mount({ seed: "t2", canvas: large, framing: "face", sharp: true })!;
  expect([large.width, large.height]).toEqual([512, 512]);
  second.tick(0);
  expect(sizes.at(-1)).toEqual([512, 512]);
  // A still face is drawn on the faces' stage, whatever its box.
  const still = mount({ seed: "t3", canvas: box(40), framing: "face" })!;
  expect(still.drawnBy(card as never)).toBe(false);
  expect(rig.made).toHaveLength(2);
});

test("a lost context draws nothing; when it is back the stage gets a new renderer and the creature is drawn again", () => {
  webgl();
  const told = vi.fn();
  host.onCreaturesChange(told);
  const live = mount({ seed: "t1", canvas: canvas(), framing: "face", moving: false })!;
  const face = stageFor("face");
  expect(live.tick(0)).toBe(true);
  expect(face.draws).toBe(1);
  // Lost: asked back (default prevented), and nothing is drawn meanwhile; the canvas keeps its last frame.
  expect(lose(face).defaultPrevented).toBe(true);
  live.redraw();
  expect(live.wantsFrames()).toBe(false);
  expect(live.tick(1)).toBe(false);
  expect(face.draws).toBe(1);
  // Back: a new renderer (made as the stage made its own) takes the lost one's place, and the creature is drawn again.
  const old = face.renderer;
  giveBack(face);
  expect(rig.made).toHaveLength(2);
  expect(face.renderer).toBe(rig.made[1].renderer);
  expect(old.disposed).toBe(true);
  expect(live.wantsFrames()).toBe(true);
  expect(live.tick(2)).toBe(true);
  expect(face.draws).toBe(2);
  // A brief loss never told the page it could not draw.
  expect(told).not.toHaveBeenCalled();
  expect(host.creaturesDrawable("face")).toBe(true);
  // The new renderer is watched in turn.
  expect(lose(face).defaultPrevented).toBe(true);
});

test("a context not given back in time counts as missing: waiting faces get none, and its return brings creatures back", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  webgl();
  const told = vi.fn();
  host.onCreaturesChange(told);
  expect(host.canDrawCreatures("face")).toBe(true);
  const face = stageFor("face");
  lose(face);
  const still = host.faceImage("t1", "neutral");
  vi.advanceTimersByTime(3000);
  expect(host.creaturesDrawable("face")).toBe(false);
  expect(told).toHaveBeenCalledTimes(1);
  await expect(still).resolves.toBeNull();
  expect(mount({ seed: "t1", canvas: canvas(), framing: "face" })).toBeNull();
  giveBack(face);
  expect(host.creaturesDrawable("face")).toBe(true);
  expect(told).toHaveBeenCalledTimes(2);
  expect(mount({ seed: "t1", canvas: canvas(), framing: "face" })).not.toBeNull();
});

test("a still face is the idle key pose with its state's expression, as the reference draws every still face", async () => {
  webgl();
  for (const expr of ["neutral", "happy", "surprised"]) expect(await host.faceImage("t1", expr)).not.toBeNull();
  expect(rig.drawn).toEqual([
    { state: "idle", expr: "neutral", still: true },
    { state: "idle", expr: "happy", still: true },
    { state: "idle", expr: "surprised", still: true },
  ]);
});

test("each stage answers for itself: the faces' renderer down leaves the stage's creature drawn, and the other way round", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  webgl();
  const told = vi.fn();
  host.onCreaturesChange(told);
  const live = mount({ ...onStage, canvas: canvas() })!;
  expect(host.canDrawCreatures("face")).toBe(true);
  const scene = stageFor("scene"), face = stageFor("face");
  expect(live.tick(0)).toBe(true);
  // The faces' context is lost and not given back.
  lose(face);
  vi.advanceTimersByTime(3000);
  expect(told).toHaveBeenCalledTimes(1);
  expect(host.creaturesDrawable("face")).toBe(false);
  expect(await host.faceImage("t1", "neutral")).toBeNull();
  expect(mount({ seed: "t1", canvas: canvas(), framing: "face" })).toBeNull();
  // The stage's creature is still drawn, and another can be mounted there.
  expect(host.creaturesDrawable("scene")).toBe(true);
  live.redraw();
  expect(live.wantsFrames()).toBe(true);
  expect(live.tick(1)).toBe(true);
  expect(scene.draws).toBe(2);
  expect(mount({ ...onStage, canvas: canvas() })).not.toBeNull();
  // The faces' renderer back, and the stage's lost for good: the faces are drawn, the stage's creature is not.
  giveBack(face);
  lose(scene);
  vi.advanceTimersByTime(3000);
  expect(host.creaturesDrawable("face")).toBe(true);
  expect(host.creaturesDrawable("scene")).toBe(false);
  expect(await host.faceImage("t1", "neutral")).not.toBeNull();
  expect(live.tick(2)).toBe(false);
});

test("a face asked for at once is rendered before drawFace returns, kept, and painted; with its context lost it waits for it instead", () => {
  webgl();
  expect(host.canDrawCreatures("face")).toBe(true);
  const painted = (element: HTMLCanvasElement) => { const calls: string[] = []; element.getContext = (() => ({ clearRect() {}, drawImage() { calls.push("drawn"); } })) as never; return calls; };
  const first = canvas(), firstCalls = painted(first), drawn = vi.fn();
  host.drawFace(first, "t1", "neutral", undefined, { now: true, drawn });
  expect(rig.drawn).toEqual([{ state: "idle", expr: "neutral", still: true }]);
  expect(firstCalls).toEqual(["drawn"]);
  expect(drawn).toHaveBeenCalledTimes(1);
  // Kept: the next one is put from what was rendered, not rendered again.
  const second = canvas(); painted(second);
  host.drawFace(second, "t1", "neutral", undefined, { now: true, drawn });
  expect(rig.drawn).toHaveLength(1);
  expect(drawn).toHaveBeenCalledTimes(2);
  // A lost context renders blank: the face is queued, not painted, until the context is back.
  lose(stageFor("face"));
  const third = canvas(), thirdCalls = painted(third), later = vi.fn();
  host.drawFace(third, "t1", "happy", undefined, { now: true, drawn: later });
  expect(rig.drawn).toHaveLength(1);
  expect(thirdCalls).toEqual([]);
  expect(later).not.toHaveBeenCalled();
});

/** `element`'s 2D context, recording each time a face is painted into it. */
const paintedInto = (element: HTMLCanvasElement) => { const calls: string[] = []; element.getContext = (() => ({ clearRect() {}, drawImage() { calls.push("drawn"); } })) as never; return calls; };
/** The next frame, after the ones already asked for. */
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

test("a still face painted before its stage's context is lost is rendered and painted again when it is back, not put from the render kept", async () => {
  webgl();
  expect(host.canDrawCreatures("face")).toBe(true);
  const element = canvas(), calls = paintedInto(element), drawn = vi.fn();
  host.drawFace(element, "t1", "neutral", undefined, { now: true, drawn });
  expect(calls).toEqual(["drawn"]);
  // A GPU restart (WebKit) takes the context, and can take the 2D canvases' pixels with it: every face shown is drawn again.
  const face = stageFor("face");
  lose(face);
  giveBack(face);
  await nextFrame();
  expect(rig.drawn).toHaveLength(2);
  expect(calls).toEqual(["drawn", "drawn"]);
  expect(drawn).toHaveBeenCalledTimes(2);
  expect(drawn.mock.calls[1][0]).not.toBe(drawn.mock.calls[0][0]);
  // and the next face of it is put from the new render
  const other = canvas(); paintedInto(other);
  host.drawFace(other, "t1", "neutral", undefined, { drawn });
  expect(drawn.mock.calls[2][0]).toBe(drawn.mock.calls[1][0]);
});

test("a face rendered on a context lost before the page is told is neither kept nor painted, and is drawn when the context is back", async () => {
  webgl();
  expect(host.canDrawCreatures("face")).toBe(true);
  const face = stageFor("face");
  face.renderer.getContext = () => ({ isContextLost: () => true }); // (gone; the event not dispatched yet)
  const element = canvas(), calls = paintedInto(element), drawn = vi.fn();
  host.drawFace(element, "t1", "neutral", undefined, { now: true, drawn });
  const queued = canvas(), queuedCalls = paintedInto(queued);
  host.drawFace(queued, "t2", "neutral", undefined, { drawn });
  await nextFrame();
  expect(calls).toEqual([]);
  expect(queuedCalls).toEqual([]);
  expect(drawn).not.toHaveBeenCalled();
  lose(face);
  giveBack(face); // (a new renderer, its context whole)
  await nextFrame();
  expect(calls).toEqual(["drawn"]);
  expect(queuedCalls).toEqual(["drawn"]);
  expect(drawn).toHaveBeenCalledTimes(2);
});

/** The page's box observers, told by hand; `exact`: a browser that says a box's device pixels. */
function boxObservers(exact: boolean) {
  const made: Array<{ cb: ResizeObserverCallback; on: Element | null; also?: Element }> = [];
  vi.stubGlobal("ResizeObserver", class {
    private seat: (typeof made)[number];
    constructor(cb: ResizeObserverCallback) { made.push((this.seat = { cb, on: null })); }
    observe(element: Element, options?: ResizeObserverOptions) {
      if (options?.box === "device-pixel-content-box" && !exact) throw new TypeError("not a box");
      if (this.seat.on) this.seat.also = element; else this.seat.on = element;
    }
    unobserve() {}
    disconnect() { this.seat.on = null; }
  });
  /** `element`'s box is now `css` px wide and tall, `px` device pixels where the browser says it. */
  const tell = (element: Element, css: number, px: number) => {
    const entry = { contentRect: new DOMRect(0, 0, css, css), ...(exact && { devicePixelContentBoxSize: [{ inlineSize: px, blockSize: px }] }) };
    for (const seat of made) if (seat.on === element || seat.also === element) seat.cb([entry as never], null as never);
  };
  return { made, tell };
}

test("a still face is brought down to its own box's pixels by exact halvings, again when they change, and no more once it is stopped", () => {
  webgl();
  const { made, tell } = boxObservers(true);
  const steps: Array<[number, number]> = [], element = canvas();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return { clearRect() {}, drawImage: (from: HTMLCanvasElement) => { steps.push([from.width, this.width]); } } as never;
  } as never);
  const stop = host.drawFace(element, "t1", "neutral", undefined, { now: true });
  const whole = element.width; // (its render, until the page lays it out)
  expect(whole).toBeGreaterThan(3 * 41);
  // Under an emulated screen Chromium says css pixels where it should say the screen's: the pixel ratio is believed.
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  tell(element, 41, 41);
  expect(element.width).toBe(82);
  dpr.mockReturnValue(1);
  // A list's 41 css px on a plain screen: to eight times that at most, then each pixel the mean of four, down to its own.
  steps.length = 0;
  tell(element, 41, 41);
  expect([element.width, element.height]).toEqual([41, 41]);
  expect(steps[0][1]).toBeGreaterThanOrEqual(whole);
  expect(steps.slice(1).every(([from, to]) => from === 2 * to)).toBe(true);
  expect(steps.at(-1)![1]).toBe(41);
  // Nothing is drawn again for the same pixels; a sharper screen takes more of them, never more than were rendered.
  steps.length = 0;
  tell(element, 41, 41);
  expect(steps).toEqual([]);
  dpr.mockReturnValue(2);
  tell(element, 40.75, 82);
  expect([element.width, element.height]).toEqual([82, 82]);
  dpr.mockReturnValue(3);
  tell(element, 400, 1200);
  expect([element.width, element.height]).toEqual([whole, whole]);
  // Out of the page's layout it keeps what it has.
  tell(element, 0, 0);
  expect(element.width).toBe(whole);
  stop();
  expect(made.every((seat) => seat.on === null)).toBe(true);
});

test("where a browser does not say a box's device pixels, a still face takes them from its css box and the page's pixel ratio, and follows both", () => {
  webgl();
  const { tell } = boxObservers(false), screens = mediaQueries();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const element = tile(34, 34);
  const stop = host.drawFace(element, "t1", "neutral", undefined, { now: true });
  tell(element, 34, 0);
  expect(element.width).toBe(34);
  dpr.mockReturnValue(3);
  screens.change();
  expect(element.width).toBe(102);
  stop();
  expect(screens.made.at(-1)!.listeners).toHaveLength(0);
});

test("a stage's line is never thinner than a css pixel, on any screen and at any of the governor's sizes; the card's small face, three quarters of one", () => {
  webgl();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  mount({ ...onStage, canvas: tile(300, 300) })!.tick(0);
  const scene = stageFor("scene");
  expect(scene.leastLine).toBe(1);
  dpr.mockReturnValue(2);
  mount({ ...onStage, canvas: tile(300, 300) })!.tick(0);
  expect(scene.leastLine).toBe(2);
  // (a tile past the phone's 900 k holds fewer: the line is as wide on the screen)
  mount({ ...onStage, canvas: tile(364, 655) })!.tick(0);
  expect(scene.leastLine).toBeCloseTo(1272 / 655);
  mount({ seed: "t2", canvas: tile(100, 100), framing: "face", sharp: true })!.tick(0);
  expect(stageFor("face").leastLine).toBe(1.5);
});

/** A stage canvas in the page whose box is `w` × `h` css px. */
function tile(w: number, h: number) {
  const element = canvas();
  element.getBoundingClientRect = () => new DOMRect(0, 0, w, h);
  element.getContext = (() => null) as never; // (a dispose clears it)
  return element;
}

test("the stage's canvas holds the pixels its tile shows (a phone's pixel ratio to 3, within its 900 k), and its renderer is sized to it", () => {
  webgl();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  const phone = tile(364, 655);
  const live = mount({ ...onStage, canvas: phone })!;
  expect([phone.width, phone.height]).toEqual([707, 1272]);
  expect(live.tick(0)).toBe(true);
  const scene = stageFor("scene");
  expect([scene.w, scene.h]).toEqual([707, 1272]);
  // A desktop at pixel ratio 1 draws what it shows, not 960 px.
  dpr.mockReturnValue(1);
  const desk = tile(1118, 628);
  const second = mount({ ...onStage, canvas: desk })!;
  expect([desk.width, desk.height]).toEqual([1118, 628]);
  expect(second.tick(0)).toBe(true);
  expect([scene.w, scene.h]).toEqual([1118, 628]);
});

/** A framing that has been asked, as the stage asks it. */
const asked = (ask: Partial<{ desktop: boolean }>) => { const frame = new StageFrame(); frame.ask({ w: 1598, h: 876, dx: 0, dy: 0, desktop: false, rest: true, cards: null, opener: null, ...ask }); return frame; };

test("a moving stage whose framing says it is a desktop's is drawn at the screen's pixels past the phone's 900 k; a phone's, or none, keeps it", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const desk = tile(1598, 876);
  mount({ ...onStage, moving: true, canvas: desk, frame: asked({ desktop: true }) });
  expect([desk.width, desk.height]).toEqual([2765, 1516]); // 2 device px to a css px
  const phone = tile(1598, 876);
  mount({ ...onStage, moving: true, canvas: phone, frame: asked({}) });
  expect([phone.width, phone.height]).toEqual([1281, 702]);
  const none = tile(1598, 876);
  mount({ ...onStage, moving: true, canvas: none });
  expect([none.width, none.height]).toEqual([1281, 702]);
});

test("a phone on its side (the device is no desktop) keeps the phone's 900 k at any pixel ratio", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const side = tile(844, 390);
  mount({ ...onStage, moving: true, canvas: side, frame: asked({}) });
  expect(side.width * side.height).toBeLessThanOrEqual(900_000);
  expect([side.width, side.height]).toEqual([1394, 644]); // (not the 1688 x 780 the desktop's ceilings would give)
});

test("a desktop's stage held still (reduced motion, no GPU) is drawn for the screen's own pixels: as sharp as one that moves on a sharp screen, and no dearer on a plain one", () => {
  webgl();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const element = tile(1598, 876);
  const live = mount({ ...onStage, moving: false, canvas: element, frame: asked({ desktop: true }) })!;
  expect([element.width, element.height]).toEqual([2765, 1516]);
  live.setMoving(true);
  expect([element.width, element.height]).toEqual([2765, 1516]);
  dpr.mockReturnValue(1);
  const plain = tile(1118, 628);
  const held = mount({ ...onStage, moving: false, canvas: plain, frame: asked({ desktop: true }) })!;
  expect([plain.width, plain.height]).toEqual([1118, 628]);
  held.setMoving(true);
  expect([plain.width, plain.height]).toEqual([2236, 1256]);
  held.setMoving(false);
  expect([plain.width, plain.height]).toEqual([1118, 628]);
});

test("on a desktop's plain screen a creature is drawn at twice its pixels, and the stage's are the governor's to take back", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const desk = tile(1118, 628);
  const live = mount({ ...onStage, moving: true, canvas: desk, frame: asked({ desktop: true }) })!;
  expect([desk.width, desk.height]).toEqual([2236, 1256]);
  host.creatureQuality.pin(TIERS.length - 1);
  live.tick(0);
  expect([desk.width, desk.height]).toEqual([634, 356]); // (a sharp screen's floor, and a phone's)
  host.creatureQuality.pin(0);
  const card = tile(100, 100);
  mount({ seed: "t2", canvas: card, framing: "face", sharp: true });
  expect([card.width, card.height]).toEqual([200, 200]);
});

test("the scene's ceilings follow what the stage asks, as it asks", () => {
  webgl();
  {
    vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
    const element = tile(1598, 876);
    const frame = new StageFrame();
    const live = mount({ ...onStage, moving: true, canvas: element, frame })!;
    const scene = stageFor("scene"), seen: Array<[number, number]> = [], draw = scene.draw.bind(scene);
    scene.draw = (...args: Parameters<typeof draw>) => { seen.push([element.width, element.height]); draw(...args); };
    expect([element.width, element.height]).toEqual([1281, 702]); // not asked yet: the phone's ceilings
    // each ask taken by the frame that draws it (never a canvas resized, so cleared, before that frame)
    frame.ask({ w: 1598, h: 876, dx: 0, dy: 0, desktop: true, rest: true, cards: null, opener: null });
    expect([element.width, element.height]).toEqual([1281, 702]);
    expect(live.tick(0)).toBe(true);
    expect(seen.at(-1)).toEqual([2765, 1516]);
    frame.ask({ w: 1598, h: 876, dx: 0, dy: 0, desktop: false, rest: true, cards: null, opener: null }); // turned on its side
    live.tick(1);
    expect(seen.at(-1)).toEqual([1281, 702]);
    frame.ask({ w: 1598, h: 876, dx: 0, dy: 0, desktop: true, rest: true, cards: null, opener: null });
    live.tick(2);
    expect(seen.at(-1)).toEqual([2765, 1516]);
  }
});

test("when the governor steps down, the canvas takes fewer pixels in the very task that draws it, so it is never shown cleared", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  const element = tile(364, 655);
  const live = mount({ ...onStage, canvas: element, moving: true })!; // (the governor steps on frames of motion)
  const scene = stageFor("scene"), seen: Array<[number, number]> = [], draw = scene.draw.bind(scene);
  scene.draw = (...args: Parameters<typeof draw>) => { seen.push([element.width, element.height]); draw(...args); };
  expect(live.tick(0)).toBe(true);
  host.creatureQuality.pin(3); // 0.6 of the full size
  expect(live.wantsFrames()).toBe(true); // asked for a frame, to size the canvas in the task that draws it
  expect([element.width, element.height]).toEqual([707, 1272]); // not yet: nothing is shown cleared in between
  expect(live.tick(1)).toBe(true);
  expect(seen).toEqual([[707, 1272], [336, 605]]); // what the frame drew into
  expect([scene.w, scene.h]).toEqual([336, 605]);
  host.creatureQuality.pin(null);
  expect(live.tick(2)).toBe(true);
  expect(seen.at(-1)).toEqual([707, 1272]);
});

test("a retier resizes and redraws only the creatures in motion: one held still is left as it was until something draws it", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  const heldCanvas = tile(364, 655), movingCanvas = tile(364, 655);
  const held = mount({ ...onStage, canvas: heldCanvas, moving: false })!;
  const moving = mount({ ...onStage, canvas: movingCanvas, moving: true })!;
  const scene = stageFor("scene"), drawnInto: HTMLCanvasElement[] = [], draw = scene.draw.bind(scene);
  scene.draw = (...args: Parameters<typeof draw>) => { drawnInto.push((args[0] as unknown as { canvas: HTMLCanvasElement }).canvas); draw(...args); };
  expect(held.tick(0)).toBe(true);
  expect(moving.tick(0)).toBe(true);
  drawnInto.length = 0;
  // Another creature's frames stepped the governor down (a pin is the same retier).
  host.creatureQuality.pin(3); // 0.6 of the full size
  expect(moving.wantsFrames()).toBe(true);
  expect(held.wantsFrames()).toBe(false); // not woken: nothing of it changed
  expect(held.tick(1)).toBe(false);
  expect([heldCanvas.width, heldCanvas.height]).toEqual([707, 1272]); // not resized, so not cleared either
  expect(moving.tick(1)).toBe(true);
  expect([movingCanvas.width, movingCanvas.height]).toEqual([336, 605]);
  expect(drawnInto).toEqual([movingCanvas]); // the one drawing, and only it
  // Letting go of the pin is a retier too: still not woken.
  host.creatureQuality.pin(null);
  expect(held.wantsFrames()).toBe(false);
  expect([heldCanvas.width, heldCanvas.height]).toEqual([707, 1272]);
  // Drawn for another reason (a change, the pointer), it takes the rung the governor is on then.
  host.creatureQuality.pin(3);
  held.redraw();
  expect(held.tick(2)).toBe(true);
  expect([heldCanvas.width, heldCanvas.height]).toEqual([336, 605]);
  expect(drawnInto).toEqual([movingCanvas, heldCanvas]);
});

test("the governor's step estimate sums the scenes drawn in a frame, and counts none that is held still", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const stage = mount({ ...onStage, canvas: tile(600, 400), moving: true })!;
  const alone = host.drawnFill(1);
  expect(alone).toBe(stage.areaAt(1));
  expect(alone).toBeGreaterThan(0);
  // A second scene drawn in the same frame (a picture-in-picture): the frame fills both, at both rungs.
  const pip = mount({ ...onStage, canvas: tile(300, 200), moving: true })!;
  expect(host.drawnFill(1)).toBe(stage.areaAt(1) + pip.areaAt(1));
  expect(host.drawnFill(0.6)).toBe(stage.areaAt(0.6) + pip.areaAt(0.6));
  expect(host.drawnFill(0.6)).toBeGreaterThan(Math.max(stage.areaAt(0.6), pip.areaAt(0.6)));
  // A large scene held still is not drawn: it adds nothing (the largest alone skewed the estimate).
  const held = mount({ ...onStage, canvas: tile(1600, 900), moving: false })!;
  expect(held.areaAt(1)).toBeGreaterThan(stage.areaAt(1));
  expect(host.drawnFill(1)).toBe(stage.areaAt(1) + pip.areaAt(1));
  held.setMoving(true);
  expect(host.drawnFill(1)).toBe(stage.areaAt(1) + pip.areaAt(1) + held.areaAt(1));
  held.setMoving(false);
  pip.dispose();
  expect(host.drawnFill(1)).toBe(stage.areaAt(1));
  // The floating card's creature (a sharp live face, the "card" stage) is drawn in the frame too, at its canvas's pixels at every rung.
  const cardCanvas = tile(200, 200);
  const card = mount({ seed: "t3", canvas: cardCanvas, framing: "face", sharp: true, moving: true })!;
  const cardArea = cardCanvas.width * cardCanvas.height;
  expect(cardArea).toBeGreaterThan(0);
  expect(card.areaAt(0.6)).toBe(cardArea);
  expect(host.drawnFill(1)).toBe(stage.areaAt(1) + cardArea);
  expect(host.drawnFill(0.6)).toBe(stage.areaAt(0.6) + cardArea);
  // Held still, or offline (the poster), it is not drawn in motion: it adds none.
  card.setMoving(false);
  expect(host.drawnFill(1)).toBe(stage.areaAt(1));
  card.setMoving(true);
  card.setMood("offline");
  expect(host.drawnFill(1)).toBe(stage.areaAt(1));
  const still = mount({ seed: "t4", canvas: tile(200, 200), framing: "face", sharp: true, moving: false })!;
  expect(still.areaAt(1) > 0 && host.drawnFill(1) === stage.areaAt(1)).toBe(true);
});

test("only a creature that moves is judged by the governor: held still, or the poster, its frames are not motion", () => {
  webgl();
  expect(mount({ ...onStage, canvas: tile(364, 655), moving: false })!.animates()).toBe(false);
  const live = mount({ ...onStage, canvas: tile(364, 655), moving: true })!;
  expect(live.animates()).toBe(true);
  live.setMoving(false);
  expect(live.animates()).toBe(false);
  live.setMood("offline");
  live.setMoving(true);
  expect(live.animates()).toBe(false); // the poster stands in for it
});

/** A `matchMedia` whose queries can be told to change, as the page's do when a window is moved to another screen: the queries
 *  made, and the listeners on each (a `once` one hears a change only the first time). `change()` is the latest query changing. */
function mediaQueries() {
  interface Listener { fn: () => void; once: boolean }
  const made: Array<{ media: string; listeners: Listener[] }> = [];
  vi.stubGlobal("matchMedia", (media: string) => {
    const query = { media, listeners: [] as Listener[] };
    made.push(query);
    return {
      media,
      matches: true,
      addEventListener: (_type: string, fn: () => void, options?: { once?: boolean }) => { query.listeners.push({ fn, once: !!options?.once }); },
      removeEventListener: (_type: string, fn: () => void) => { query.listeners = query.listeners.filter((l) => l.fn !== fn); },
    };
  });
  const change = () => {
    const query = made.at(-1)!;
    for (const l of [...query.listeners]) { if (l.once) query.listeners = query.listeners.filter((x) => x !== l); l.fn(); }
  };
  return { made, change };
}

test("the stage's canvas follows the page's pixel ratio when its css box stays the same, as a window moved to another screen", () => {
  webgl();
  const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const screens = mediaQueries();
  const element = tile(364, 655);
  const live = host.mountCreature({ ...onStage, canvas: element })!;
  expect([element.width, element.height]).toEqual([364, 655]);
  expect(live.tick(0)).toBe(true);
  expect(live.wantsFrames()).toBe(false); // held still: nothing asks for a frame
  expect(screens.made.map((query) => query.media)).toEqual(["(resolution: 1dppx)"]);
  // To a 2x screen: the same css box, so the box observer says nothing; the canvas is refit and drawn again.
  dpr.mockReturnValue(2);
  const before = stageFor("scene").draws;
  screens.change();
  expect([element.width, element.height]).toEqual([707, 1272]);
  expect(stageFor("scene").draws).toBe(before + 1); // in the same task: never shown cleared
  expect(live.wantsFrames()).toBe(false);
  expect([stageFor("scene").w, stageFor("scene").h]).toEqual([707, 1272]);
  // Armed again for the new ratio, so the next move is heard too: back to 1x.
  expect(screens.made.map((query) => query.media)).toEqual(["(resolution: 1dppx)", "(resolution: 2dppx)"]);
  dpr.mockReturnValue(1);
  screens.change();
  expect([element.width, element.height]).toEqual([364, 655]);
  // A ratio past 2 changes nothing of what this tile holds (its 900 k already bind at 2): nothing is redrawn.
  dpr.mockReturnValue(2);
  screens.change();
  dpr.mockReturnValue(3);
  screens.change();
  expect([element.width, element.height]).toEqual([707, 1272]);
  expect(live.wantsFrames()).toBe(false);
  expect(screens.made).toHaveLength(5);
  // Let go of with the creature: the query that is armed is not listened to any more.
  live.dispose();
  expect(screens.made.at(-1)!.listeners).toHaveLength(0);
});

test("a canvas resized is drawn in the task that resized it, moving or held still, so it is never shown cleared; one not drawn yet waits for its frame", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const { tell } = boxObservers(true);
  for (const moving of [true, false]) for (const face of [true, false]) {
    let side = face ? 120 : 320; // (between each one's least canvas and its most)
    const element = tile(side, side);
    element.getBoundingClientRect = () => new DOMRect(0, 0, side, side);
    const live = mount({ ...(face ? { seed: "t1", framing: "face" as const, sharp: true } : onStage), moving, canvas: element })!;
    const drawn = () => rig.made.reduce((sum, stage) => sum + stage.draws, 0), none = drawn();
    side += 20; tell(element, side, side);
    expect(drawn()).toBe(none); // nothing on it to lose
    live.tick(0);
    const one = drawn();
    side += 20; tell(element, side, side);
    expect(drawn()).toBe(one + 1);
    tell(element, side, side); // the same pixels: not cleared, left to the loop
    expect(drawn()).toBe(one + 1);
    live.dispose();
  }
});

test("a stage follows its tile's box too: the scene is scaled to it, so the canvas's own laid-out box can stay as it was", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const { tell } = boxObservers(true), room = document.createElement("div");
  let h = 300;
  const element = tile(400, h);
  element.getBoundingClientRect = () => new DOMRect(0, 0, h * 4 / 3, h);
  mount({ ...onStage, canvas: element, gazeFrom: room });
  h = 600; tell(room, 0, 0);
  expect([element.width, element.height]).toEqual([800, 600]);
});

test("a small desktop stage held still (the floating card's) is drawn at twice a plain screen's pixels, as the one that moves; the room's is not", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
  const card = tile(400, 225), room = tile(1118, 628), phone = tile(400, 225);
  mount({ ...onStage, canvas: card, frame: asked({ desktop: true }) });
  mount({ ...onStage, canvas: room, frame: asked({ desktop: true }) });
  mount({ ...onStage, canvas: phone, frame: asked({}) });
  expect([card.width, card.height]).toEqual([800, 450]);
  expect([room.width, room.height]).toEqual([1118, 628]);
  expect(phone.height).toBe(288);
});

test("a face rendered for a larger picture is that many pixels with its own line, and the stage is the list faces' again after it", async () => {
  webgl();
  const face = (await host.faceImageAt("t1", "neutral", 240, 3))!, stage = stageFor("face");
  expect([face.width, face.height]).toEqual([240, 240]);
  expect([stage.w, stage.leastLine]).toEqual([288, 5.5]);
});

test("a still face, whose pixels do not depend on the pixel ratio, does not watch it; a sharp one does", () => {
  webgl();
  const screens = mediaQueries();
  mount({ seed: "t1", canvas: tile(100, 100), framing: "face", moving: false });
  expect(screens.made).toHaveLength(0);
  mount({ seed: "t2", canvas: tile(100, 100), framing: "face", sharp: true, moving: false });
  expect(screens.made).toHaveLength(1);
});

/** A stage canvas laid out as styles/call.css does: `--crop` of the tile's `w` width, centred, `h` tall; the allocations counted. */
function cropped(w: number, h: number) {
  const element = canvas(), set = { width: 0, height: 0 };
  element.getBoundingClientRect = () => new DOMRect(0, 0, w * (Number(element.style.getPropertyValue("--crop")) || 1), h * (Number(element.style.getPropertyValue("--crop-y")) || 1));
  element.getContext = (() => null) as never;
  for (const side of ["width", "height"] as const) {
    const own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, side)!;
    Object.defineProperty(element, side, { get: () => own.get!.call(element), set: (v: number) => { set[side]++; own.set!.call(element, v); }, configurable: true });
  }
  return { element, set };
}

test("a desktop's scene canvas is only as wide as the creature reaches, at the screen's pixels, and is drawn through a window of the tile's camera", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  rig.reach = 200; // css px from the middle
  const { element } = cropped(1598, 876);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({ desktop: true }) })!;
  const share = Number(element.style.getPropertyValue("--crop"));
  expect(share).toBeCloseTo((2 * (200 * 1.1 + 14)) / 1598, 1);
  expect(share).toBeLessThan(0.5);
  expect(share * 64).toBeCloseTo(Math.round(share * 64), 6); // whole steps
  expect([element.width, element.height]).toEqual([Math.round(1598 * share * 2), 1752]); // 2 device px to a css px, the tile's whole height
  live.tick(0);
  const fullW = element.width / share;
  expect(rig.views).toEqual([[fullW, 1752, (fullW - element.width) / 2, 0, element.width, 1752].join(","), "clear"]); // windowed for the draw only
  expect(live.fullAspect()).toBeCloseTo(1598 / 876, 2);
  expect((stageFor("scene") as unknown as { camera: { aspect: number } }).camera.aspect).toBeCloseTo(1598 / 876, 2); // the tile's camera
});

test("the scene canvas is the whole tile where the creature is not measured, reaches most of it, or holds still", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const unmeasured = cropped(1598, 876).element;
  mount({ ...onStage, moving: true, canvas: unmeasured, frame: asked({ desktop: true }) });
  expect(unmeasured.style.getPropertyValue("--crop")).toBe("");
  rig.reach = 700;
  const wide = cropped(1598, 876).element;
  mount({ ...onStage, moving: true, canvas: wide, frame: asked({ desktop: true }) });
  expect(wide.style.getPropertyValue("--crop")).toBe("");
  rig.reach = 200;
  const held = cropped(1598, 876).element;
  mount({ ...onStage, moving: false, canvas: held, frame: asked({ desktop: true }) });
  expect(held.style.getPropertyValue("--crop")).toBe("");
  expect(rig.views).not.toContain("clear");
});

test("a phone's scene canvas is only as wide as the creature reaches too, at the screen's pixels within its 900 k (web#683)", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 110; rig.rows = { top: 10, bottom: 675 }; // css px from the middle: an iPhone's tile is 376 wide; most of its height
  const { element } = cropped(376, 683);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  const share = Number(element.style.getPropertyValue("--crop"));
  expect(share).toBeCloseTo((2 * (110 * 1.1 + 14)) / 376, 1);
  expect(share).toBeLessThan(0.8);
  // 3 device px to a css px where the area allows it, never more than the 900 k a phone was always allowed: more of them on the
  // creature than the whole tile's 2x at 960 px tall gave it (528 x 960)
  expect(element.width * element.height).toBeLessThanOrEqual(900_000);
  expect(element.height).toBeGreaterThan(1400);
  expect(element.width / (376 * share)).toBeGreaterThan(2.1);
  live.tick(0);
  const fullW = element.width / share;
  expect(rig.views[0]).toBe([fullW, element.height, (fullW - element.width) / 2, 0, element.width, element.height].join(",")); // windowed
  expect(live.fullAspect()).toBeCloseTo(376 / 683, 2); // the tile's camera
  // held still (reduced motion, no GPU): drawn once over the whole tile, as before
  live.setMoving(false);
  expect(element.style.getPropertyValue("--crop")).toBe("");
});

test("a phone's scene canvas holds only the rows the creature reaches: 1:1 with the screen within its 900 k, windowed at its rows (web#683)", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 125; rig.rows = { top: 230, bottom: 460 }; // an iPhone's tile, 376 x 683: the creature's rows a third of it
  const { element } = cropped(376, 683);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  const x = Number(element.style.getPropertyValue("--crop")), y = Number(element.style.getPropertyValue("--crop-y")), top = Number(element.style.getPropertyValue("--crop-top"));
  expect(host.cropRows(230, 460, 683)).toEqual({ y, top });
  expect(top * 683).toBeLessThan(230 - 14);
  expect((top + y) * 683).toBeGreaterThan(460 + 14);
  // every device pixel of what it shows, within the area a phone was always allowed
  expect(element.width * element.height).toBeLessThanOrEqual(900_000);
  expect(element.height).toBe(Math.round(683 * y * 3));
  expect(element.width / (376 * x)).toBeCloseTo(3, 1);
  expect(rig.framer!.rows()).toEqual({ share: y, top });
  expect(live.fullAspect()).toBeCloseTo(376 / 683, 2); // the tile's camera
  // a frame is the canvas's window of the scene; a trial framing, the scene's whole height (the framer reads its rows anywhere)
  live.tick(0);
  const fullW = element.width / x, fullH = element.height / y;
  expect(rig.views.slice(0, 2)).toEqual([[fullW, fullH, (fullW - element.width) / 2, top * fullH, element.width, element.height].join(","), "clear"]);
  rig.views.length = 0;
  const trial = canvas(); trial.width = 100; trial.height = 200;
  rig.framer!.render(1, undefined, "idle", trial);
  expect(rig.views[0]).toBe([fullW, fullH, (fullW - element.width) / 2, 0, element.width, fullH].join(","));
  // the framing moves: the canvas takes the new rows by its next frame, not at once (a canvas resized now would show cleared)
  const was = element.height;
  rig.rows = { top: 120, bottom: 460 };
  rig.framer!.reframed();
  expect(element.height).toBe(was);
  live.tick(1);
  expect(element.height).toBeGreaterThan(was);
  expect(Number(element.style.getPropertyValue("--crop-top")) * 683).toBeLessThan(120 - 14);
  // held still: the whole tile, drawn once
  live.setMoving(false);
  for (const name of ["--crop", "--crop-y", "--crop-top"]) expect(element.style.getPropertyValue(name)).toBe("");
});

test("a phone's scene canvas is whole until the creature stands at its framing, then cropped once, both ways", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 125; // measured, its framing not solved yet
  const { element } = cropped(376, 683);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  for (const name of ["--crop", "--crop-y", "--crop-top"]) expect(element.style.getPropertyValue(name)).toBe("");
  rig.rows = { top: 230, bottom: 460 };
  rig.framer!.reframed();
  live.tick(0);
  for (const name of ["--crop", "--crop-y", "--crop-top"]) expect(element.style.getPropertyValue(name)).not.toBe("");
});

test("a crop, and a step of the governor, are not a new tile: the framing solved is kept, and the camera's shape is the tile's own", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 125; rig.rows = { top: 230, bottom: 460 };
  const element = canvas(), px = (v: number) => Math.round(v * 64) / 64; // laid out to a layout unit, as a browser does
  let tile = { w: 364, h: 655 };
  element.getBoundingClientRect = () => new DOMRect(0, 0, px(tile.w * (Number(element.style.getPropertyValue("--crop")) || 1)), px(tile.h * (Number(element.style.getPropertyValue("--crop-y")) || 1)));
  element.getContext = (() => null) as never;
  let resized: null | (() => void) = null;
  vi.stubGlobal("ResizeObserver", class { constructor(told: () => void) { resized = told; } observe() {} disconnect() {} });
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  vi.unstubAllGlobals();
  live.tick(0); rig.framer!.reframed(); live.tick(0);
  const solved = rig.invalidated, rows = [{ top: 200, bottom: 460 }, { top: 170, bottom: 470 }, { top: 131, bottom: 502 }];
  expect(live.fullAspect()).toBe(364 / 655);
  for (const [n, r] of rows.entries()) {
    rig.rows = r; host.creatureQuality.pin(n + 1);
    const was = element.height;
    rig.framer!.reframed(); live.tick(n + 1);
    expect(element.height).not.toBe(was);
    expect(live.fullAspect()).toBe(364 / 655);
  }
  host.creatureQuality.pin(null);
  expect(rig.invalidated).toBe(solved);
  tile = { w: 402, h: 700 }; // the phone's window changes: that is one
  resized!();
  expect(rig.invalidated).toBe(solved + 1);
  expect(live.fullAspect()).toBeCloseTo(402 / 700, 2);
});

test("a framing moved in the very step of a frame (a pose solved there) is drawn in the crop it needs, that same frame", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 125; rig.rows = { top: 230, bottom: 460 };
  const { element } = cropped(376, 683);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  const scene = stageFor("scene"), seen: Array<{ h: number; top: string; view: string }> = [], draw = scene.draw.bind(scene);
  scene.draw = (...args: Parameters<typeof draw>) => { seen.push({ h: element.height, top: element.style.getPropertyValue("--crop-top"), view: rig.views.at(-1)! }); draw(...args); };
  live.tick(0);
  const before = seen.at(-1)!;
  // the framer's step solves a new pose (the creature stands higher, a prop over its head): it says so, and the frame it is drawn in
  // already holds those rows, both the canvas's pixels and the window of the scene it is drawn through
  rig.step = () => { rig.step = null; rig.rows = { top: 90, bottom: 460 }; rig.framer!.reframed(); return { zoom: 1, lookY: 0.3, moving: true }; };
  live.tick(1);
  const now = seen.at(-1)!;
  expect(now.h).toBeGreaterThan(before.h);
  expect(Number(now.top) * 683).toBeLessThan(90 - 14);
  const y = Number(element.style.getPropertyValue("--crop-y")), fullH = element.height / y;
  expect(now.view.split(",").map(Number)[3]).toBeCloseTo(Number(now.top) * fullH, 6);
});

test("a stage's new ask that changes a phone's rows is taken by the frame that draws it: the canvas is not resized, nor its rows moved, before", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(3);
  rig.reach = 125; rig.rows = { top: 230, bottom: 460 };
  const { element } = cropped(376, 683), frame = asked({});
  const live = mount({ ...onStage, moving: true, canvas: element, frame })!;
  live.tick(0);
  const was = { h: element.height, top: element.style.getPropertyValue("--crop-top") };
  const scene = stageFor("scene"), seen: Array<{ h: number; top: string }> = [], draw = scene.draw.bind(scene);
  scene.draw = (...args: Parameters<typeof draw>) => { seen.push({ h: element.height, top: element.style.getPropertyValue("--crop-top") }); draw(...args); };
  // the same size of rows, lower down the scene (its top moves, its pixels do not): nothing changes until the frame that draws it
  rig.rows = { top: 330, bottom: 560 };
  frame.ask({ w: 376, h: 683, dx: 0, dy: 0, desktop: false, rest: false, cards: { below: 0, above: 0, xa: 0, xb: 376 }, opener: null });
  expect({ h: element.height, top: element.style.getPropertyValue("--crop-top") }).toEqual(was);
  live.tick(1);
  expect(seen.at(-1)!.top).not.toBe(was.top);
  expect(seen.at(-1)!.h).toBe(was.h);
});

test("a phone on its side is cropped both ways too: framed as every stage is, its rows are where its pixels go", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  rig.reach = 160; rig.rows = { top: 60, bottom: 240 };
  const { element } = cropped(818, 330);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({}) })!;
  live.tick(0);
  const x = Number(element.style.getPropertyValue("--crop")), y = Number(element.style.getPropertyValue("--crop-y"));
  expect(x).toBeLessThan(0.6);
  expect(host.cropRows(60, 240, 330)).toEqual({ y, top: Number(element.style.getPropertyValue("--crop-top")) });
  expect(y).toBeLessThan(0.8);
  expect(element.height).toBe(Math.round(330 * y * 2)); // every device pixel of what it shows
});

test("a refit that gives the canvas a new tile draws its frame with the framing solved for that tile, not the one stepped before it", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  rig.reach = 200;
  const element = canvas();
  let w = 1598;
  element.getBoundingClientRect = () => new DOMRect(0, 0, w * (Number(element.style.getPropertyValue("--crop")) || 1), 876);
  element.getContext = (() => null) as never;
  const frame = asked({ desktop: true });
  // the framing the framer gives is the one solved for the tile it last forgot it for
  rig.step = () => ({ zoom: 1 + rig.invalidated, lookY: 0.3, moving: false });
  const live = mount({ ...onStage, moving: true, canvas: element, frame })!;
  live.tick(0);
  const solved = rig.invalidated;
  // the window narrows and the stage asks again: the frame that takes it is drawn with the framing of the narrower tile
  w = 900;
  frame.ask({ w: 900, h: 876, dx: 0, dy: 0, desktop: true, rest: true, cards: null, opener: null });
  live.tick(1);
  expect(rig.invalidated).toBe(solved + 1);
  expect(rig.zooms.at(-1)).toBe(1 + rig.invalidated);
});

test("a phone's rows: a margin and a pad round them, in whole steps, the whole scene where they reach most of it or are not a number", () => {
  const r = host.cropRows(230, 460, 683);
  expect(r.top * 64).toBeCloseTo(Math.round(r.top * 64), 9);
  expect(r.y * 64).toBeCloseTo(Math.round(r.y * 64), 9);
  expect(host.cropRows(20, 660, 683)).toEqual({ y: 1, top: 0 });
  for (const [a, b] of [[Number.NaN, 400], [100, Number.POSITIVE_INFINITY], [400, 100]]) expect(host.cropRows(a, b, 683)).toEqual({ y: 1, top: 0 });
  expect(host.cropRows(0, 200, 683).top).toBe(0); // never above the scene
  const low = host.cropRows(500, 683, 683);
  expect(low.top + low.y).toBeLessThanOrEqual(1); // nor under it
});

test("a creature built again on the stage's canvas takes the crop it needs, not the one the last creature left on it", () => {
  // (operator, 2026-11-12: the busy cogs and the crank's machine sliced by one vertical line. The stage's canvas is kept when another
  // conversation comes on the stage; the last creature's `--crop` stayed on it, the new one read that narrow box as the whole tile,
  // and its own share of it came to more than CROP_WHOLE, so it was never written.)
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const { element } = cropped(1598, 876), frame = asked({ desktop: true });
  rig.reach = 200;
  mount({ ...onStage, moving: true, canvas: element, frame })!.dispose();
  const first = Number(element.style.getPropertyValue("--crop"));
  expect(first).toBeCloseTo((2 * (200 * 1.1 + 14)) / 1598, 1);
  // another conversation's creature, reaching further (its props beside it), on the same canvas
  rig.reach = 300;
  mount({ ...onStage, seed: "t2", moving: true, canvas: element, frame });
  const second = Number(element.style.getPropertyValue("--crop"));
  expect(second).toBeCloseTo((2 * (300 * 1.1 + 14)) / 1598, 1);
  expect(second).toBeGreaterThan(first);
  expect(element.width).toBe(Math.round(1598 * second * 2));
});

test("a reach that is not a finite number never reaches the stylesheet: the canvas stays the whole tile, with a box and its pixels", () => {
  // (operator, 2026-11-10: a narrow desktop window's stage showed no creature at all. `--crop: NaN` lays the canvas out zero wide
  // through calc(100cqw * NaN), and with it laid out so, every refit after found no width to undo it from.)
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  for (const reach of [Number.NaN, Number.POSITIVE_INFINITY, -50]) {
    rig.reach = reach;
    const { element } = cropped(1598, 876);
    mount({ ...onStage, moving: true, canvas: element, frame: asked({ desktop: true }) });
    expect(element.style.getPropertyValue("--crop"), String(reach)).toBe("");
    expect(element.width).toBeGreaterThan(0);
    expect(element.height).toBeGreaterThan(0);
  }
  // and the share itself: always a finite number from a step to the whole tile
  expect(host.cropShare(Number.NaN, 1598)).toBe(1);
  expect(host.cropShare(200, 0)).toBe(1);
  expect(host.cropShare(200, Number.NaN)).toBe(1);
  expect(host.cropShare(0, 1598)).toBeGreaterThan(0);
});

test("the creature canvas is allocated again only when its size changes: not by a refit that finds the same box, nor a retier back to the same rung", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  rig.reach = 200;
  const { element, set } = cropped(1598, 876);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({ desktop: true }) })!;
  const once = { ...set };
  for (let n = 0; n < 5; n++) { live.redraw(); live.tick(n); }
  expect(set).toEqual(once); // frames, pokes: no allocation
  host.creatureQuality.pin(0); // the rung it is on
  live.tick(9);
  expect(set).toEqual(once);
  host.creatureQuality.pin(3);
  live.tick(10);
  expect(set.height).toBe(once.height + 1);
  expect(element.height).toBeLessThan(1752);
});

test("the frames are held from judging only when a canvas takes other pixels: a creature built again on the same canvas at its size holds nothing back", async () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const { Governor } = await import("./quality");
  const settle = vi.spyOn(Governor.prototype, "settle");
  const element = canvas();
  element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  const card = () => mount({ seed: "t1", canvas: element, framing: "face", sharp: true })!;
  card().dispose(); // a new canvas takes its pixels (200 x 200): its first frames are not judged
  expect(settle).toHaveBeenCalledTimes(1);
  // The floating card builds its creature again on every update of the call (a turn, a mood): the same canvas, the same pixels.
  for (let n = 0; n < 3; n++) card().dispose();
  expect(settle).toHaveBeenCalledTimes(1);
  // Its box resized (the card's window): other pixels, whose first frames are not judged.
  element.getBoundingClientRect = () => new DOMRect(0, 0, 150, 150);
  card();
  expect([element.width, element.height]).toEqual([300, 300]);
  expect(settle).toHaveBeenCalledTimes(2);
});

test("a draw that throws leaves the camera's view offset cleared, so the next draw, a trial or the poster is not windowed", () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  rig.reach = 200;
  const { element } = cropped(1598, 876);
  const live = mount({ ...onStage, moving: true, canvas: element, frame: asked({ desktop: true }) })!;
  const scene = stageFor("scene");
  const draw = scene.draw.bind(scene);
  scene.draw = () => { throw new Error("a lost context mid-draw"); };
  rig.views.length = 0;
  expect(() => live.tick(0)).toThrow("a lost context mid-draw");
  expect(rig.views.length).toBe(2);
  expect(rig.views[0]).not.toBe("clear");
  expect(rig.views.at(-1)).toBe("clear");
  scene.draw = draw;
});

test("the sharp faces' stage goes with its last creature, its context let go of, and is made again for the next", () => {
  webgl();
  // The stage's creature and a still face: theirs stay whatever the sharp faces do.
  const scene = mount({ ...onStage, canvas: canvas() })!;
  const still = mount({ seed: "t2", canvas: canvas(), framing: "face" })!;
  const before = rig.made.length;
  // Two sharp faces share one stage of their own.
  const first = mount({ seed: "t3", canvas: canvas(), framing: "face", sharp: true })!;
  const second = mount({ seed: "t4", canvas: canvas(), framing: "face", sharp: true })!;
  expect(rig.made).toHaveLength(before + 1);
  const card = rig.made[before];
  const lost = vi.spyOn(card.renderer, "forceContextLoss");
  // One goes: the other still draws on it.
  first.dispose();
  expect(card.renderer.disposed).toBe(false);
  expect(second.drawnBy(card as never)).toBe(true);
  // The last goes: the stage's renderer and its context are let go of.
  second.dispose();
  expect(lost).toHaveBeenCalledTimes(1);
  expect(card.renderer.disposed).toBe(true);
  // The stage's and the still faces' are kept.
  for (const kept of rig.made.slice(0, before)) expect(kept.renderer.disposed).toBe(false);
  expect(scene.drawnBy(stageFor("scene") as never)).toBe(true);
  expect(still.drawnBy(rig.made[before - 1] as never) || still.drawnBy(stageFor("face") as never)).toBe(true);
  // The next sharp face makes a stage again, and draws on it.
  const third = mount({ seed: "t5", canvas: canvas(), framing: "face", sharp: true })!;
  expect(rig.made).toHaveLength(before + 2);
  expect(third.drawnBy(rig.made[before + 1] as never)).toBe(true);
  expect(host.creaturesDrawable("face")).toBe(true);
});

test("a creature disposed late, after a new sharp stage was made for one mounted since, leaves the new one alone", () => {
  webgl();
  const before = rig.made.length;
  // A panel's creature, its panel closed: its stage goes.
  const old = mount({ seed: "t1", canvas: canvas(), framing: "face", sharp: true })!;
  const first = rig.made[before];
  old.dispose();
  expect(first.renderer.disposed).toBe(true);
  // The panel opened again: a new stage for its new creature.
  const fresh = mount({ seed: "t1", canvas: canvas(), framing: "face", sharp: true })!;
  const second = rig.made[before + 1];
  expect(fresh.drawnBy(second as never)).toBe(true);
  const lost = vi.spyOn(second.renderer, "forceContextLoss");
  // The old one's cleanup runs again (a late or double dispose): nothing happens to the live one's stage.
  old.dispose();
  expect(second.renderer.disposed).toBe(false);
  expect(lost).not.toHaveBeenCalled();
  expect(fresh.drawnBy(second as never)).toBe(true);
  expect(fresh.tick(0)).toBe(true);
  // Its own dispose, once, still lets the stage go; a second does nothing more.
  fresh.dispose();
  fresh.dispose();
  expect(second.renderer.disposed).toBe(true);
  expect(lost).toHaveBeenCalledTimes(1);
});

/** The page's animation frames by hand: what the loop asked for runs when a test says, at the time it gives. */
function animationFrames() {
  const asked = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { asked.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => { asked.delete(n); });
  return {
    /** The frames the loop has asked for and not had yet. */
    pending: () => asked.size,
    /** The frame asked for runs, at `ms`. */
    run(ms: number) { const callbacks = [...asked.values()]; asked.clear(); for (const callback of callbacks) callback(ms); },
  };
}
/** A canvas whose room the page can skip (what `checkVisibility` says), and how often the page was asked for its box. */
function skippable(w = 364, h = 655) {
  const element = tile(w, h);
  const state = { shown: true, asked: [] as unknown[], boxes: 0 };
  const rects = element.getClientRects.bind(element);
  element.getClientRects = () => { state.boxes += 1; return rects(); };
  element.checkVisibility = ((options?: unknown) => { state.asked.push(options); return state.shown; }) as never;
  return { element, state };
}

test("a canvas whose room the page skips (content-visibility: hidden, under Settings) is not drawn, the loop keeps asking, and it is drawn again in the first frame it is shown", () => {
  webgl();
  const loop = animationFrames();
  const { element, state } = skippable();
  const live = mount({ ...onStage, canvas: element, moving: true })!;
  const scene = stageFor("scene");
  let ms = 100;
  loop.run(ms);
  expect(scene.draws).toBe(1);
  expect(live.drawsFrames()).toBe(true);
  // The room is skipped: the canvas keeps its box (and its size), and nothing is drawn into it, frame after frame, while the loop goes on.
  state.shown = false;
  for (let n = 0; n < 30; n++) { expect(loop.pending()).toBe(1); loop.run(ms += 40); }
  expect(scene.draws).toBe(1);
  expect(loop.pending()).toBe(1);
  expect(live.covered()).toBe(true);
  expect(live.drawsFrames()).toBe(false);
  expect(live.wantsFrames()).toBe(true);
  // Asked of the style (the options cover a room skipped by `auto` too), and its box asked once, as it stopped being seen: not per frame.
  expect(state.asked.every((options) => (options as { contentVisibilityAuto: boolean }).contentVisibilityAuto === true)).toBe(true);
  expect(state.boxes).toBe(1);
  // Settings closes: the very next frame draws it, with nothing else to wake it.
  state.shown = true;
  loop.run(ms += 40);
  expect(scene.draws).toBe(2);
  expect(live.covered()).toBe(false);
  expect(live.drawsFrames()).toBe(true);
  expect(state.boxes).toBe(1); // a canvas that is seen has a box: it is not asked
  loop.run(ms += 40);
  expect(scene.draws).toBe(3);
});

/** An IntersectionObserver by hand: the ones made, what each watches, and a way to have one report. */
function intersectionObservers() {
  const made: Array<{ targets: Element[]; disconnected: boolean; report(inView: boolean): void }> = [];
  vi.stubGlobal("IntersectionObserver", class {
    private entry: { targets: Element[]; disconnected: boolean; report(inView: boolean): void };
    constructor(private callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
      this.entry = { targets: [], disconnected: false, report: (inView) => { if (!this.entry.disconnected) this.callback([{ isIntersecting: inView }]); } };
      made.push(this.entry);
    }
    observe(target: Element) { this.entry.targets.push(target); }
    disconnect() { this.entry.disconnected = true; }
  });
  return made;
}

test("a held-still creature changed while its room is skipped asks for no frame once the page has said it is out of view, and shows the change when it is back", () => {
  webgl();
  const loop = animationFrames();
  const watched = intersectionObservers();
  const { element, state } = skippable();
  const live = mount({ ...onStage, canvas: element, moving: false })!;
  const scene = stageFor("scene");
  let ms = 100;
  loop.run(ms);
  const drawn = scene.draws;
  expect(loop.pending()).toBe(0); // at rest: no frame asked for
  expect(watched).toHaveLength(0);
  state.shown = false;
  live.redraw(); // (a mood, a framing: something to draw)
  expect(loop.pending()).toBe(1);
  loop.run(ms += 40);
  // Not drawn: it watches its canvas, and asks for frames until the watch has said whether it is in view.
  expect(scene.draws).toBe(drawn);
  expect(watched).toHaveLength(1);
  expect(watched[0].targets).toEqual([element]);
  expect(loop.pending()).toBe(1);
  loop.run(ms += 40);
  expect(watched).toHaveLength(1);
  // Out of view, as the browser reports a skipped room: nothing asks for a frame, whatever happens meanwhile.
  watched[0].report(false);
  loop.run(ms += 40);
  expect(loop.pending()).toBe(0);
  live.redraw();
  live.reframe();
  expect(loop.pending()).toBe(0);
  expect(live.wantsFrames()).toBe(false);
  expect(scene.draws).toBe(drawn);
  // The room is shown again: the watch says so, the loop wakes, and the very next frame draws the change, then rests.
  state.shown = true;
  watched[0].report(true);
  expect(watched[0].disconnected).toBe(true);
  expect(loop.pending()).toBe(1);
  loop.run(ms += 40);
  expect(scene.draws).toBe(drawn + 1);
  expect(loop.pending()).toBe(0);
});

test("a creature at rest made to move while its room is skipped asks for frames again, and the watch goes when it is seen", () => {
  webgl();
  const loop = animationFrames();
  const watched = intersectionObservers();
  const { element, state } = skippable();
  const live = mount({ ...onStage, canvas: element, moving: false })!;
  const scene = stageFor("scene");
  let ms = 100;
  loop.run(ms);
  state.shown = false;
  live.redraw();
  loop.run(ms += 40);
  watched[0].report(false);
  loop.run(ms += 40);
  expect(loop.pending()).toBe(0);
  live.setMoving(true);
  expect(loop.pending()).toBe(1);
  const drawn = scene.draws;
  for (let n = 0; n < 5; n++) { loop.run(ms += 40); expect(loop.pending()).toBe(1); }
  expect(scene.draws).toBe(drawn);
  expect(watched).toHaveLength(1); // (one in motion needs no watch, and the one it had is not made again)
  state.shown = true;
  loop.run(ms += 40);
  expect(scene.draws).toBe(drawn + 1);
  expect(watched[0].disconnected).toBe(true);
});

test("a creature at rest keeps asking for frames where the browser has no IntersectionObserver, or does not report a skipped room", () => {
  webgl();
  const loop = animationFrames();
  const { element, state } = skippable();
  const live = mount({ ...onStage, canvas: element, moving: false })!;
  const scene = stageFor("scene");
  let ms = 100;
  loop.run(ms);
  const drawn = scene.draws;
  // No IntersectionObserver: nothing can say when the room is shown again.
  state.shown = false;
  live.redraw();
  for (let n = 0; n < 10; n++) { expect(loop.pending()).toBe(1); loop.run(ms += 40); }
  expect(scene.draws).toBe(drawn);
  state.shown = true;
  loop.run(ms += 40);
  expect(scene.draws).toBe(drawn + 1);
  expect(loop.pending()).toBe(0);
  // One that says the canvas is in view while the page skips its room cannot be waited on: it is dropped, once, and the frames go on.
  const watched = intersectionObservers();
  state.shown = false;
  live.redraw();
  loop.run(ms += 40);
  expect(watched).toHaveLength(1);
  watched[0].report(true);
  expect(watched[0].disconnected).toBe(true);
  for (let n = 0; n < 10; n++) { expect(loop.pending()).toBe(1); loop.run(ms += 40); }
  expect(watched).toHaveLength(1);
  expect(scene.draws).toBe(drawn + 1);
  state.shown = true;
  loop.run(ms += 40);
  expect(scene.draws).toBe(drawn + 2);
});

test("a creature in motion under a skipped room watches nothing: it asks for frames until it is shown", () => {
  webgl();
  const loop = animationFrames();
  const watched = intersectionObservers();
  const { element, state } = skippable();
  mount({ ...onStage, canvas: element, moving: true })!;
  let ms = 100;
  loop.run(ms);
  state.shown = false;
  for (let n = 0; n < 10; n++) { loop.run(ms += 40); expect(loop.pending()).toBe(1); }
  expect(watched).toHaveLength(0);
});

test("a canvas with no box still sleeps (its box observer wakes it), whether or not the page can say what it shows", () => {
  webgl();
  const loop = animationFrames();
  const { element, state } = skippable();
  const live = mount({ ...onStage, canvas: element, moving: true })!;
  const scene = stageFor("scene");
  element.getClientRects = () => [] as unknown as DOMRectList;
  state.shown = false; // (no box: not shown either)
  loop.run(100);
  expect(scene.draws).toBe(0);
  expect(live.wantsFrames()).toBe(false);
  expect(live.covered()).toBe(false);
  expect(loop.pending()).toBe(0);
  // A browser that cannot say what the page shows (no checkVisibility) reads the box, as it always did.
  const old = tile(364, 655);
  old.getClientRects = () => [] as unknown as DOMRectList;
  const waiting = mount({ ...onStage, canvas: old, moving: true })!;
  expect(old.checkVisibility).toBeUndefined();
  expect(waiting.tick(0)).toBe(false);
  expect(waiting.wantsFrames()).toBe(false);
  old.getClientRects = () => [new DOMRect(0, 0, 364, 655)] as unknown as DOMRectList;
  waiting.redraw();
  expect(waiting.wantsFrames()).toBe(false); // (asleep until its box observer says it has one)
});

test("a scene whose room is skipped adds nothing to what the governor takes a frame to fill", () => {
  webgl();
  const { element, state } = skippable(600, 400);
  const covered = mount({ ...onStage, canvas: element, moving: true })!;
  const alone = mount({ ...onStage, canvas: tile(300, 200), moving: true })!;
  expect(host.drawnFill(1)).toBe(covered.areaAt(1) + alone.areaAt(1));
  state.shown = false;
  expect(covered.tick(0)).toBe(false);
  expect(host.drawnFill(1)).toBe(alone.areaAt(1));
  state.shown = true;
  expect(covered.tick(1)).toBe(true);
  expect(host.drawnFill(1)).toBe(covered.areaAt(1) + alone.areaAt(1));
});

test("frames not drawn under a skipped room are a pause to the governor, not quick frames; the ones after it are not judged for a moment, and then are", () => {
  webgl();
  const loop = animationFrames();
  const { element, state } = skippable();
  mount({ ...onStage, canvas: element, moving: true })!;
  const scene = stageFor("scene"), draw = scene.draw.bind(scene);
  scene.draw = (...args: Parameters<typeof draw>) => { clock += 20; draw(...args); }; // a frame costs the thread 20 ms: over the budget
  let ms = 100;
  loop.run(ms); // the first frame starts the governor
  state.shown = false;
  for (let n = 0; n < 75; n++) loop.run(ms += 40); // three seconds under Settings
  expect(scene.draws).toBe(1);
  expect(host.creatureQuality.tier()).toBe(0);
  state.shown = true;
  // The room is shown again: its first frames are dear, and are not judged (the moment's 1.2 s: 30 frames).
  for (let n = 0; n < 25; n++) loop.run(ms += 40);
  expect(scene.draws).toBe(26);
  expect(host.creatureQuality.tier()).toBe(0);
  // Frames that go on costing over the budget are judged then, as any.
  for (let n = 0; n < 40; n++) loop.run(ms += 40);
  expect(host.creatureQuality.tier()).toBeGreaterThan(0);
});

test("a creature in motion that is seen keeps the governor judging while the stage beside it is covered: it steps down on dear frames, and nothing pauses it", async () => {
  webgl();
  vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(2);
  const { Governor } = await import("./quality");
  const pause = vi.spyOn(Governor.prototype, "pause");
  const observe = vi.spyOn(Governor.prototype, "observe");
  const loop = animationFrames();
  const { element, state } = skippable(364, 655);
  const stage = mount({ ...onStage, canvas: element, moving: true })!;
  const cardCanvas = tile(200, 200);
  const card = mount({ seed: "t3", canvas: cardCanvas, framing: "face", sharp: true, moving: true })!;
  const scene = stageFor("scene"), face = stageFor("face"), draw = face.draw.bind(face);
  face.draw = (...args: Parameters<typeof draw>) => { clock += 20; draw(...args); }; // the visible creature's frame costs 20 ms: over the budget
  state.shown = false; // the stage's room is skipped (Settings over it); the card's creature is not
  let ms = 100;
  loop.run(ms); // the first frame starts the governor
  expect(stage.covered()).toBe(true);
  expect(card.covered()).toBe(false);
  // What a frame fills is the card's alone: the covered stage adds nothing to it.
  const fill = cardCanvas.width * cardCanvas.height;
  expect(fill).toBeGreaterThan(0);
  expect(host.drawnFill(1)).toBe(fill);
  expect(host.drawnFill(0.6)).toBe(fill);
  // Dear frames, frame after frame: judged as ever (not held off from the settle moment's 1.2 s on), so it gives ground.
  for (let n = 0; n < 100; n++) loop.run(ms += 40);
  expect(face.draws).toBeGreaterThan(90);
  expect(scene.draws).toBe(0);
  expect(observe.mock.calls.length).toBeGreaterThan(50);
  expect(host.creatureQuality.tier()).toBeGreaterThan(0);
  expect(pause).not.toHaveBeenCalled();
  expect(card.covered()).toBe(false);
});
