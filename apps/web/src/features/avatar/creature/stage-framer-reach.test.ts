import { expect, it, vi } from "vitest";

/* The scene canvas is only as wide as the creature reaches (host.ts cropFor): StageFramer.reach is what it holds. Here the real
 * rig, the real acts and the real framer measure a creature, and every pose of every act is then checked, on its own sampling
 * and by its vertices (not the boxes the framer keeps), to be inside it: what the creature draws, and what it casts on the floor
 * along the key lights. The renderer draws nothing (the test's DOM has no WebGL). */

vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<Record<string, unknown>>();
  class WebGLRenderer {
    domElement = document.createElement("canvas");
    shadowMap = { enabled: false, type: 0, autoUpdate: true };
    autoClear = true;
    setPixelRatio() {}
    setSize() {}
    render() {}
    clearDepth() {}
  }
  return { ...three, WebGLRenderer };
});

/** A 2D context that draws nothing (the rig paints its textures with one): every method answers with another such thing. */
const blank = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === "data" ? new Uint8ClampedArray(4) : key === "width" ? 0 : key === Symbol.toPrimitive ? () => 0 : blank()), set: () => true, apply: () => blank() });
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => blank()) as never);

import "./accessories.js";
import "./acts.js";
import { ACTS, Stage } from "./rig.js";
import { creatureFromSeed, rigSpec } from "./catalogue";
import { HOP_LIFT } from "./extent";
import { StageFrame } from "./stage-frame";
import { StageFramer } from "./stage-framer";

const W0 = 1598, H0 = 876;
/** A phone's tile (an iPhone's, portrait: web#683). */
const PW = 376, PH = 683;
const WORKS = ["crank", "hammer", "files", "type", "think"];
const PASTIMES = ["stretch", "water", "juggle", "soup", "fish", "bubbles", "music", "read", "nap"];
const MOODS = ["happy", "laugh", "love", "surprised", "angry", "sad", "confused", "dizzy", "excited", "shy", "proud", "scared"];
/** The stage's key lights (rig.js): its default, and the cast-shadow variants'. */
const LIGHTS = [[-2.2, 4.2, 5], [-2.5, 4.4, 4.6]];

interface V3 { x: number; y: number; z: number; set(x: number, y: number, z: number): V3; applyMatrix4(m: unknown): V3; project(c: unknown): V3; constructor: new () => V3 }
interface Mesh { isMesh?: boolean; visible: boolean; castShadow?: boolean; userData: Record<string, unknown>; children: Mesh[]; matrixWorld: unknown; geometry?: { attributes: { position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } } }

async function measured(seed: string, phone = false) {
  const [W, H] = phone ? [PW, PH] : [W0, H0];
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, W, H);
  canvas.width = W; canvas.height = H;
  const stage = new Stage(768, "wide", { fixed: true }) as unknown as Stage & { camera: { aspect: number; position: { set(x: number, y: number, z: number): void }; lookAt(x: number, y: number, z: number): void; updateProjectionMatrix(): void; updateMatrixWorld(): void } };
  const item = stage.add(rigSpec(creatureFromSeed(seed)), canvas, { turn: 0, off: 0 });
  const frame = new StageFrame();
  frame.ask({ w: W, h: H, dx: 0, dy: 0, desktop: !phone, rest: true, cards: null, opener: null });
  let done = false;
  const framer = new StageFramer({ stage, item, canvas, render() {}, mood: () => "idle", drawn: () => true, poke() {}, aspect: () => W / H, rows: () => ({ share: 1, top: 0 }), reframed() {}, measured() { done = true; } }, frame);
  // Not measured yet: asks for it (a shape is measured once per page: the phone's run finds the desktop's footprint).
  if (framer.reach(W, H) == null) {
    const until = Date.now() + 60_000;
    while (!done && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(true);
  }
  const reach = framer.reach(W, H)!;
  // the camera the stage draws the creature with at rest
  const cam = framer.cameraForAsk();
  // and on a phone, the rows it reaches at that framing (its canvas holds only those: host.ts cropFor)
  const rows = framer.rowsReach(W, H);
  framer.dispose();
  return { stage, item, reach, cam, rows };
}

