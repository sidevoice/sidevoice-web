import { afterEach, expect, test } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { CAPTIONS_CHOICES, CAPTIONS_LOOKS, CaptionsChoiceScope, CaptionsLookScope, applyCaptionsChoice, applyCaptionsLook, footCards, namesSpeaker, replyLines,
  startCaptionsChoice, startCaptionsLook, useCaptionsChoice, useCaptionsLook } from "./captions-look";
import { VARIANTS_KEY } from "./variants";

/* The two open decisions on captions (lib/captions-look.ts): the page's root carries each option, the app sets it from its variants
 * store and follows it, today's is no attribute; a Scope draws a frame in an option of its own. */

afterEach(() => {
  cleanup();
  localStorage.removeItem(VARIANTS_KEY);
  applyCaptionsLook(document.documentElement, "current");
  applyCaptionsChoice(document.documentElement, "toggle");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the stored options on the root, followed; with nothing stored or an unknown one, today's: no attribute", () => {
  expect(CAPTIONS_LOOKS[0]).toBe("current");
  expect(CAPTIONS_CHOICES[0]).toBe("toggle");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "captions-look": "karaoke", "captions-choice": "menu" }));
  const stops = [startCaptionsLook(), startCaptionsChoice()];
  expect(root().getAttribute("data-sv-captions")).toBe("karaoke");
  expect(root().getAttribute("data-sv-captions-choice")).toBe("menu");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "captions-look": "bubble", "captions-choice": "settings" }));
  changed();
  expect(root().getAttribute("data-sv-captions")).toBe("bubble");
  expect(root().getAttribute("data-sv-captions-choice")).toBe("settings");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "captions-look": "huge", "captions-choice": "toggle" }));
  changed();
  expect(root().hasAttribute("data-sv-captions")).toBe(false);
  expect(root().hasAttribute("data-sv-captions-choice")).toBe(false);
  for (const stop of stops) stop();
});

function Shown() {
  return <output>{useCaptionsLook()} {useCaptionsChoice()}</output>;
}
const shown = () => document.querySelector("output")!.textContent;
const set = async (change: () => void) => { await act(async () => { change(); }); };

test("what draws follows the root live; a Scope wins over it", async () => {
  render(<Shown />);
  expect(shown()).toBe("current toggle");
  await set(() => { applyCaptionsLook(root(), "split"); applyCaptionsChoice(root(), "menu"); });
  expect(shown()).toBe("split menu");
  cleanup();
  render(<CaptionsLookScope look="minimal"><CaptionsChoiceScope look="settings"><Shown /></CaptionsChoiceScope></CaptionsLookScope>);
  expect(shown()).toBe("minimal settings");
});

test("how many lines each look pages and how, and which names the speaker", () => {
  expect(CAPTIONS_LOOKS.map((look) => [look, replyLines(look).lines, replyLines(look).turn, namesSpeaker(look)])).toEqual([
    ["current", 3, "page", false], ["lower-third", 2, "page", true], ["split", 3, "page", false],
    ["karaoke", 2, "trail", false], ["minimal", 2, "page", false], ["bubble", 3, "page", false],
  ]);
});

test("which cards each look stands at the stage's foot (kept still while the creature eases, held until it is clear of them)", () => {
  expect(CAPTIONS_LOOKS.map((look) => [look, [...footCards(look)].sort()])).toEqual([
    ["current", []], ["lower-third", ["agent", "pill", "sent"]], ["split", ["pill", "sent"]],
    ["karaoke", []], ["minimal", ["agent", "pill", "sent"]], ["bubble", ["pill", "sent"]],
  ]);
});
