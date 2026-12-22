import { expect, it, vi } from "vitest";

/* The drawing's measures (drawn.js): its line keeps one weight whatever the size of the part or of the picture, with a floor for
 * small pictures, and crosses no ear's root; and the light's one shape is cut from a shadow map as fine on every stage. The real Stage runs here, with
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

import { Stage } from "./rig.js";
import { creatureFromSeed, rigSpec } from "./catalogue";
import { KEY_LIGHT } from "./extent";
import "./accessories.js";
import "./acts.js";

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

it("the shadow map is as fine on every stage, and a shadow is measured along the light it is drawn with", () => {
  for (const px of [256, 384, 768]) { // the page's stages: small faces, the microphone hero, the scene's tile
    const { key } = new Stage(px) as unknown as { key: { position: { toArray(): number[] }; shadow: { mapSize: { x: number; y: number } } } };
    expect([key.shadow.mapSize.x, key.shadow.mapSize.y]).toEqual([1024, 1024]);
    expect(key.position.toArray()).toEqual([...KEY_LIGHT]);
  }
});