it.each([["t1", false], ["sidevoice-web", false], ["t1", true], ["sidevoice-web", true], ["project-t2", true]] as const)("the reach holds every pose of every act, and the shadow they cast (%s, phone: %s)", async (seed, phone) => {
  const W = phone ? PW : W0;
  const { stage, item, reach, cam: framed, rows } = await measured(seed, phone);
  // a desktop's canvas keeps the tile's height; a phone's holds the rows the creature reaches, well inside the tile
  if (!phone) expect(rows).toBeNull();
  else { expect(rows!.top).toBeGreaterThan(0); expect(rows!.bottom).toBeLessThan(PH); expect(rows!.bottom - rows!.top).toBeLessThan(PH * 0.6); }
  expect(reach).toBeGreaterThan(phone ? 10 : 20);
  // (a phone's tile is narrow for it: its shadow may run past the side, a share of the half width: stage-framer.ts SHADOW_PAST)
  expect(reach).toBeLessThan((W / 2) * (phone ? 1.125 : 1));
  // the camera the stage draws a desktop's creature with at rest (zoom 1.32 over its 0.65 size, no lift); a phone's is stepped back
  // for its narrow tile (the framer's own: from the creature's footprint)
  const zoom = 1.32 / 0.65, cam = phone ? (framed as unknown as typeof stage.camera) : stage.camera;
  if (!phone) {
    cam.aspect = W0 / H0; cam.updateProjectionMatrix();
    cam.position.set(0, 0.6, 6.7 * zoom); cam.lookAt(0, 0.3 - (zoom - 1) * 0.55, 0); cam.updateMatrixWorld();
  }
  const c = item.c as unknown as { root: Mesh & { rotation: { y: number }; updateMatrixWorld(force: boolean): void }; minY: number; setAct(layer: string, name: string | null, opts?: object): void; actFrame(t: number, still: boolean, st: Record<string, number>, lvl: number): void };
  const V = (c.root as unknown as { position: V3 }).position.constructor, q = new V(), r = new V();
  c.root.visible = true;
  const acts: Array<[string, string, object]> = [...WORKS.map((w): [string, string, object] => ["base", "work-" + w, { cogs: true }]), ["cogs", "cogs", {}],
    ...PASTIMES.map((p): [string, string, object] => ["base", "rest-" + p, {}]), ...MOODS.map((m): [string, string, object] => ["mood", m, {}])];
  let drawnMost = 0, shadowMost = 0, poses = 0;
  // and up and down a phone's tile (css px from its top): the highest and lowest drawn, cast and hopped
  let up = Infinity, down = -Infinity;
  const x = (p: V3) => Math.abs(r.set(p.x, p.y, p.z).project(cam).x) * W / 2;
  const row = (p: V3) => { const y = ((1 - r.set(p.x, p.y, p.z).project(cam).y) / 2) * PH; up = Math.min(up, y); down = Math.max(down, y); };
  for (const [layer, name, opts] of acts) {
    if (!(name in (ACTS as Record<string, unknown>))) continue;
    c.setAct(layer, name, { hold: true, ...opts });
    for (let t = 0.07; t <= 12; t += 0.37) {
      const st: Record<string, number> = {};
      c.actFrame(t, false, st, 0.5); c.root.rotation.y = st.turn || 0; c.root.updateMatrixWorld(true);
      poses++;
      const visit = (o: Mesh) => {
        if (!o.visible || o.userData.noFit) return;
        if (o.isMesh && o.geometry) {
          const pa = o.geometry.attributes.position;
          for (let i = 0; i < pa.count; i += 4) {
            q.set(pa.getX(i), pa.getY(i), pa.getZ(i)).applyMatrix4(o.matrixWorld);
            drawnMost = Math.max(drawnMost, x(q));
            // (a part parked under the floor, out of sight until its act shows it, is not drawn: the footprint leaves it out too)
            if (phone && q.y >= c.minY - 0.5) row(q);
            if (o.castShadow) for (const l of LIGHTS) {
              const k = Math.max(0, q.y - c.minY) / l[1], s = new V().set(q.x - l[0] * k, c.minY, q.z - l[2] * k);
              shadowMost = Math.max(shadowMost, x(s));
              if (phone) row(s);
            }
          }
        }
        for (const ch of o.children) visit(ch);
      };
      visit(c.root);
    }
    c.setAct(layer, null);
  }
  if (phone) {
    // the startle's hop, on coming into listening: its pose at rest, raised by HOP_LIFT
    const st: Record<string, number> = {};
    c.actFrame(0.07, false, st, 0.5); c.root.rotation.y = 0; c.root.updateMatrixWorld(true);
    const hop = (o: Mesh) => {
      if (!o.visible || o.userData.noFit) return;
      if (o.isMesh && o.geometry) { const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i += 4) { q.set(pa.getX(i), pa.getY(i), pa.getZ(i)).applyMatrix4(o.matrixWorld); q.y += HOP_LIFT; row(q); } }
      for (const ch of o.children) hop(ch);
    };
    hop(c.root);
  }
  expect(poses).toBeGreaterThan(250);
  expect(drawnMost).toBeGreaterThan(20);
  expect(shadowMost).toBeGreaterThan(20);
  // (the host adds its margin and padding to this: a sample between two of the framer's falls short of it by a hair at most)
  expect(reach).toBeGreaterThanOrEqual(drawnMost * 0.98);
  expect(reach).toBeGreaterThanOrEqual(shadowMost * 0.98);
  if (phone) {
    // over the head (props held up, the cogs, the hop) and under the feet (the shadow): within a hair of the sampling, as above
    expect(up).toBeGreaterThan(0);
    expect(rows!.top).toBeLessThanOrEqual(up + PH * 0.01);
    expect(rows!.bottom).toBeGreaterThanOrEqual(down - PH * 0.01);
  }
}, 90_000);

