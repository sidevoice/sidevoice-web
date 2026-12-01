import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore, type RoomStore } from "../../state/room-store";
import type { SidevoiceActions } from "../../state/room-types";
import { MicrophoneNotices } from "./MicrophoneNotices";
import { AudioDevices } from "./AudioDevices";
import { MicControl, MuteButton } from "./CallIndicators";
import { CardCallBar } from "./CallToolbar";
import { MicSilentLookScope, applyMicSilentLook } from "../../lib/mic-silent-look";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The open silent-microphone decision (V10, lib/mic-silent-look.ts): A (today's, the default) says it in the room's notices; B
 * says it on the microphone itself — no notice, the words read out once from the same polite region, a dot on the microphone's
 * pill, the devices' button named Choose microphone and described by why, its panel saying why over the microphone's picker,
 * which takes the focus. Neither says it while listening only (the reason then), nor for the person's own mute. */

/** How the setup reads the microphone (onboarding-context's `microphone`), changed by the test as the platform would. */
const mic = vi.hoisted(() => {
  let value: { ready: boolean; state: string } = { ready: true, state: "granted" };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: { ready: boolean; state: string }) { value = next; listeners.forEach((listener) => listener()); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
});
vi.mock("../onboarding/onboarding-context", async () => {
  const { useSyncExternalStore } = await import("react");
  return { useOnboardingIfAny: () => ({ microphone: useSyncExternalStore(mic.subscribe, mic.get) }) };
});

afterEach(() => {
  cleanup();
  act(() => mic.set({ ready: true, state: "granted" }));
  applyMicSilentLook(document.documentElement, "alert");
  delete window.sidevoiceActions;
});

const SILENT = "Your microphone isn't sending sound — another app may be using it";
const voice = (microphone: "muted" | "live") => ({ voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone } });
const DEVICES = { audioDevices: { inputs: [{ id: "mic-a", label: "Built-in" }, { id: "mic-b", label: "USB" }], outputs: [{ id: "out-a", label: "Speakers" }],
  input: "mic-a", output: null, outputSelectable: true } };
const IN_CALL_SILENT = { ws: {}, sessionId: "s", micEnabled: true, ...voice("muted"), ...DEVICES };

/** The room's notices over the microphone's pill (the devices' button, then mute), as the room draws them. */
function room(facts: Record<string, unknown>, wrap: (node: ReactNode) => ReactNode = (node) => node): RoomStore {
  window.sidevoiceActions = { setAudioDevices: vi.fn(async () => undefined), refreshAudioDevices: vi.fn(async () => undefined) } as unknown as SidevoiceActions;
  const store = createRoomStore();
  act(() => store.patch(facts as never));
  render(<RoomProvider store={store} runtime={false}>{wrap(<>
    <div className="room-notices"><MicrophoneNotices /></div>
    <div id="call-controls"><MicControl><AudioDevices /><MuteButton /></MicControl></div>
  </>)}</RoomProvider>);
  return store;
}

const notice = () => document.querySelector<HTMLElement>(".mic-silent-notice");
const pill = () => document.getElementById("mic-control")!;
const devicesButton = () => document.querySelector<HTMLButtonElement>(".audio-devices-toggle")!;

test("A, today's and the default: the notice says it; the pill wears only its warning ring, and the devices' button is as ever", () => {
  room(IN_CALL_SILENT);
  expect(notice()).toHaveTextContent(SILENT);
  expect(pill()).toHaveAttribute("data-silent");
  expect(pill()).not.toHaveAttribute("data-silent-mark");
  expect(pill().querySelector(".mic-silent-mark")).toBeNull();
  expect(devicesButton()).toHaveAccessibleName("Microphone and speaker");
  expect(devicesButton()).not.toHaveAttribute("aria-description");
  fireEvent.click(devicesButton());
  expect(document.querySelector(".audio-devices-silent")).toBeNull();
});

