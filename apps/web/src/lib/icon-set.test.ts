import { afterEach, expect, test } from "vitest";
import { applyIconSet } from "@sidevoice/ui/icons";
import { startIconSet } from "./icon-set";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyIconSet(document.documentElement, "current");
});

const root = () => document.documentElement;

test("the page starts on the stored variants' icon set and line, follows them, and an unknown value is today's", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ icons: "hugeicons", "icon-line": "room" }));
  const stop = startIconSet();
  expect(root().getAttribute("data-sv-icons")).toBe("hugeicons");
  expect(root().getAttribute("data-sv-icon-line")).toBe("room");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ icons: "material" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-icons")).toBe(false);
  expect(root().hasAttribute("data-sv-icon-line")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ icons: "tabler" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-icons")).toBe(false);
});

test("with nothing stored, the page wears today's set: no attribute at all", () => {
  const stop = startIconSet();
  expect(root().hasAttribute("data-sv-icons")).toBe(false);
  expect(root().hasAttribute("data-sv-icon-line")).toBe(false);
  stop();
});