it("a phone's rows wait for the framing it stands at, then only grow: a call that goes from rest to a turn and back asks for no other crop", async () => {
  await measured("t1", true); // (its footprint, kept by its shape)
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  let [w, h] = [PW, PH], mood = "idle", asks = 0;
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, w, h);
  canvas.getClientRects = () => [canvas.getBoundingClientRect()] as unknown as DOMRectList;
  canvas.width = w; canvas.height = h;
  const stage = new Stage(768, "wide", { fixed: true }) as unknown as Stage & { aim(cam: unknown, to: object, c: unknown): void };
  const item = stage.add(rigSpec(creatureFromSeed("t1")), canvas, { turn: 0, off: 0 });
  // a trial framing's pixels: the rows of what stands on the floor there
  let drawn = [0, 0];
  const render = (zoom: number, lookY: number | undefined) => {
    const cam = stage.camera.clone(), c = item.c as unknown as { minY: number; root: { position: V3 } }, V = c.root.position.constructor;
    cam.aspect = w / h; cam.updateProjectionMatrix(); stage.aim(cam, { zoom, lookY }, item.c); cam.updateMatrixWorld();
    drawn = [1.4, c.minY].map((y) => ((1 - new V().set(0, y, 0).project(cam).y) / 2) * h);
  };
  const pixels = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({ getImageData: (_x: number, _y: number, W: number, H: number) => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = Math.max(0, Math.round(drawn[0])); y < Math.min(H, drawn[1]); y++) data.fill(255, y * W * 4, (y + 1) * W * 4);
    return { data };
  } })) as never);
  const frame = new StageFrame();
  const framer = new StageFramer({ stage, item, canvas, render, mood: () => mood, drawn: () => true, poke() {}, aspect: () => w / h, rows: () => ({ share: 1, top: 0 }), reframed() { asks++; }, measured() {} }, frame);
  // a turn's card under it: it steps back and rises for it
  const ask = (turn: "listening" | "speaking" | null) => frame.ask({ w, h, dx: 0, dy: 0, desktop: false, rest: !turn, cards: turn ? { below: 430, above: 0, xa: 0, xb: w } : null, opener: turn });
  /** Every answer while it goes to its framing in `state` and stands there. */
  const through = async (state: string) => {
    mood = state; ask(state === "listening" || state === "speaking" ? state : null);
    const seen: Array<string> = [], until = Date.now() + 20_000;
    let last = "", still = 0;
    while (still < 12 && Date.now() < until) {
      const at = JSON.stringify(framer.step()), rows = JSON.stringify(framer.rowsReach(w, h));
      if (seen.at(-1) !== rows) seen.push(rows);
      still = at === last && !JSON.parse(at)?.moving ? still + 1 : 0; last = at;
      await new Promise((r) => setTimeout(r, 25));
    }
    return seen;
  };
  try {
    const rest = await through("idle");
    expect(rest.length).toBeLessThanOrEqual(2); // whole while it is solved, then its rows, once
    const idle = framer.rowsReach(w, h)!;
    expect(idle.bottom).toBeGreaterThan(idle.top);
    expect(asks).toBeGreaterThan(0);
    await through("speaking");
    const both = framer.rowsReach(w, h)!;
    expect(both).not.toEqual(idle); // it stands elsewhere for a turn, and the canvas holds both
    expect(both.top).toBeLessThanOrEqual(idle.top);
    expect(both.bottom).toBeGreaterThanOrEqual(idle.bottom);
    for (const state of ["idle", "working", "speaking", "idle", "speaking"]) expect(await through(state)).toEqual([JSON.stringify(both)]);
    // another tile: whole again until it stands at its own framing there
    [w, h] = [PW + 26, PH + 30];
    expect(framer.rowsReach(w, h)).toBeNull();
    framer.invalidate();
    const other = await through("working");
    expect(other.length).toBeLessThanOrEqual(2);
    expect(other.at(-1)).not.toBe("null");
  } finally { framer.dispose(); canvas.remove(); pixels.mockImplementation((() => blank()) as never); }
}, 90_000);

