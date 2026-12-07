import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MicrophoneNotices } from "./MicrophoneNotices";
import { CallButton } from "./CallIndicators";
import { createRoomStore, RoomStoreContext, type RoomStore } from "../../state/room-store";

/* What keeps the agents from hearing the person, said in the room's notices (operator, 2026-12-01): the microphone not
 * allowed (listening only), a warning Alert with Allow microphone (Settings › Permissions), and the microphone silent, one
 * with Choose microphone (Settings › Call, its microphone picker; T34); each with a ×, put away while it stays true and
 * said again the next time it becomes true. */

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

/** Every language's catalogue, by its file. */
const catalogues = import.meta.glob<{ messages: Record<string, string> }>("../../i18n/locales/*.ts", { eager: true });

const ALLOWED = { ready: true, state: "granted" };
const DENIED = { ready: false, state: "denied" };
const LISTEN_ONLY = "The agents can’t hear you without the microphone.";
const SILENT = "Your microphone isn't sending sound — another app may be using it";
const voice = (microphone: "muted" | "live") => ({ voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone } });

afterEach(() => { cleanup(); act(() => mic.set(ALLOWED)); });

function page(store: RoomStore, paused = false) {
  return <RoomStoreContext.Provider value={store}><div className="room-notices"><MicrophoneNotices paused={paused} /></div><CallButton /></RoomStoreContext.Provider>;
}

function room(facts: Record<string, unknown> = {}) {
  const store = createRoomStore();
  store.patch(facts as never);
  render(page(store));
  return store;
}

const listenOnly = () => document.querySelector<HTMLElement>(".listen-only-notice");
const silent = () => document.querySelector<HTMLElement>(".mic-silent-notice");
/** The call button, joined or not. */
const join = () => document.getElementById("connect")!;

test("nothing to say: two polite regions in the page from the first paint, empty, and the call button described by nothing", () => {
  room();
  expect(screen.getAllByRole("status")).toHaveLength(2);
  screen.getAllByRole("status").forEach((region) => expect(region).toBeEmptyDOMElement());
  expect(join()).not.toHaveAttribute("aria-describedby");
});

test("while the microphone's state is still being read, nothing is claimed", () => {
  mic.set({ ready: false, state: "checking" });
  room();
  expect(listenOnly()).toBeNull();
  expect(join()).not.toHaveAttribute("aria-describedby");
});

test("listening only: a warning with Allow microphone and a ×, its words the call button's description", () => {
  mic.set(DENIED);
  room();
  const notice = listenOnly()!;
  expect(notice).toHaveAttribute("data-tone", "warning");
  expect(notice).toHaveTextContent(LISTEN_ONLY);
  expect(notice).not.toHaveTextContent("Settings › Permissions");
  expect(within(notice).getByRole("button", { name: "Allow microphone" })).toBeInTheDocument();
  expect(within(notice).queryByRole("button", { name: "Choose microphone" })).toBeNull();
  expect(within(notice).getByRole("button", { name: "Close notice" })).toBeInTheDocument();
  expect(join()).toHaveAttribute("aria-describedby", "connect-why");
  expect(join()).toHaveAccessibleDescription(LISTEN_ONLY);
});

test("Allow microphone opens Settings at Permissions, the one way Settings opens from anywhere", () => {
  mic.set(DENIED);
  const opener = document.createElement("button");
  opener.id = "settings-open";
  const opened = vi.fn();
  opener.addEventListener("click", opened);
  document.body.append(opener);
  onTestFinished(() => opener.remove());
  const store = room();
  const patch = vi.spyOn(store, "patch");
  fireEvent.click(within(listenOnly()!).getByRole("button", { name: "Allow microphone" }));
  expect(opened).toHaveBeenCalledTimes(1);
  expect(patch).toHaveBeenCalledWith(expect.objectContaining({ settingsSection: "permissions", settingsLevel: "page" }));
});

test("put away, listening only stays away while it lasts, the call button still says why; allowed then refused again, it is said again", () => {
  mic.set(DENIED);
  room();
  fireEvent.click(within(listenOnly()!).getByRole("button", { name: "Close notice" }));
  expect(listenOnly()).toBeNull();
  expect(join()).toHaveAccessibleDescription(LISTEN_ONLY);
  // Still refused (read again): still away.
  act(() => mic.set({ ...DENIED }));
  expect(listenOnly()).toBeNull();
  // Allowed: nothing to say, nothing describes the call button.
  act(() => mic.set(ALLOWED));
  expect(listenOnly()).toBeNull();
  expect(join()).not.toHaveAttribute("aria-describedby");
  expect(document.getElementById("connect-why")).toBeNull();
  // Refused again: said again.
  act(() => mic.set(DENIED));
  expect(listenOnly()).toHaveTextContent(LISTEN_ONLY);
  expect(join()).toHaveAccessibleDescription(LISTEN_ONLY);
});

