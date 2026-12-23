import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { stillAvatar } from "../avatar/avatar-state";
import { SCENE_GROUND } from "../avatar/StageScene";
import { StageFigure, stageGlow } from "./StageFigure";

/* The agent framed on the stage (StageFigure): the light its state casts, anchored at its feet, and none while the poster stands
 * in for it. The creature host is a stand-in: the test's DOM has no WebGL. */

vi.mock("../avatar/creature-loader", () => {
  const fake = { posterPortrait: () => null, creaturesDrawable: () => true, onCreaturesChange: () => () => {} };
  const loading = { host: null, failed: false };
  return { creatureHostNow: () => loading, watchCreatureHost: () => () => {}, loadCreatureHost: () => Promise.resolve(fake) };
});
test("each state casts its own light, the creature's own at rest, none offline", () => {
  expect(stageGlow("speaking")).toBe("speaking");
  expect(stageGlow("listening")).toBe("listening");
  expect(stageGlow("working")).toBe("working");
  expect(stageGlow("idle")).toBe("rest");
  expect(stageGlow("present")).toBe("rest");
  expect(stageGlow("offline")).toBeUndefined();
});

test("nothing stands behind the creature but its light, at the feet the framing reports (the frame's ground until then)", () => {
  const view = render(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("speaking")} ground={0.72} />);
  const canvas = view.container.querySelector<HTMLElement>(".stage-canvas")!;
  expect(canvas).toHaveAttribute("data-glow", "speaking");
  const scene = canvas.querySelector<HTMLElement>(".stage-scene")!;
  expect([...scene.children].map((child) => child.className.split(" ")[0])).toEqual(["stage-light", "sv-avatar"]);
  const light = scene.querySelector(".stage-light")!;
  expect(light).toHaveAttribute("aria-hidden", "true");
  // One still light per state, crossfaded by the canvas's data-glow (call-view.css).
  expect([...light.children].map((child) => child.getAttribute("data-light"))).toEqual(["rest", "speaking", "listening", "working"]);
  expect(scene.style.getPropertyValue("--feet")).toBe("0.72");
  view.rerender(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("idle")} />);
  expect(canvas).toHaveAttribute("data-glow", "rest");
  expect(scene.style.getPropertyValue("--feet")).toBe(String(SCENE_GROUND));
});

test("offline, the poster stands in the creature's place and there is no light", () => {
  const poster = { words: { title: "WANTED", status: "Unreachable", fine: ["a", "b", "c"] as [string, string, string] }, language: "en" };
  const view = render(<StageFigure seed="fp-nuc|t-web" state={stillAvatar("offline")} ground={0.6} poster={poster} />);
  expect(view.container.querySelector(".stage-canvas")).not.toHaveAttribute("data-glow");
  expect(view.container.querySelector(".stage-wanted .wanted")).toHaveTextContent("WANTED");
  // Offline the frame keeps its own ground: the framing's feet are the creature's, which is not drawn.
  expect(view.container.querySelector<HTMLElement>(".stage-scene")!.style.getPropertyValue("--feet")).toBe(String(SCENE_GROUND));
});
