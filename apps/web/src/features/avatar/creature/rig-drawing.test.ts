import { expect, it, vi } from "vitest";

/* The drawing's measures (drawn.js): its line keeps one weight whatever the size of the part or of the picture, with a floor for
 * small pictures, and crosses no ear's root; a hat lies over the head it hugs, and whole over the ears; and the light's one shape is cut from a shadow map as fine on every stage. The real Stage runs here, with
 * a renderer that draws nothing (the test's DOM has no WebGL). */

vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<Record<string, unknown>>(); // (the project has no types for three)
  class WebGLRenderer {
    domElement = document.createElement("canvas");
    shadowMap = { enabled: false, type: 0 };
    setPixelRatio() {}
    setSize() {}
    render() {}
    clearDepth() {}
  }
  return { ...three, WebGLRenderer };
});

/** A 2D context that draws nothing (a hat's texture is painted with one): every method answers with another such thing. */
const blank = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === "data" ? new Uint8ClampedArray(4) : key === "width" ? 0 : key === Symbol.toPrimitive ? () => 0 : blank()), set: () => true, apply: () => blank() });
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => blank()) as never);

import { Stage } from "./rig.js";
import { creatureFromSeed, rigSpec } from "./catalogue";
import { KEY_LIGHT } from "./extent";
import "./accessories.js";
import "./acts.js";

const three = await vi.importActual("three"); // (the project has no types for it)
interface Part { isMesh?: boolean; userData: { outline?: boolean }; geometry: { index: { array: ArrayLike<number> } }; material: { type: string; color: { getHSL(o: object): { h: number; s: number; l: number }; r: number; g: number; b: number }; onBeforeCompile(shader: object): void; customProgramCacheKey(): string } }
interface Drawn { isMesh?: boolean; renderOrder: number; userData: { outline?: boolean }; material: { depthWrite: boolean } }
interface Uniforms { uLinePx: { value: number }; uLineH: { value: number }; uLineW: { value: number } }
const canvas = (px: number) => { const c = document.createElement("canvas"); c.width = c.height = px; c.getContext = (() => ({ clearRect() {}, drawImage() {} })) as never; return c; };
function drawn(px: number, leastLine?: number, spec: object = rigSpec(creatureFromSeed("t1"))) {
  const stage = new Stage(px, "", { leastLine }), item = stage.add(spec, canvas(px), { off: 0 }), lines: Part[] = [];
  stage.draw(item, 0, 0, true);
  item.c.root.traverse((o) => { const part = o as unknown as Part; if (part.userData.outline) lines.push(part); });
  const uniforms = lines.map((line) => { const shader = { uniforms: {} as Uniforms, vertexShader: "void main() { #include <project_vertex> }" }; line.material.onBeforeCompile(shader); return shader.uniforms; });
  return { stage, item, lines, uniforms };
}

it("the line is one size in the creature's world: twice the picture, twice its pixels, the same for every part of it", () => {
  const small = drawn(400, 0), px = small.uniforms[0].uLinePx.value;
  expect(px).toBeGreaterThan(1);
  expect(new Set(small.uniforms.map((u) => u.uLinePx.value)).size).toBe(1);
  const large = drawn(800, 0);
  expect(large.uniforms[0].uLinePx.value).toBeCloseTo(px * 2, 5);
  expect(large.uniforms[0].uLineH.value).toBe(800);
  // The silhouette is the full line, and no part's is heavier.
  expect(Math.max(...large.uniforms.map((u) => u.uLineW.value))).toBe(1);
});

it("a small picture's line is never under what its host asks for", () => {
  expect(drawn(100, 0).uniforms[0].uLinePx.value).toBeLessThan(1);
  expect(drawn(100).uniforms[0].uLinePx.value).toBe(1);
  expect(drawn(100, 2.5).uniforms[0].uLinePx.value).toBe(2.5);
});

it("the line is the creature's own colour gone deep, not one ink for all", () => {
  const of = (color: string) => { const { lines } = drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), color, parts: [] }); return lines[0].material.color; };
  const yellow = of("#f2cf5b"), blue = of("#6fa6dc");
  expect(yellow.r).toBeGreaterThan(yellow.b);
  expect(blue.b).toBeGreaterThan(blue.r);
});

it.each(["bear-ears", "cat-ears", "bunny-ears", "horns"])("no line crosses the root of %s: the whole part is drawn after the head's line, which hides nothing behind it", (part) => {
  const meshes = (parts: string[]) => { const all: Drawn[] = []; const { c } = drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), body: "onigiri", parts }).item; c.root.traverse((o) => { if ((o as unknown as Drawn).isMesh) all.push(o as unknown as Drawn); }); return all; };
  const bare = meshes([]), eared = meshes([part]), edge = eared.find((m) => m.userData.outline)!; // (the body is the first part made)
  expect(edge.material.depthWrite).toBe(false);
  expect(eared.length).toBeGreaterThan(bare.length);
  expect(eared.filter((m) => m.renderOrder > edge.renderOrder)).toHaveLength(eared.length - bare.length);
});

