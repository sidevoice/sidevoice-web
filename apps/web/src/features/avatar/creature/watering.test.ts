import { expect, it, vi } from "vitest";

/* The water of the watering (acts.js, rest-water): it falls from the can's rose into the pot, and is the same at each moment however
 * the clock got there. The renderer draws nothing (the test's DOM has no WebGL). */

vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<Record<string, unknown>>();
  class WebGLRenderer {
    domElement = document.createElement("canvas");
    shadowMap = { enabled: false, type: 0, autoUpdate: true };
    setPixelRatio() {}
    setSize() {}
    render() {}
    clearDepth() {}
  }
  return { ...three, WebGLRenderer };
});
const blank = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === "data" ? new Uint8ClampedArray(4) : key === "width" ? 0 : key === Symbol.toPrimitive ? () => 0 : blank()), set: () => true, apply: () => blank() });
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => blank()) as never);

import "./accessories.js";
import "./acts.js";
import { ACTS, Stage } from "./rig.js";
import { creatureFromSeed, rigSpec } from "./catalogue";

interface Part { visible: boolean; isGroup?: boolean; position: { x: number; y: number; z: number } }
interface Kit { groups: Array<{ children: Part[]; position: { y: number } }> }

function watering(opts = {}) {
  const stage = new Stage(64, "", { fixed: true });
  const item = stage.add({ ...rigSpec(creatureFromSeed("a")) }, document.createElement("canvas"), { fit: true, zoom: 1.5, lookY: 0.2, off: 0 }) as unknown as { c: { actKit(): Kit } };
  const kit = item.c.actKit(), act = (ACTS as unknown as Record<string, { build(K: Kit, o: object): { frame(a: { k: number }): unknown } }>)["rest-water"]!.build(kit, opts);
  const ground = kit.groups[0]!.position.y, drops = kit.groups[1]!.children.filter((part) => part.isGroup);
  return (k: number) => { act.frame({ k }); return drops.map((d) => (d.visible ? { x: d.position.x, y: d.position.y - ground, z: d.position.z } : null)); };
}
const TICK = 1 / 120;

it("each drop starts at the rose, falls faster and faster, and ends in the soil", () => {
  const at = watering();
  let before = at(0), landed = 0;
  const speeds = before.map(() => 0);
  for (let k = TICK; k < 5.5; k += TICK) {
    const now = at(k);
    now.forEach((drop, i) => {
      const last = before[i];
      if (drop && !last) { expect(drop.y).toBeGreaterThan(0.7); speeds[i] = 0; }
      if (drop && last) { const speed = last.y - drop.y; expect(speed).toBeGreaterThan(speeds[i]!); speeds[i] = speed; }
      if (!drop && last) { expect(last.y).toBeLessThan(0.32); landed++; }
    });
    before = now;
  }
  expect(landed).toBeGreaterThan(12);
});

it("there is water only while the can is tipped, for as long as it is told to pour", () => {
  for (const pours of [2.7, 4.8]) {
    const at = watering({ pours }), wet = (k: number) => at(k).some(Boolean);
    expect([0, 0.6, 1.5, pours, pours + 1.1].map(wet)).toEqual([false, false, true, true, false]);
  }
});

it("a moment is the same whatever was drawn before it", () => {
  const at = watering(), first = at(2);
  at(3.3); at(0.1);
  expect(at(2)).toEqual(first);
});