test("B: no notice; the words are read out once from the notices' polite region, there from the first paint", () => {
  applyMicSilentLook(document.documentElement, "button");
  const store = room({ ...DEVICES });
  const regions = screen.getAllByRole("status");
  const silentRegion = regions[1];
  expect(silentRegion).toBeEmptyDOMElement();
  act(() => store.patch({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") } as never));
  expect(notice()).toBeNull();
  expect(screen.getAllByRole("status")[1]).toBe(silentRegion);
  expect(silentRegion).toHaveTextContent(SILENT);
  expect(silentRegion.querySelector(".sr-only")).toHaveTextContent(SILENT);
  // It gives sound again: nothing left to say.
  act(() => store.patch(voice("live") as never));
  expect(silentRegion).toBeEmptyDOMElement();
});

test("B: the mark is on the microphone — a dot on its pill, the ring, its tooltip's words — and the devices' button is the way to another one", () => {
  applyMicSilentLook(document.documentElement, "button");
  room(IN_CALL_SILENT);
  expect(pill()).toHaveAttribute("data-silent-mark");
  expect(pill().querySelector(".mic-silent-mark")).toHaveAttribute("aria-hidden", "true");
  expect(document.getElementById("mute")).toHaveAttribute("aria-description", SILENT);
  const choose = screen.getByRole("button", { name: "Choose microphone" });
  expect(choose).toBe(devicesButton());
  expect(choose).toHaveAttribute("aria-description", SILENT);
});

test("B: opened by a click (or a key, or a tap), the panel says why first and the microphone's picker takes the focus", () => {
  applyMicSilentLook(document.documentElement, "button");
  room(IN_CALL_SILENT);
  fireEvent.click(screen.getByRole("button", { name: "Choose microphone" }));
  const panel = document.getElementById("audio-devices")!;
  const why = within(panel).getByText(SILENT).closest<HTMLElement>(".audio-devices-silent")!;
  expect(why).toHaveAttribute("data-tone", "warning");
  expect(panel.firstElementChild).toBe(why);
  expect(document.activeElement).toBe(document.getElementById("audio-input"));
});

test("B, not while listening only (the notice's reason then) nor for the person's own mute: nothing marked, the button as ever", () => {
  applyMicSilentLook(document.documentElement, "button");
  act(() => mic.set({ ready: false, state: "denied" }));
  const store = room(IN_CALL_SILENT);
  expect(pill()).not.toHaveAttribute("data-silent-mark");
  expect(devicesButton()).toHaveAccessibleName("Microphone and speaker");
  expect(document.querySelector(".listen-only-notice")).not.toBeNull();
  act(() => mic.set({ ready: true, state: "granted" }));
  expect(pill()).toHaveAttribute("data-silent-mark");
  act(() => store.patch({ micEnabled: false } as never));
  expect(pill()).not.toHaveAttribute("data-silent-mark");
  expect(devicesButton()).toHaveAccessibleName("Microphone and speaker");
});

test("the page's root decides, followed live; a scope decides for what it holds, whatever the root says", async () => {
  room(IN_CALL_SILENT);
  expect(notice()).not.toBeNull();
  await act(async () => { applyMicSilentLook(document.documentElement, "button"); });
  expect(notice()).toBeNull();
  expect(pill()).toHaveAttribute("data-silent-mark");
  await act(async () => { applyMicSilentLook(document.documentElement, "alert"); });
  expect(notice()).not.toBeNull();
  cleanup();
  room(IN_CALL_SILENT, (node) => <MicSilentLookScope look="button">{node}</MicSilentLookScope>);
  expect(notice()).toBeNull();
  expect(pill()).toHaveAttribute("data-silent-mark");
});

test("the floating card keeps today's ring whatever the page says: it has no notices to say the rest", () => {
  applyMicSilentLook(document.documentElement, "button");
  room(IN_CALL_SILENT, () => <CardCallBar />);
  expect(pill()).toHaveAttribute("data-silent");
  expect(pill()).not.toHaveAttribute("data-silent-mark");
  expect(devicesButton()).toHaveAccessibleName("Microphone and speaker");
});
