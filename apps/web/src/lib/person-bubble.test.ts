import { afterEach, expect, test } from "vitest";
import { VARIANTS_KEY } from "./variants";
import { applyPersonBubble, PERSON_BUBBLE_ATTRIBUTE, startPersonBubble } from "./person-bubble";

afterEach(() => { localStorage.clear(); document.documentElement.removeAttribute(PERSON_BUBBLE_ATTRIBUTE); });

test("white, the default, is no attribute; the other options name themselves", () => {
  const root = document.createElement("div");
  applyPersonBubble(root, "fill");
  expect(root.getAttribute(PERSON_BUBBLE_ATTRIBUTE)).toBe("fill");
  applyPersonBubble(root, "soft");
  expect(root.getAttribute(PERSON_BUBBLE_ATTRIBUTE)).toBe("soft");
  applyPersonBubble(root, "white");
  expect(root.hasAttribute(PERSON_BUBBLE_ATTRIBUTE)).toBe(false);
});

test("the page follows the variants store, and anything it does not know is white", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "person-bubble": "soft" }));
  const stop = startPersonBubble();
  expect(document.documentElement.getAttribute(PERSON_BUBBLE_ATTRIBUTE)).toBe("soft");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "person-bubble": "purple" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(document.documentElement.hasAttribute(PERSON_BUBBLE_ATTRIBUTE)).toBe(false);
  stop();
});
