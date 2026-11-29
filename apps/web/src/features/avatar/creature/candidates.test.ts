import { expect, test, vi } from "vitest";

/* VARIANTS (sidevoice-web#643): the candidate ears, eye types, accessories and colours a creature can wear, which no
 * conversation rolls. The rig runs here as in the page, with a renderer that draws nothing (the test's DOM has no WebGL). */

vi.mock("three", async (importOriginal) => {
  const three = await importOriginal<Record<string, unknown>>();
  class WebGLRenderer {
    domElement = document.createElement("canvas");
    shadowMap = { enabled: false, type: 0, autoUpdate: true };
    setPixelRatio() {}
    setSize() {}
  }
  return { ...three, WebGLRenderer };
});
const blank = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === "data" ? new Uint8ClampedArray(4) : key === "width" ? 0 : key === Symbol.toPrimitive ? () => 0 : blank()), set: () => true, apply: () => blank() });
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => blank()) as never);

import { ACCESSORY_BUILDERS, EYE_STYLES } from "./accessories.js";
import { Stage, STATES3D } from "./rig.js";
import {
  CANDIDATE_COLOURS, CANDIDATE_EYES, CANDIDATE_SLOTS, IRIS, PAL, creatureFromSeed, harmonyAccent, partsOf, rigSpec, withCandidates,
  type CreatureChoice, type SlotKey,
} from "./catalogue";

const plain: CreatureChoice = { body: "egg", color: "#6cc4a4", accent: "#e8826a", iris: "#7a56c0", eyes: "normal", ears: "none", head: "none", face: "none", eyewear: "none" };
const slots = Object.keys(CANDIDATE_SLOTS) as SlotKey[];

test("every candidate part and eye style is registered, marked a candidate, in its slot", () => {
  for (const key of slots) for (const [label, parts] of CANDIDATE_SLOTS[key]) for (const part of parts) {
    const reg = ACCESSORY_BUILDERS[part] as { slot: string; label: string; candidate?: boolean } | undefined;
    expect(reg, part).toMatchObject({ slot: key, label, candidate: true });
  }
  for (const [, style] of CANDIDATE_EYES) if (style) expect((EYE_STYLES[style] as { candidate?: boolean }).candidate, style).toBe(true);
});

test("a choice takes each candidate by its label, combined with the rest", () => {
  for (const key of slots) for (const [label, parts] of CANDIDATE_SLOTS[key]) expect(partsOf({ ...plain, [key]: label })).toEqual(parts);
  expect(partsOf({ ...plain, ears: "bunny fold", head: "headset", face: "scarf,freckles", eyewear: "sunglasses" })).toEqual(["bunny-fold", "headset", "scarf", "freckles", "sunglasses"]);
  for (const [label, style, over] of CANDIDATE_EYES) expect(rigSpec({ ...plain, eyes: label })).toMatchObject({ eyeStyle: style, ...over });
  expect(rigSpec(plain)).not.toHaveProperty("lidRest");
});

test("no conversation rolls a candidate: every one keeps today's creature", () => {
  const labels = new Set(slots.flatMap((key) => CANDIDATE_SLOTS[key].map(([label]) => label)));
  const eyes = new Set(CANDIDATE_EYES.map(([label]) => label)), colours = new Set(Object.values(CANDIDATE_COLOURS).flatMap((c) => c.body));
  for (let i = 0; i < 3000; i += 1) {
    const c = creatureFromSeed("candidates-" + i);
    for (const key of slots) for (const v of c[key].split(",")) expect(labels.has(v)).toBe(false);
    expect(eyes.has(c.eyes)).toBe(false);
    if (colours.has(c.color)) expect(PAL as readonly string[]).toContain(c.color);
  }
});

test("the picks put an ear, eye type, accessory in its slot and a colour of a set on a creature; none leaves it as rolled", () => {
  expect(withCandidates(plain, {}, "a")).toEqual(plain);
  expect(withCandidates(plain, { ears: "bunny flop", eyes: "gem", accessory: "bow tie" }, "a")).toMatchObject({ ears: "bunny flop", eyes: "gem", face: "bow tie" });
  expect(withCandidates(plain, { accessory: "sunglasses" }, "a").eyewear).toBe("sunglasses");
  for (const [name, set] of Object.entries(CANDIDATE_COLOURS)) {
    const c = withCandidates(plain, { colours: name }, "seed-" + name);
    expect(set.body).toContain(c.color);
    expect(set.iris).toContain(c.iris);
    expect(c.accent).not.toBe(c.color);
    expect(withCandidates(plain, { colours: name }, "seed-" + name)).toEqual(c); // the same seed, the same colour
  }
  expect(IRIS.length).toBeGreaterThan(0); expect(typeof harmonyAccent).toBe("function");
});

test("the rig builds and poses each candidate on several bodies without throwing; the ears answer the body's motion", () => {
  type Built = { c: { root: { traverse(f: (o: { isMesh?: boolean }) => void): void }; swings?: unknown[] } };
  const stage = new Stage("paint", 256) as unknown as Stage & { add(spec: object, canvas: HTMLCanvasElement, opts: object): Built };
  const meshes = (b: Built) => { let n = 0; b.c.root.traverse((o) => { if (o.isMesh) n += 1; }); return n; };
  for (const body of ["round", "slime"]) {
    const base = meshes(stage.add(rigSpec({ ...plain, body }), document.createElement("canvas"), { turn: 0, off: 0 }));
    const wear: Partial<CreatureChoice>[] = [
      ...slots.flatMap((key) => CANDIDATE_SLOTS[key].map(([label]) => ({ [key]: label }))),
      ...CANDIDATE_EYES.map(([label]) => ({ eyes: label })),
    ];
    for (const w of wear) {
      const item = stage.add(rigSpec({ ...plain, body, ...w }, { state: "speaking" }), document.createElement("canvas"), { turn: 0, off: 0 });
      if (!w.eyes) expect(meshes(item), `${body} ${JSON.stringify(w)}`).toBeGreaterThan(base);
      for (const t of [0, 0.4, 1.3]) expect(() => stage.pose(item as never, t, 0.7, false)).not.toThrow();
      if (w.ears) expect(item.c.swings?.length, w.ears).toBe(1);
    }
  }
  expect(STATES3D.speaking(0, 1)).toBeTruthy();
}, 90_000);
