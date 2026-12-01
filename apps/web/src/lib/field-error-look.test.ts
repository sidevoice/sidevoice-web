import { afterEach, expect, test } from "vitest";
import { applyFieldErrorLook } from "@sidevoice/ui/primitives";
import { startFieldErrorLook } from "./field-error-look";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyFieldErrorLook(document.documentElement, "text");
});

const root = () => document.documentElement;

test("the page starts on the stored variant's field-error look, follows it, and an unknown value is today's", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "field-error-look": "alert" }));
  const stop = startFieldErrorLook();
  expect(root().getAttribute("data-sv-field-error")).toBe("alert");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "field-error-look": "loud" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-field-error")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "field-error-look": "alert" }));
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  expect(root().hasAttribute("data-sv-field-error")).toBe(false);
});

test("with nothing stored, a field's error is today's text: no attribute at all", () => {
  const stop = startFieldErrorLook();
  expect(root().hasAttribute("data-sv-field-error")).toBe(false);
  stop();
});

test("the stored variant can pick C, the hybrid look (V8b)", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "field-error-look": "hybrid" }));
  const stop = startFieldErrorLook();
  expect(root().getAttribute("data-sv-field-error")).toBe("hybrid");
  stop();
});
