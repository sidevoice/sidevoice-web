import { afterEach, expect, test } from "vitest";
import { SHELLS, applyShell, startShell } from "./shell";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyShell(document.documentElement, "current");
});

const root = () => document.documentElement;

test("the page starts on the stored variant's composition, follows it, and an unknown value is today's", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "canvas" }));
  const stop = startShell();
  expect(root().getAttribute("data-sv-shell")).toBe("canvas");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "float" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().getAttribute("data-sv-shell")).toBe("float");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "cards" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-shell")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "panes" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-shell")).toBe(false);
});

test("with nothing stored, the room is today's: no attribute at all; today's is the first option", () => {
  const stop = startShell();
  expect(root().hasAttribute("data-sv-shell")).toBe(false);
  expect(SHELLS[0]).toBe("current");
  stop();
});

test("each option but today's is a scope of its own; today's takes it away", () => {
  const element = document.createElement("div");
  for (const shell of SHELLS.slice(1)) {
    applyShell(element, shell);
    expect(element.getAttribute("data-sv-shell")).toBe(shell);
  }
  applyShell(element, "current");
  expect(element.hasAttribute("data-sv-shell")).toBe(false);
});
