import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { act } from "react";
import { CallToolbar } from "./CallToolbar";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";

vi.mock("../../services/room-session-controller.js", () => ({}));

function toolbar() {
  const store = createRoomStore();
  render(<RoomProvider store={store}><CallToolbar /></RoomProvider>);
  return store;
}

test("the call bar says what the session facts say, and asks the runtime to act", async () => {
  const store = toolbar();
  const toggleMic = vi.fn();
  const toggleCall = vi.fn().mockResolvedValue(undefined);
  window.sidevoiceActions = { toggleMic, toggleCall } as unknown as typeof window.sidevoiceActions;

  const mute = () => screen.getByRole("button", { name: /microphone$/i });
  expect(mute()).not.toBeDisabled(); // the preference is set before joining too
  expect(screen.getByRole("button", { name: "Join the call" })).toBeInTheDocument();

  // In a call with no conversation selected there is nobody to speak to: the microphone is off and says why.
  act(() => { store.patch({ ws: {}, micEnabled: true, roomBinding: null }); });
  expect(screen.getByRole("button", { name: "Choose a conversation to talk to" })).toBeDisabled();
  act(() => { store.patch({ ws: {}, micEnabled: false, callNode: "n", roomBinding: { thread_id: "a", binding_id: "b" } }); });
  expect(mute()).toHaveAttribute("aria-label", "Unmute microphone");
  expect(mute()).toHaveAttribute("aria-pressed", "true");
  expect(document.getElementById("mic-control")).toHaveAttribute("data-muted", "true");
  expect(screen.getByRole("button", { name: "Leave the call" })).toHaveClass("joined");


  mute().click();
  screen.getByRole("button", { name: "Leave the call" }).click();
  expect(toggleMic).toHaveBeenCalledTimes(1);
  expect(toggleCall).toHaveBeenCalledTimes(1);
});

test("a microphone the system or another app holds is worn by the microphone's button, not said over the bar; the person's own mute is not that", () => {
  const store = toolbar();
  const silent = "Your microphone isn't sending sound — another app may be using it";
  const mute = () => document.getElementById("mute");
  act(() => store.patch({ ws: {}, sessionId: "s", micEnabled: true, voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone: "muted" } } as never));
  expect(mute()).toHaveAttribute("aria-description", silent);
  expect(document.getElementById("mic-control")).toHaveAttribute("data-silent");
  // The notice that says why is the room's (MicrophoneNotices), no longer a note over the pill.
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByText(silent)).toBeNull();
  // Muted by the person: their own mute, nothing more to say.
  act(() => store.patch({ micEnabled: false } as never));
  expect(mute()).not.toHaveAttribute("aria-description");
  expect(document.getElementById("mic-control")).not.toHaveAttribute("data-silent");
  act(() => store.patch({ micEnabled: true, voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone: "live" } } as never));
  expect(mute()).not.toHaveAttribute("aria-description");
});

test("call menu only offers connection statistics, including when output is unavailable", () => {
  const store = toolbar();
  const menu = document.getElementById("call-menu") as HTMLDetailsElement;
  menu.open = true;
  expect(screen.getByRole("button", { name: "Connection statistics" })).toBeInTheDocument();
  expect(menu.querySelectorAll("button")).toHaveLength(1);
  act(() => store.patch({ speechOutput: "agents_muted" }));
  expect(menu.querySelectorAll("button")).toHaveLength(1);
  act(() => store.patch({ speechOutput: "voice_off" }));
  expect(menu.querySelectorAll("button")).toHaveLength(1);
});

test("without the microphone allowed the call can still be joined, described by the room's notice that says so", async () => {
  vi.resetModules();
  vi.doMock("../onboarding/onboarding-context", () => ({ useOnboardingIfAny: () => ({ microphone: { ready: false, state: "denied" } }) }));
  const { CallButton } = await import("./CallIndicators");
  const { RoomProvider: Provider } = await import("../../app/RoomProvider");
  const toggleCall = vi.fn().mockResolvedValue(undefined);
  window.sidevoiceActions = { toggleCall } as unknown as typeof window.sidevoiceActions;
  render(<Provider store={createRoomStore()}><CallButton /></Provider>);
  // No note of its own over the bar: the words are the room's notice's (MicrophoneNotices.test.tsx).
  expect(screen.queryByRole("status")).toBeNull();
  const join = screen.getByRole("button", { name: "Join the call" });
  expect(join).toHaveAttribute("aria-describedby", "connect-why");
  expect(join).not.toBeDisabled();
  expect(join).not.toHaveAttribute("aria-disabled", "true");
  join.click();
  expect(toggleCall).toHaveBeenCalledTimes(1);
  vi.doUnmock("../onboarding/onboarding-context");
});

test("the microphone, the captions and the call each keep both icons in one place, the one shown alone heard (the options cross them)", () => {
  const store = toolbar();
  const shown = (id: string) => [...document.getElementById(id)!.querySelectorAll<HTMLElement>(".ui-swap--icon > .ui-swap-face")].map((face) => [face.dataset.face, face.hasAttribute("data-shown"), face.getAttribute("aria-hidden")]);
  act(() => { store.patch({ ws: {}, micEnabled: true, callNode: "n", roomBinding: { thread_id: "a", binding_id: "b" } }); });
  expect(shown("mute")).toEqual([["on", true, null], ["off", false, "true"]]);
  expect(shown("connect")).toEqual([["call", false, "true"], ["hangup", true, null]]);
  expect(shown("captions-toggle")).toEqual([["on", true, null], ["off", false, "true"]]);
  act(() => { store.patch({ micEnabled: false, ws: null }); });
  expect(shown("mute")).toEqual([["on", false, "true"], ["off", true, null]]);
  expect(shown("connect")).toEqual([["call", true, null], ["hangup", false, "true"]]);
  // The names are the buttons' own, whichever face shows.
  expect(screen.getByRole("button", { name: "Join the call" })).toBe(document.getElementById("connect"));
  // Today's bar draws its hairlines nowhere; they are in the tray for the dock alone, hidden from assistive technology.
  expect([...document.querySelectorAll(".call-actions > .call-divider")].map((divider) => divider.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
});
