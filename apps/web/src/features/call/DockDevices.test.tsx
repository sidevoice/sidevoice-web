import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import type { SidevoiceActions } from "../../state/room-types";
import { CallToolbar, CardCallBar } from "./CallToolbar";
import { DOCK_DEVICES, applyDockDevices, type DockDevices } from "../../lib/dock-devices";
import { applyCallbar } from "../../lib/callbar";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The dock's devices trigger (an open decision, lib/dock-devices.ts): what each option draws in the room's bar — where the button
 * is, in what order its stop comes, the microphone's pill saying which option it holds (the CSS's: test/dock-devices-css.test.cjs)
 * and the level's disc — and that the panel opens from wherever the option puts it, by name, from the keyboard too. */

afterEach(() => {
  cleanup();
  applyDockDevices(document.documentElement, "current");
  applyCallbar(document.documentElement, "current");
  delete window.sidevoiceActions;
});

const DEVICES = { inputs: [{ id: "mic-a", label: "Built-in" }], outputs: [{ id: "out-a", label: "Speakers" }], input: "mic-a", output: null, outputSelectable: true };
const IN_CALL = { ws: {}, sessionId: "s", micEnabled: true, callNode: "fp-nuc", audioDevices: DEVICES,
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" } };

function bar(look: DockDevices, callbar: "dock" | "pill" = "dock", card = false) {
  window.sidevoiceActions = { setAudioDevices: vi.fn(async () => undefined), refreshAudioDevices: vi.fn(async () => undefined) } as unknown as SidevoiceActions;
  applyCallbar(document.documentElement, callbar);
  applyDockDevices(document.documentElement, look);
  const store = createRoomStore();
  act(() => store.patch(IN_CALL as never));
  render(<RoomProvider store={store} runtime={false}>{card ? <CardCallBar /> : <CallToolbar />}</RoomProvider>);
}

const pill = () => document.getElementById("mic-control")!;
/** The devices' button by the microphone (not ⋮'s item of the same name). */
const trigger = () => pill().querySelector<HTMLButtonElement>("button.audio-devices-toggle");
/** The pill's stops, in the order Tab reaches them. */
const stops = () => [...pill().querySelectorAll("button")].map((button) => button.id || button.className);

test("today's: the 44px button at the microphone's start, the level's bars in it; the pill says nothing and holds no disc", () => {
  bar("current");
  expect(pill()).not.toHaveAttribute("data-devices");
  expect(pill().querySelector(".mic-level-disc")).toBeNull();
  expect(stops()).toEqual(["audio-devices-toggle", "mute"]);
  expect(trigger()!.querySelector(".mic-wave")).not.toBeNull();
});

test("each option in the dock: the pill says which, holds the level's disc unseen, and the button keeps its name and its place in the order seen", () => {
  for (const look of DOCK_DEVICES.slice(1)) {
    bar(look);
    expect(pill()).toHaveAttribute("data-devices", look);
    expect(pill().querySelector(".mic-level-disc")).toHaveAttribute("aria-hidden", "true");
    // Still the meter a screen reader reads, whatever is drawn.
    expect(screen.getByRole("meter", { name: "Microphone level" })).toBeInTheDocument();
    if (look === "menu") expect(trigger()).toBeNull();
    else expect(trigger()).toHaveAttribute("aria-expanded", "false");
    if (look !== "menu") expect(trigger()).toHaveAccessibleName("Microphone and speaker");
    expect(stops()).toEqual(look === "menu" ? ["mute"] : look === "caret-end" ? ["mute", "audio-devices-toggle"] : ["audio-devices-toggle", "mute"]);
    cleanup();
  }
});

test("every other bar and the floating card keep today's trigger, whatever the option", () => {
  bar("caret-end", "pill");
  expect(pill()).not.toHaveAttribute("data-devices");
  expect(stops()).toEqual(["audio-devices-toggle", "mute"]);
  cleanup();
  bar("menu", "dock", true);
  expect(pill()).not.toHaveAttribute("data-devices");
  expect(trigger()).not.toBeNull();
});

test("a caret or a badge opens the same panel: a click, ArrowUp from the keyboard", () => {
  for (const look of ["caret", "badge", "caret-end"] as const) {
    bar(look);
    fireEvent.click(trigger()!);
    expect(screen.getByRole("dialog", { name: "Microphone and speaker" })).toBe(document.getElementById("audio-devices"));
    expect(document.getElementById("audio-input")).not.toBeNull();
    fireEvent.click(trigger()!);
    expect(document.getElementById("audio-devices")).toBeNull();
    fireEvent.keyDown(trigger()!, { key: "ArrowUp" });
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    cleanup();
  }
});

test("in ⋮: its first item opens the panel beside ⋮ as the menu closes; Escape closes it and focus goes back to ⋮", async () => {
  vi.useFakeTimers();
  try {
    bar("menu");
    const menu = document.getElementById("call-menu") as HTMLDetailsElement;
    const items = [...menu.querySelectorAll(".call-menu-panel button")];
    expect(items.map((item) => item.id)).toEqual(["devices-open", "stats-open"]);
    const item = screen.getByRole("button", { name: "Microphone and speaker" });
    expect(item).toHaveAttribute("aria-haspopup", "dialog");
    menu.open = true;
    act(() => item.click());
    expect(menu.open).toBe(false);
    const panel = screen.getByRole("dialog", { name: "Microphone and speaker" });
    expect(panel.querySelector("#audio-input")).not.toBeNull();
    expect(panel.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Microphone and speaker" })).toBeNull();
    act(() => { vi.runAllTimers(); });
    expect(document.activeElement).toBe(menu.querySelector("summary"));
  } finally {
    vi.useRealTimers();
  }
});

/** A box where the page would draw it (jsdom draws nothing). */
const rect = (left: number, top: number, width: number, height: number) => DOMRect.fromRect({ x: left, y: top, width, height });

test("where the button is not the pill's start (a badge, a caret after the microphone), the panel stands beside the whole pill: its start on the pill's", async () => {
  for (const [look, at] of [["badge", rect(95, 543, 24, 24)], ["caret-end", rect(148, 500, 24, 48)], ["caret", rect(100, 500, 24, 48)]] as const) {
    bar(look);
    pill().getBoundingClientRect = () => rect(100, 500, look === "badge" ? 48 : 72, 48);
    trigger()!.getBoundingClientRect = () => at;
    fireEvent.click(trigger()!);
    // The panel is placed once its anchor is measured (a promise).
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const placed = document.getElementById("audio-devices")!.closest<HTMLElement>("[data-radix-popper-content-wrapper]")!;
    expect(placed.style.transform, look).toMatch(/^translate\(100px, /);
    cleanup();
  }
});

test("changing the option live never draws ⋮ anew: the statistics' button the runtime bound at start stays the same element", async () => {
  bar("menu");
  const stats = document.getElementById("stats-open");
  await act(async () => { applyDockDevices(document.documentElement, "caret"); });
  expect(document.getElementById("devices-open")).toBeNull();
  expect(document.getElementById("stats-open")).toBe(stats);
  await act(async () => { applyDockDevices(document.documentElement, "menu"); });
  expect(document.getElementById("devices-open")).not.toBeNull();
  expect(document.getElementById("stats-open")).toBe(stats);
});