test("a silent microphone in the call: a warning with Choose microphone (not Allow microphone) and a ×; the person's own mute is not that", () => {
  const store = room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  const notice = silent()!;
  expect(notice).toHaveAttribute("data-tone", "warning");
  expect(notice).toHaveTextContent(SILENT);
  expect(within(notice).getByRole("button", { name: "Choose microphone" })).toBeInTheDocument();
  expect(within(notice).queryByRole("button", { name: "Allow microphone" })).toBeNull();
  expect(within(notice).getByRole("button", { name: "Close notice" })).toBeInTheDocument();
  act(() => store.patch({ micEnabled: false } as never));
  expect(silent()).toBeNull();
});

test("put away, a silent microphone stays away while it is silent, and is said again the next time it falls silent", () => {
  const store = room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  fireEvent.click(within(silent()!).getByRole("button", { name: "Close notice" }));
  expect(silent()).toBeNull();
  act(() => store.patch({ now: 1 } as never));
  expect(silent()).toBeNull();
  act(() => store.patch(voice("live") as never));
  expect(silent()).toBeNull();
  act(() => store.patch(voice("muted") as never));
  expect(silent()).toHaveTextContent(SILENT);
});

test("not allowed and silent at once: only listening only is said, which is the reason", () => {
  mic.set(DENIED);
  room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  expect(listenOnly()).toHaveTextContent(LISTEN_ONLY);
  expect(silent()).toBeNull();
});

test("silent, put away, then not allowed and allowed again: the microphone fell silent anew, so it is said again", () => {
  room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  fireEvent.click(within(silent()!).getByRole("button", { name: "Close notice" }));
  act(() => mic.set(DENIED));
  expect(silent()).toBeNull();
  expect(listenOnly()).toHaveTextContent(LISTEN_ONLY);
  act(() => mic.set(ALLOWED));
  expect(listenOnly()).toBeNull();
  expect(silent()).toHaveTextContent(SILENT);
});

test("while the call's space waits on something else, nothing is said; what was put away stays put away, and the call button keeps its why", () => {
  mic.set(DENIED);
  const store = createRoomStore();
  store.patch({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") } as never);
  const { rerender } = render(page(store));
  rerender(page(store, true));
  expect(listenOnly()).toBeNull();
  expect(screen.getAllByRole("status")).toHaveLength(2);
  expect(join()).toHaveAccessibleDescription(LISTEN_ONLY);
  rerender(page(store));
  fireEvent.click(within(listenOnly()!).getByRole("button", { name: "Close notice" }));
  rerender(page(store, true));
  rerender(page(store));
  expect(listenOnly()).toBeNull();
  expect(join()).toHaveAccessibleDescription(LISTEN_ONLY);
  // Allowed while paused: the silent microphone waits too, and is said once the call shows again.
  act(() => mic.set(ALLOWED));
  rerender(page(store, true));
  expect(silent()).toBeNull();
  rerender(page(store));
  expect(silent()).toHaveTextContent(SILENT);
});

test("where this device has no microphone permission to allow (no Settings › Permissions), a silent microphone still offers Choose microphone", () => {
  mic.set({ ready: true, state: "none" });
  room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  const notice = silent()!;
  expect(notice).toHaveTextContent(SILENT);
  expect(within(notice).getByRole("button", { name: "Choose microphone" })).toBeInTheDocument();
  expect(within(notice).queryByRole("button", { name: "Allow microphone" })).toBeNull();
  expect(within(notice).getByRole("button", { name: "Close notice" })).toBeInTheDocument();
});

test("Choose microphone opens Settings at Call, its microphone picker the place asked for, the one way Settings opens from anywhere", () => {
  const opener = document.createElement("button");
  opener.id = "settings-open";
  const opened = vi.fn();
  opener.addEventListener("click", opened);
  document.body.append(opener);
  onTestFinished(() => opener.remove());
  const store = room({ ws: {}, sessionId: "s", micEnabled: true, ...voice("muted") });
  const patch = vi.spyOn(store, "patch");
  fireEvent.click(within(silent()!).getByRole("button", { name: "Choose microphone" }));
  expect(opened).toHaveBeenCalledTimes(1);
  expect(patch).toHaveBeenCalledWith(expect.objectContaining({ settingsSection: "call", settingsLevel: "page", settingsFocus: "settings-audio-input" }));
});

test("Choose microphone, in every language, is its own words, not Allow microphone's", () => {
  for (const [file, { messages }] of Object.entries(catalogues)) {
    expect(messages["call.chooseMicrophone"], file).toBeTruthy();
    expect(messages["call.chooseMicrophone"], file).not.toBe(messages["call.allowMicrophone"]);
  }
});
