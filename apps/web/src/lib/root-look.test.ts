import { afterEach, expect, test } from "vitest";
import { UNPAIRED_LOOKS, applyUnpairedLook, startUnpairedLook } from "./unpaired-look";
import { VARIANTS_KEY } from "./variants";

/* The open decision that changes what is drawn (V11; lib/root-look.ts): the page's root carries the option, the app sets it from its
 * variants store at start and follows it, and the default is no attribute at all. */

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyUnpairedLook(document.documentElement, "current");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("paired with nothing: the stored option on the root, followed; with nothing stored, today's join line, no attribute", () => {
  expect(UNPAIRED_LOOKS[0]).toBe("current");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "unpaired-look": "stage" }));
  const stop = startUnpairedLook();
  expect(root().getAttribute("data-sv-unpaired")).toBe("stage");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "unpaired-look": "alert" }));
  changed();
  expect(root().getAttribute("data-sv-unpaired")).toBe("alert");
  localStorage.removeItem(VARIANTS_KEY);
  changed();
  expect(root().hasAttribute("data-sv-unpaired")).toBe(false);
  stop();
});
