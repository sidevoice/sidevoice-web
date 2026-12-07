import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import type { SidevoiceActions } from "../../state/room-types";
import { CallToolbar, CardCallBar } from "./CallToolbar";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The microphone's group on the room's bar (decided, operator 2026-12-03: A, the small caret before the microphone, and the meter):
 * the devices' caret at the pill's start, then the level's meter (drawn, never a stop, unseen by a screen reader, which reads the one
 * meter), then the microphone; the panel opens from the caret by a click and from the keyboard. Its look is the CSS's
 * (test/dock-mic-css.test.cjs), its width at every moment the browser's (e2e/dock-mic-widths.spec.mjs). The floating card keeps
 * today's 44px button with its bars, no meter. */

afterEach(() => {
  cleanup();
  delete window.sidevoiceActions;
});

const DEVICES = { inputs: [{ id: "mic-a", label: "Built-in" }], outputs: [{ id: "out-a", label: "Speakers" }], input: "mic-a", output: null, outputSelectable: true };
const IN_CALL = { ws: {}, sessionId: "s", micEnabled: true, callNode: "fp-nuc", audioDevices: DEVICES,
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" } };

function bar(card = false) {
  window.sidevoiceActions = { setAudioDevices: vi.fn(async () => undefined), refreshAudioDevices: vi.fn(async () => undefined) } as unknown as SidevoiceActions;
  const store = createRoomStore();
  act(() => store.patch(IN_CALL as never));
  render(<RoomProvider store={store} runtime={false}>{card ? <CardCallBar /> : <CallToolbar />}</RoomProvider>);
  return store;
}

const pill = () => document.getElementById("mic-control")!;
const trigger = () => pill().querySelector<HTMLButtonElement>("button.audio-devices-toggle");
const meter = () => pill().querySelector(".mic-meter");
/** The pill's stops, in the order Tab reaches them. */
const stops = () => [...pill().querySelectorAll("button")].map((button) => button.id || button.className);

test("the room's group: the caret, the meter, the microphone, in that order; two stops; one meter for a screen reader", () => {
  bar();
  expect([...pill().children].map((child) => child.id || child.className)).toEqual(["mic-level-meter", "audio-devices-toggle", "mic-meter", "mute"]);
  expect(stops()).toEqual(["audio-devices-toggle", "mute"]);
  expect(trigger()).toHaveAccessibleName("Microphone and speaker");
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
  expect(meter()).toHaveAttribute("aria-hidden", "true");
  expect(meter()!.querySelectorAll(":scope > .mic-meter-level")).toHaveLength(1);
  expect(meter()!.querySelector("button, [tabindex]")).toBeNull();
  expect(screen.getAllByRole("meter", { name: "Microphone level" })).toHaveLength(1);
  // No switch is left on the pill: nothing for the CSS to read but its states.
  for (const gone of ["data-devices", "data-level", "data-speaking"]) expect(pill()).not.toHaveAttribute(gone);
  expect(pill().querySelector(".mic-level-disc, .mic-level-bars")).toBeNull();
});

test("the meter is drawn in every state of the microphone: quiet, speaking, muted, silent (so the group keeps one width)", () => {
  const store = bar();
  for (const facts of [{ userLive: true }, { userLive: false, micEnabled: false }, { micEnabled: true, voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone: "muted" } }]) {
    act(() => store.patch(facts as never));
    expect(meter(), JSON.stringify(facts)).not.toBeNull();
    expect(trigger(), JSON.stringify(facts)).not.toBeNull();
  }
});

test("the caret opens the panel: a click, ArrowUp from the keyboard; a click again closes it", () => {
  bar();
  fireEvent.click(trigger()!);
  expect(screen.getByRole("dialog", { name: "Microphone and speaker" })).toBe(document.getElementById("audio-devices"));
  expect(document.getElementById("audio-input")).not.toBeNull();
  fireEvent.click(trigger()!);
  expect(document.getElementById("audio-devices")).toBeNull();
  fireEvent.keyDown(trigger()!, { key: "ArrowUp" });
  expect(trigger()).toHaveAttribute("aria-expanded", "true");
});

test("⋮ holds Connection statistics alone (the devices are the caret's)", () => {
  bar();
  const menu = document.getElementById("call-menu") as HTMLDetailsElement;
  expect([...menu.querySelectorAll(".call-menu-panel button")].map((item) => item.id)).toEqual(["stats-open"]);
});

test("the floating card keeps today's 44px button with its five bars, and no meter", () => {
  bar(true);
  expect(meter()).toBeNull();
  expect(stops()).toEqual(["audio-devices-toggle", "mute"]);
  expect(trigger()!.querySelectorAll(".mic-wave i")).toHaveLength(5);
});
