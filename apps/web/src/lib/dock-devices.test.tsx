import { afterEach, expect, test } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { DOCK_DEVICES, DockDevicesScope, applyDockDevices, startDockDevices, useDockDevices } from "./dock-devices";
import { CallbarScope, applyCallbar } from "./callbar";
import { VARIANTS_KEY } from "./variants";

/* The open decision on the dock's devices trigger (lib/dock-devices.ts): the page's root carries the option, the app sets it from
 * its variants store and follows it, today's is no attribute; the room's bar draws it only where the bar is the dock. */

afterEach(() => {
  cleanup();
  localStorage.removeItem(VARIANTS_KEY);
  applyDockDevices(document.documentElement, "current");
  applyCallbar(document.documentElement, "current");
});

const root = () => document.documentElement;
const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));

test("the stored option on the root, followed; with nothing stored or an unknown one, today's: no attribute", () => {
  expect(DOCK_DEVICES[0]).toBe("current");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "dock-devices": "badge" }));
  const stop = startDockDevices();
  expect(root().getAttribute("data-sv-dock-devices")).toBe("badge");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "dock-devices": "menu" }));
  changed();
  expect(root().getAttribute("data-sv-dock-devices")).toBe("menu");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "dock-devices": "huge" }));
  changed();
  expect(root().hasAttribute("data-sv-dock-devices")).toBe(false);
  stop();
});

function Shown() {
  return <output>{useDockDevices()}</output>;
}
const shown = () => document.querySelector("output")!.textContent;

/** Sets the root's attribute and lets its observer tell the components (a microtask). */
const set = async (change: () => void) => { await act(async () => { change(); }); };

test("the bar draws the option only where it is the dock; every other bar keeps today's trigger; a Scope wins over the root", async () => {
  render(<Shown />);
  await set(() => applyDockDevices(root(), "caret"));
  expect(shown()).toBe("current");
  await set(() => applyCallbar(root(), "dock"));
  expect(shown()).toBe("caret");
  await set(() => applyCallbar(root(), "dock-square"));
  expect(shown()).toBe("current");
  await set(() => applyCallbar(root(), "pill"));
  expect(shown()).toBe("current");
  cleanup();
  // A catalogue frame: the dock and an option of its own, whatever the root says.
  render(<CallbarScope look="dock"><DockDevicesScope look="caret-end"><Shown /></DockDevicesScope></CallbarScope>);
  expect(shown()).toBe("caret-end");
});
