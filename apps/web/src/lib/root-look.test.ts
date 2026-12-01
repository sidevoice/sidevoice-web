import { afterEach, expect, test } from "vitest";
import { MIC_SILENT_LOOKS, applyMicSilentLook, startMicSilentLook } from "./mic-silent-look";
import { UNPAIRED_LOOKS, applyUnpairedLook, startUnpairedLook } from "./unpaired-look";
import { VARIANTS_KEY } from "./variants";

/* The two open decisions that change what is drawn (V10, V11; lib/root-look.ts): the page's root carries the option, the app sets it
 * from its variants store at start and follows it, and the default is no attribute at all. */

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyMicSilentLook(document.documentElement, "alert");
  applyUnpairedLook(document.documentElement, "current");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the silent microphone: the stored option on the root, followed; an unknown value is today's notice, which is no attribute", () => {
  expect(MIC_SILENT_LOOKS[0]).toBe("alert");
  const stop = startMicSilentLook();
  expect(root().hasAttribute("data-sv-mic-silent")).toBe(false);
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-look": "button" }));
  changed();
  expect(root().getAttribute("data-sv-mic-silent")).toBe("button");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-look": "toast" }));
  changed();
  expect(root().hasAttribute("data-sv-mic-silent")).toBe(false);
  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-look": "button" }));
  changed();
  expect(root().hasAttribute("data-sv-mic-silent")).toBe(false);
});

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
