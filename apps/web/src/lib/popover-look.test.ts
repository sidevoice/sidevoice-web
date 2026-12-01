import { afterEach, expect, test } from "vitest";
import { applyPopoverLook } from "@sidevoice/ui/primitives";
import { startPopoverLook } from "./popover-look";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyPopoverLook(document.documentElement, "plain");
});

const root = () => document.documentElement;

test("plain, the default, is no attribute; the other looks name themselves", () => {
  const part = document.createElement("div");
  applyPopoverLook(part, "edge");
  expect(part.getAttribute("data-sv-popover")).toBe("edge");
  applyPopoverLook(part, "tint");
  expect(part.getAttribute("data-sv-popover")).toBe("tint");
  applyPopoverLook(part, "plain");
  expect(part.hasAttribute("data-sv-popover")).toBe(false);
});

test("the page starts on the stored variant's popover look, follows it, and an unknown value is today's", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "popover-look": "edge" }));
  const stop = startPopoverLook();
  expect(root().getAttribute("data-sv-popover")).toBe("edge");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "popover-look": "tint" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().getAttribute("data-sv-popover")).toBe("tint");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "popover-look": "loud" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-popover")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "popover-look": "edge" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-popover")).toBe(false);
});

test("with nothing stored, a popover is today's plain surface: no attribute at all", () => {
  const stop = startPopoverLook();
  expect(root().hasAttribute("data-sv-popover")).toBe(false);
  stop();
});