it.each(["onigiri", "box", "robot", "round"])("a hat that hugs the head lies over it all the way round and on top: %s", (body) => {
  interface Vec { clone(): Vec; negate(): Vec; addScaledVector(v: Vec, by: number): Vec }
  interface Mesh { isMesh?: boolean; geometry: { userData: { Q?: Vec } } }
  const { Raycaster, Vector3 } = three as unknown as { Raycaster: new () => { set(from: Vec, to: Vec): void; intersectObject(o: unknown, deep: boolean): { distance: number }[] }; Vector3: new (x: number, y: number, z: number) => Vec };
  const ray = new Raycaster();
  for (const hat of ["viking-helmet", "bobble-hat", "mortarboard", "pilot-helmet"]) {
    const { c } = drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), body, parts: [hat] }).item as unknown as { c: { body: unknown; root: { traverse(each: (o: Mesh) => void): void } } };
    const caps: Mesh[] = []; c.root.traverse((o) => { if (o.isMesh && o.geometry.userData.Q) caps.push(o); }); // (Q: the point of the head's axis it is cast round)
    expect(caps, hat).not.toHaveLength(0);
    const Q = caps[0].geometry.userData.Q!; let least = Infinity;
    for (let up = 8; up <= 88; up += 10) for (let round = 0; round < 360; round += 15) {
      const a = (up * Math.PI) / 180, b = (round * Math.PI) / 180, way = new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
      const out = (o: unknown) => { ray.set(Q.clone().addScaledVector(way, 5), way.clone().negate()); const hit = ray.intersectObject(o, false)[0]; return hit ? 5 - hit.distance : NaN; };
      const over = Math.max(...caps.map(out).filter((d) => !Number.isNaN(d))) - out(c.body);
      if (!Number.isNaN(over)) least = Math.min(least, over);
    }
    expect(least, hat).toBeGreaterThan(0);
  }
}, 30_000);

it.each(["onigiri", "box", "can", "robot", "round", "slime"])("a mortarboard's board lies clear of the head all over: %s", (body) => {
  interface Vec { x: number; y: number; z: number; applyMatrix4(m: unknown): Vec }
  interface Mesh { isMesh?: boolean; userData: { outline?: boolean }; matrixWorld: unknown; geometry: { type: string; attributes: { position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } } }
  const { Raycaster, Vector3 } = three as unknown as { Raycaster: new () => { set(from: Vec, to: Vec): void; intersectObject(o: unknown, deep: boolean): { point: Vec }[] }; Vector3: new (x: number, y: number, z: number) => Vec };
  const { c } = drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), body, parts: ["mortarboard"] }).item as unknown as { c: { body: unknown; root: { traverse(each: (o: Mesh) => void): void } } };
  const boards: Mesh[] = []; c.root.traverse((o) => { if (o.isMesh && o !== c.body && !o.userData.outline && o.geometry.type === "RoundedBoxGeometry") boards.push(o); });
  expect(boards).toHaveLength(1);
  const ray = new Raycaster(), p = boards[0].geometry.attributes.position; let over = 0;
  for (let i = 0; i < p.count; i += 5) for (const t of [0.4, 0.7, 1]) { // (its corners and edges, and the way in from them)
    const v = new Vector3(p.getX(i) * t, p.getY(i), p.getZ(i) * t).applyMatrix4(boards[0].matrixWorld);
    ray.set(new Vector3(v.x, 5, v.z), new Vector3(0, -1, 0));
    const head = ray.intersectObject(c.body, false)[0]; if (!head) continue;
    over++; expect(v.y).toBeGreaterThan(head.point.y);
  }
  expect(over).toBeGreaterThan(50);
}, 30_000);

