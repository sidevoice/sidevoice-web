import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { stillAvatar } from "../avatar/avatar-state";
import { SCENE_GROUND } from "../avatar/scene/stage-paint";
import { StageFigure, stageGlow } from "./StageFigure";

/* The agent framed on the stage (StageFigure): the light its state casts, anchored at its feet, and none while the poster stands
 * in for it. The creature host and the scene's painter are stand-ins: the test's DOM has neither WebGL nor a 2D canvas. */

vi.mock("../avatar/creature-loader", () => {
  const fake = { posterPortrait: () => null, creaturesDrawable: () => true, onCreaturesChange: () => () => {} };
  const loading = { host: null, failed: false };
  return { creatureHostNow: () => loading, watchCreatureHost: () => () => {}, loadCreatureHost: () => Promise.resolve(fake) };
});
vi.mock("../avatar/scene/stage-paint", async (original) => ({
  ...(await original<typeof import("../avatar/scene/stage-paint")>()),
  StagePainter: class { set() {} dispose() {} },
}));

test("each state casts its own light, the creature's own at rest, none offline", () => {
  expect(stageGlow("speaking")).toBe("speaking");
  expect(stageGlow("listening")).toBe("listening");
  expect(stageGlow("working")).toBe("working");
  expect(stageGlow("idle")).toBe("rest");
  expect(stageGlow("present")).toBe("rest");
  expect(stageGlow("offline")).toBeUndefined();
});

test("the light stands between the scene and the creature, at the feet the framing reports (the scene's ground until then)", () => {
  const view = render(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("speaking")} ground={0.72} />);
  const canvas = view.container.querySelector<HTMLElement>(".stage-canvas")!;
  expect(canvas).toHaveAttribute("data-glow", "speaking");
  const scene = canvas.querySelector<HTMLElement>(".stage-scene")!;
  expect([...scene.children].map((child) => child.className.split(" ")[0])).toEqual(["stage-backdrop", "stage-light", "sv-avatar"]);
  const light = scene.querySelector(".stage-light")!;
  expect(light).toHaveAttribute("aria-hidden", "true");
  // One still light per state, crossfaded by the canvas's data-glow (call-view.css).
  expect([...light.children].map((child) => child.getAttribute("data-light"))).toEqual(["rest", "speaking", "listening", "working"]);
  expect(scene.style.getPropertyValue("--feet")).toBe("0.72");
  view.rerender(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("idle")} />);
  expect(canvas).toHaveAttribute("data-glow", "rest");
  expect(scene.style.getPropertyValue("--feet")).toBe(String(SCENE_GROUND));
});

test("offline, the poster hangs in the creature's place and there is no light", () => {
  const poster = { words: { title: "WANTED", status: "Unreachable", fine: ["a", "b", "c"] as [string, string, string] }, language: "en" };
  const view = render(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("offline")} ground={0.6} poster={poster} />);
  expect(view.container.querySelector(".stage-canvas")).not.toHaveAttribute("data-glow");
  expect(view.container.querySelector(".stage-backdrop")).toHaveAttribute("data-poster");
  // Offline the scene keeps its own ground: the framing's feet are the creature's, which is not drawn.
  expect(view.container.querySelector<HTMLElement>(".stage-scene")!.style.getPropertyValue("--feet")).toBe(String(SCENE_GROUND));
});
