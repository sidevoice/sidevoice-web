import { afterEach, expect, test } from "vitest";
import { CALLBARS, applyCallbar, callbarFor, startCallbar } from "./callbar";
import { SHELLS } from "./shell";
import { VARIANTS_KEY } from "./variants";

afterEach(() => {
  localStorage.removeItem(VARIANTS_KEY);
  applyCallbar(document.documentElement, "current");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the page starts on the stored variant's call bar, follows it, and an unknown value is today's", () => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ callbar: "dock" }));
  const stop = startCallbar();
  expect(root().getAttribute("data-sv-callbar")).toBe("dock");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ callbar: "stage" }));
  changed();
  expect(root().getAttribute("data-sv-callbar")).toBe("stage");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ callbar: "toolbar" }));
  changed();
  expect(root().hasAttribute("data-sv-callbar")).toBe(false);

  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ callbar: "pill" }));
  changed();
  expect(root().hasAttribute("data-sv-callbar")).toBe(false);
});

test("with nothing stored, the bar is today's: no attribute at all; today's is the first option", () => {
  const stop = startCallbar();
  expect(root().hasAttribute("data-sv-callbar")).toBe(false);
  expect(CALLBARS[0]).toBe("current");
  stop();
});

test("each option but today's is a scope of its own; today's takes it away", () => {
  const element = document.createElement("div");
  for (const look of CALLBARS.slice(1)) {
    applyCallbar(element, look);
    expect(element.getAttribute("data-sv-callbar")).toBe(look);
  }
  applyCallbar(element, "current");
  expect(element.hasAttribute("data-sv-callbar")).toBe(false);
});

test("a composition that brings a bar of its own (float-depth-stage: the stage) has it while the switch is on today's; a bar chosen wins", () => {
  for (const shell of SHELLS) expect(callbarFor("current", shell)).toBe(shell === "float-depth-stage" ? "stage" : "current");
  for (const look of CALLBARS.slice(1)) expect(callbarFor(look, "float-depth-stage")).toBe(look);

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "float-depth-stage" }));
  const stop = startCallbar();
  expect(root().getAttribute("data-sv-callbar")).toBe("stage");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "float-depth-stage", callbar: "dock" }));
  changed();
  expect(root().getAttribute("data-sv-callbar")).toBe("dock");

  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ shell: "float-depth", callbar: "current" }));
  changed();
  expect(root().hasAttribute("data-sv-callbar")).toBe(false);
  stop();
});