/** A hat's points on a body, with the top of the head under it and how far out the head's front is at a height. */
function worn(body: string, hat: string) {
  interface Vec { x: number; y: number; z: number; applyMatrix4(m: unknown): Vec }
  interface Mesh { isMesh?: boolean; userData: { outline?: boolean }; matrixWorld: unknown; geometry: { attributes: { position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } } }
  const { Raycaster, Vector3 } = three as unknown as { Raycaster: new () => { set(from: Vec, to: Vec): void; intersectObject(o: unknown, deep: boolean): { point: Vec }[] }; Vector3: new (x: number, y: number, z: number) => Vec };
  const of = (parts: string[]) => { const all: Mesh[] = [], { c } = drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), body, parts }).item as unknown as { c: { body: unknown; root: { traverse(each: (o: Mesh) => void): void } } }; c.root.traverse((o) => { if (o.isMesh && !o.userData.outline) all.push(o); }); return { c, all }; };
  const bare = of([]).all, { c, all } = of([hat]), ray = new Raycaster(), points: Vec[] = [], size = (o?: Mesh) => o?.geometry.attributes.position.count;
  const first = all.findIndex((o, i) => size(o) !== size(bare[i])); // (the hat's parts come together, where the two creatures part)
  for (const { geometry: { attributes: { position: p } }, matrixWorld } of all.slice(first, first + all.length - bare.length)) for (let i = 0; i < p.count; i++) points.push(new Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(matrixWorld));
  const hit = (from: Vec, to: Vec) => { ray.set(from, to); return ray.intersectObject(c.body, false)[0]?.point; };
  return { points, top: hit(new Vector3(1e-3, 5, 1e-3), new Vector3(0, -1, 0)).y, front: (y: number) => hit(new Vector3(1e-3, y, 5), new Vector3(0, 0, -1))?.z ?? 0 };
}

it.each(["top-hat", "royal-crown"])("a %s stands on a can's flat top, not in it", (hat) => {
  const { points, top } = worn("can", hat);
  expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(top - 0.15);
});

it.each(["can", "onigiri"])("a beret comes down over a head whose front is a wall, its rim outside it: %s", (body) => {
  const { points, front } = worn(body, "beret"), rim = points.filter((p) => p.z > 0 && Math.abs(p.x) < 0.12).reduce((low, p) => (p.y < low.y ? p : low));
  expect(rim.z).toBeGreaterThan(front(rim.y) + 0.03);
});

it("a chef hat's band covers the sharp edge of a can: the head shows nowhere over it", () => {
  const { points, top, front } = worn("can", "chef-hat"), before = points.filter((p) => p.z > 0 && Math.abs(p.x) < 0.12);
  for (let down = 0.02; down < 0.15; down += 0.02) expect(Math.max(...before.filter((p) => Math.abs(p.y - top + down) < 0.03).map((p) => p.z)), String(down)).toBeGreaterThan(front(top - down));
});

/** The hats worn over the ears. */
const OVER_EARS = ["beret", "mortarboard", "chef-hat", "bobble-hat", "viking-helmet", "propeller-cap"];
it.each(OVER_EARS.flatMap((hat) => ["bear-ears", "cat-ears", "bunny-ears", "horns"].map((part) => [hat, part])))("a %s runs whole across %s: none is drawn where the hat is", (hatName, part) => {
  interface Masked extends Drawn { material: Drawn["material"] & { stencilWrite: boolean; stencilRef: number; stencilFunc: number; stencilZPass: number } }
  const meshes = (parts: string[]) => { const all: Masked[] = []; drawn(256, 1, { ...rigSpec(creatureFromSeed("t1")), body: "box", parts }).item.c.root.traverse((o) => { if ((o as unknown as Masked).isMesh) all.push(o as unknown as Masked); }); return all; };
  const { NotEqualStencilFunc, ReplaceStencilOp } = three as unknown as Record<string, number>, marked = meshes([part, hatName]).filter((m) => m.material.stencilWrite);
  const hat = marked.filter((m) => m.material.stencilZPass === ReplaceStencilOp), ears = marked.filter((m) => m.material.stencilFunc === NotEqualStencilFunc);
  expect(hat).toHaveLength(meshes([hatName]).length - meshes([]).length); // (every part of it, with its line)
  expect(ears.length).toBeGreaterThanOrEqual(4);
  expect(hat.length + ears.length).toBe(marked.length); // (nothing else: the head hides a hat's underside by depth)
  expect(new Set(marked.map((m) => m.material.stencilRef)).size).toBe(1);
  expect(Math.min(...ears.map((m) => m.renderOrder))).toBeGreaterThan(Math.max(...hat.map((m) => m.renderOrder)));
});

it("the shadow map is as fine on every stage, and a shadow is measured along the light it is drawn with", () => {
  for (const px of [256, 384, 768]) { // the page's stages: small faces, the microphone hero, the scene's tile
    const { key } = new Stage(px) as unknown as { key: { position: { toArray(): number[] }; shadow: { mapSize: { x: number; y: number } } } };
    expect([key.shadow.mapSize.x, key.shadow.mapSize.y]).toEqual([1024, 1024]);
    expect(key.position.toArray()).toEqual([...KEY_LIGHT]);
  }
});
