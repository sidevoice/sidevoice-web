import { afterEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { CANDIDATE_EYES, CANDIDATE_SLOTS, creatureFromSeed } from "../creature/catalogue";
import { VARIANTS_KEY } from "../../../lib/variants";
import { colourName, coloursOf, groupsOf, isOn, optionsOf, pick, randomIn } from "./editor-options";

/* The preview's creature editor (sidevoice-web#643): behind its VARIANTS card, it offers every catalogue option with the
 * candidates marked, combines them into one choice, and draws that choice live with the app's own creature. The creature
 * host is mocked: what it is asked to draw is recorded. */

const drawn = vi.hoisted(() => ({ lives: [] as Record<string, unknown>[], faces: 0 }));
vi.mock("../creature/host", () => ({
  creaturesDrawable: () => true,
  onCreaturesChange: () => () => {},
  mountCreature: (opts: Record<string, unknown>) => { drawn.lives.push(opts); return { setMood() {}, setMoving() {}, dispose() {} }; },
  drawFace: () => { drawn.faces += 1; return () => {}; },
  faceBox: () => null,
}));

const { CreatureEditorEntry } = await import("./CreatureEditorEntry");

afterEach(() => { localStorage.clear(); drawn.lives.length = 0; drawn.faces = 0; });

test("every catalogue option is offered, the candidates marked, and picks combine (several on the face)", () => {
  expect(optionsOf("ears").filter((o) => o.candidate).map((o) => o.label)).toEqual(CANDIDATE_SLOTS.ears.map(([label]) => label));
  expect(optionsOf("eyes").filter((o) => o.candidate).map((o) => o.label)).toEqual(CANDIDATE_EYES.map(([label]) => label));
  expect(optionsOf("ears")[0]).toEqual({ label: "none", candidate: false });
  expect(coloursOf("color").some((c) => c.set === "brand")).toBe(true);
  const base = { ...creatureFromSeed("editor-test"), face: "none" };
  const cheeks = pick(base, "face", "rosy cheeks");
  const both = pick(cheeks, "face", "freckles");
  expect(both.face).toBe("rosy cheeks,freckles");
  expect(isOn(both, "face", "freckles")).toBe(true);
  expect(pick(both, "face", "rosy cheeks").face).toBe("freckles");
  expect(pick(both, "face", "none").face).toBe("none");
  expect(pick(pick(base, "ears", "bunny flop"), "eyes", "slit")).toMatchObject({ ears: "bunny flop", eyes: "slit" });
});

test("the paint-brush shows only with the card on; the editor draws the combined choice live", async () => {
  const seed = "machine|thread-1";
  const view = render(<CreatureEditorEntry seed={seed} />);
  expect(view.container.querySelector(".creature-editor-open")).toBeNull();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ creatureEditor: "on" }));
  act(() => { window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY })); });
  fireEvent.click(screen.getByRole("button", { name: "Edit this creature" }));
  // the editor is a lazy chunk: loaded when first opened
  fireEvent.click(await screen.findByRole("button", { name: /^bunny flop/ }, { timeout: 30000 }));
  fireEvent.click(screen.getByRole("button", { name: /^Eyes/ }));
  fireEvent.click(screen.getByRole("button", { name: /^slit/ }));
  fireEvent.click(screen.getByRole("radio", { name: "Speaking" }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const last = drawn.lives.at(-1)!;
  expect(last.choice).toMatchObject({ ears: "bunny flop", eyes: "slit", body: creatureFromSeed(seed).body });
  expect(last.sharp).toBe(true);
  expect(drawn.faces).toBeGreaterThan(5);
}, 60000);

test("it starts from the creature the stage shows (the cards' picks on it), swatches have colour names, tiles are drawn once under the editor's pool", async () => {
  const seed = "machine|thread-2";
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ creatureEditor: "on", creatureEars: "bunny" }));
  const view = render(<CreatureEditorEntry seed={seed} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit this creature" }));
  await screen.findByRole("button", { name: /^bunny flop/ }, { timeout: 30000 });
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(drawn.lives.at(-1)!.choice).toMatchObject({ ears: "bunny" });
  const before = drawn.faces;
  fireEvent.click(screen.getByRole("button", { name: /^bunny flop/ }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(drawn.faces).toBe(before);
  fireEvent.click(screen.getByRole("button", { name: /^Colours/ }));
  expect(screen.getAllByRole("button").some((b) => /^(pale |dark |muted )?(red|orange|yellow|green|teal|blue|violet|pink|rose|grey|white|black)[a-z ]* #[0-9a-f]{6}/i.test(b.getAttribute("aria-label") ?? ""))).toBe(true);
  expect(view.container).toBeTruthy();
  expect(colourName("#ff0000")).toBe("red");
}, 60000);

test("sections in groups, ears by family, undo and redo, a section drawn at random from what it offers", async () => {
  expect(groupsOf("ears").map((g) => g.id)).toEqual(["classic", "bunny", "families"]);
  expect(groupsOf("ears").find((g) => g.id === "bunny")!.options.map((o) => o.label)).toContain("bunny lop");
  expect(groupsOf("head").map((g) => g.id)).toEqual(["top", "hats"]);
  const base = creatureFromSeed("editor-random");
  for (let i = 0; i < 20; i++) expect(randomIn(base, "ears").ears).not.toBe(base.ears);
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ creatureEditor: "on" }));
  render(<CreatureEditorEntry seed="machine|thread-3" />);
  fireEvent.click(screen.getByRole("button", { name: "Edit this creature" }));
  fireEvent.click(await screen.findByRole("button", { name: /^fox/ }, { timeout: 30000 }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(drawn.lives.at(-1)!.choice).toMatchObject({ ears: "fox" });
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(drawn.lives.at(-1)!.choice).not.toMatchObject({ ears: "fox" });
  fireEvent.click(screen.getByRole("button", { name: "Redo" }));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(drawn.lives.at(-1)!.choice).toMatchObject({ ears: "fox" });
}, 60000);
