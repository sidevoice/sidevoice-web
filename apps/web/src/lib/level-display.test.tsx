import { afterEach, expect, test } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { LEVEL_DISPLAYS, LevelDisplayScope, applyLevelDisplay, startLevelDisplay, turnFollowsVoice, useLevelDisplay } from "./level-display";
import { VARIANTS_KEY } from "./variants";

/* The open decision on where the microphone's level shows (lib/level-display.ts): the page's root carries the option, the app sets
 * it from its variants store and follows it, today's is no attribute; the room's bar and the turn bubble draw it. */

afterEach(() => {
  cleanup();
  localStorage.removeItem(VARIANTS_KEY);
  applyLevelDisplay(document.documentElement, "current");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the stored option on the root, followed; with nothing stored or an unknown one, today's: no attribute", () => {
  expect(LEVEL_DISPLAYS).toEqual(["current", "disc", "bars", "turn"]);
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "level-display": "bars" }));
  const stop = startLevelDisplay();
  expect(root().getAttribute("data-sv-level-display")).toBe("bars");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "level-display": "turn" }));
  changed();
  expect(root().getAttribute("data-sv-level-display")).toBe("turn");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "level-display": "everywhere" }));
  changed();
  expect(root().hasAttribute("data-sv-level-display")).toBe(false);
  stop();
});

function Shown() {
  return <output>{useLevelDisplay()}</output>;
}
const shown = () => document.querySelector("output")!.textContent;

test("what draws reads the root's option live; a Scope wins over the root", async () => {
  render(<Shown />);
  expect(shown()).toBe("current");
  await act(async () => { applyLevelDisplay(root(), "disc"); });
  expect(shown()).toBe("disc");
  cleanup();
  render(<LevelDisplayScope look="turn"><Shown /></LevelDisplayScope>);
  expect(shown()).toBe("turn");
});

test("the turn bubble follows the voice today and where it alone shows the level, never where the bar shows it", () => {
  expect(LEVEL_DISPLAYS.filter(turnFollowsVoice)).toEqual(["current", "turn"]);
});