it("a creature held still while it listens is framed with room for the startle's hop it still plays", async () => {
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, W0, H0);
  const stage = new Stage(768, "wide", { fixed: true }) as unknown as Stage;
  const item = stage.add(rigSpec(creatureFromSeed("t1")), canvas, { turn: 0, off: 0 });
  const frame = new StageFrame();
  frame.ask({ w: W0, h: H0, dx: 0, dy: 0, desktop: true, rest: true, cards: null, opener: null });
  const top = (mood: string) => {
    const framer = new StageFramer({ stage, item, canvas, render() {}, mood: () => mood, drawn: () => true, poke() {}, aspect: () => W0 / H0, rows: () => ({ share: 1, top: 0 }), reframed() {}, measured() {} }, frame);
    framer.hold(true);
    const { reach } = (framer as unknown as { heldReach(): { reach: { all: Array<{ y: number }> } } }).heldReach();
    framer.dispose();
    return Math.max(...reach.all.map((p) => p.y));
  };
  // listening's key pose is the idle one's lifted by the hop: the same rig pose, plus HOP_LIFT
  expect(top("listening") - top("idle")).toBeGreaterThanOrEqual(HOP_LIFT * 0.9);
});

it("starting to work changes the pose, not the place: at rest it is framed once, on its resting pose", () => {
  const canvas = document.createElement("canvas");
  canvas.width = W0; canvas.height = H0;
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, W0, H0);
  canvas.getClientRects = () => [new DOMRect(0, 0, W0, H0)] as unknown as DOMRectList;
  document.body.append(canvas);
  const stage = new Stage(768, "wide", { fixed: true }) as unknown as Stage;
  const item = stage.add(rigSpec(creatureFromSeed("t1")), canvas, { turn: 0, off: 0 });
  const frame = new StageFrame(), poses: string[] = [];
  frame.ask({ w: W0, h: H0, dx: 0, dy: 0, desktop: true, rest: true, cards: null, opener: null });
  let mood = "idle";
  const framer = new StageFramer({ stage, item, canvas, render: (_z, _l, state) => { poses.push(state); }, mood: () => mood, drawn: () => true, poke() {}, aspect: () => W0 / H0, rows: () => ({ share: 1, top: 0 }), reframed() {}, measured() {} }, frame);
  framer.step();
  const { key, target } = frame.answer!;
  mood = "working"; framer.step();
  expect(frame.answer).toMatchObject({ key, target });
  expect(poses.length).toBeGreaterThan(0);
  expect(new Set(poses)).toEqual(new Set(["idle"]));
  framer.dispose(); canvas.remove();
});
