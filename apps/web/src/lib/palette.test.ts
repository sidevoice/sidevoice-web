import { afterEach, expect, test } from "vitest";
import { applyPalette, startPalette } from "./palette";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyPalette(document.documentElement, "berenjena");
});

const root = () => document.documentElement;

test("berenjena and noche are no attribute at all; the others are theirs", () => {
  applyPalette(root(), "petrol-full", "umber");
  expect(root().getAttribute("data-sv-palette")).toBe("petrol-full");
  expect(root().getAttribute("data-sv-mustard-text")).toBe("umber");
  applyPalette(root(), "berenjena");
  expect(root().hasAttribute("data-sv-palette")).toBe(false);
  expect(root().hasAttribute("data-sv-mustard-text")).toBe(false);
});

test("the page starts on the stored variants, follows them as they change, and an unknown value is berenjena", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ palette: "mustard-full", mustardText: "ink" }));
  const stop = startPalette();
  expect(root().getAttribute("data-sv-palette")).toBe("mustard-full");
  expect(root().getAttribute("data-sv-mustard-text")).toBe("ink");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ palette: "teal" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-palette")).toBe(false);
  expect(root().hasAttribute("data-sv-mustard-text")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ palette: "petrol" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-palette")).toBe(false);
});

test("with nothing stored, the page wears berenjena", () => {
  const stop = startPalette();
  expect(root().hasAttribute("data-sv-palette")).toBe(false);
  stop();
});
