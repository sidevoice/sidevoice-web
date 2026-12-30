import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { PresenceSound } from "./PresenceSound";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { writeCallPreferences, type PresenceSound as PresenceChoice } from "../../services/call-preferences";
import { resetThinkingSoundForTests } from "../../services/thinking-sound";

/* The thinking sound where the app plays it (host.cue, iOS), with the page's real player: the app gets the person's settings
 * and decides when it is heard, since the page may be frozen then; the page plays nothing, and asks the screen nothing. */

vi.mock("../../services/room-session-controller.js", () => ({}));

const KEY = "node|t1";
const person = { thread_id: "t1", node: "node", title: "sidevoice-web", available: true, reach: { state: "listening" } };

/** A phone app that plays the sound, and a screen that is locked. */
function asPhone() {
  const cue = { rule: vi.fn() };
  const screen = { locked: vi.fn(async () => true) };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { cue, screen } } });
  return { cue, screen };
}

/** The page in a call on the conversation, the person's choice set first (in act: a page already drawn hears of it). */
function inCall(presence: PresenceChoice) {
  act(() => { writeCallPreferences({ presence }); });
  const store = createRoomStore();
  const { unmount } = render(<RoomProvider store={store}><PresenceSound /></RoomProvider>);
  act(() => store.patch({ ws: {}, people: [person], callNode: "node", roomBinding: { thread_id: "t1" }, sessionId: "s" } as never));
  const work = (busy: boolean) => act(() => store.patch((busy
    ? { harness: { [KEY]: true }, workingSince: { [KEY]: 0 }, now: 60_000 } : { harness: { [KEY]: false }, workingSince: {} }) as never));
  return { store, work, unmount };
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); Reflect.deleteProperty(window, "__sidevoiceHost"); resetThinkingSoundForTests(); vi.unstubAllGlobals(); });

test("the app gets the person's settings once, and again as each changes, whatever the call does", () => {
  const { cue } = asPhone();
  const { work } = inCall("hidden");
  expect(cue.rule.mock.calls).toEqual([[{ when: "screen-off", sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }]]);
  work(true);
  work(false);
  expect(cue.rule).toHaveBeenCalledTimes(1);
  act(() => { writeCallPreferences({ sound: "deep-heartbeat", soundGainDb: -4, soundIntervalScale: 2 }); });
  expect(cue.rule).toHaveBeenLastCalledWith({ when: "screen-off", sound: "deep-heartbeat", gainDb: -4, intervalScale: 2 });
  act(() => { writeCallPreferences({ presence: "always" }); });
  expect(cue.rule.mock.calls.at(-1)?.[0].when).toBe("always");
  act(() => { writeCallPreferences({ presence: "off" }); });
  expect(cue.rule.mock.calls.at(-1)?.[0].when).toBe("never");
  expect(cue.rule).toHaveBeenCalledTimes(4);
});

test.each(["hidden", "always"] as const)("%s: the page plays nothing of its own there, and does not ask for the screen", async (presence) => {
  vi.useFakeTimers();
  try {
    const { plays } = fakeWebAudio();
    const { screen } = asPhone();
    const { work } = inCall(presence);
    work(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(plays).toHaveLength(0);
    expect(screen.locked).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

/** The page's Web Audio, enough to see its copy of the sound start and fade out: each play, when its stop takes effect on the
 *  audio clock, and its `ended` then. The audio clock runs at half the page's pace (iOS holding the audio back): a page's
 *  timer would say the fade is through long before it is. */
function fakeWebAudio() {
  const plays: { stops: number; until: number }[] = [];
  const origin = Date.now();
  const clock = () => (Date.now() - origin) / 2000;
  const param = () => ({ value: 1, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
  class Source extends EventTarget {
    buffer = null;
    onended: (() => void) | null = null;
    play = { stops: 0, until: Infinity };
    private end: ReturnType<typeof setTimeout> | undefined;
    connect() { return undefined; }
    disconnect() { return undefined; }
    start() { plays.push(this.play); }
    stop(when = 0) {
      this.play.stops++;
      this.play.until = Math.min(this.play.until, when);
      clearTimeout(this.end);
      this.end = setTimeout(() => { this.onended?.(); this.dispatchEvent(new Event("ended")); }, Math.max(0, (this.play.until - clock()) * 2000));
    }
  }
  class Context extends EventTarget {
    state = "running";
    get currentTime() { return clock(); }
    destination = {};
    resume = async () => undefined;
    suspend = async () => undefined;
    close = async () => undefined;
    createGain() { return { gain: param(), connect: (next: unknown) => next, disconnect: () => undefined }; }
    createDynamicsCompressor() {
      return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: (next: unknown) => next, disconnect: () => undefined };
    }
    createBufferSource() { return new Source(); }
    async decodeAudioData() { return { duration: 0.6 }; }
  }
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
  return { plays };
}

test("the app's cue offered after a working call is back: it gets the settings, and the page's copy stops", async () => {
  vi.useFakeTimers();
  try {
    const { plays } = fakeWebAudio();
    // An iPhone whose bridge has not had the app's answer yet: no cue, a screen that is locked.
    let cue: { rule: ReturnType<typeof vi.fn> } | null = null;
    const screen = { locked: vi.fn(async () => true) };
    Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { screen, get cue() { return cue; } } } });
    const { work } = inCall("hidden");
    work(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    // Until then, the screen decides and the page plays its own copy.
    expect(plays.some((play) => play.stops === 0)).toBe(true);
    cue = { rule: vi.fn() };
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(cue.rule.mock.calls).toEqual([[{ when: "screen-off", sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }]]);
    expect(plays.every((play) => play.stops > 0)).toBe(true);
    const [asked, played] = [screen.locked.mock.calls.length, plays.length];
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(screen.locked).toHaveBeenCalledTimes(asked);
    expect(plays).toHaveLength(played);
  } finally { vi.useRealTimers(); }
});

test("the desktop app (its call controls) is not watched for a cue: only the phone app grows one", () => {
  const timers = vi.spyOn(globalThis, "setTimeout");
  const callControls = { settings: async () => ({ alwaysShown: false }), setAlwaysShown: async () => ({ alwaysShown: false }) };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { callControls } } });
  const { work } = inCall("hidden");
  work(true);
  expect(timers.mock.calls.filter(([, ms]) => ms === 250)).toHaveLength(0);
  timers.mockRestore();
});

test("in a browser nothing is watched for: no app, no cue to come", () => {
  const timers = vi.spyOn(globalThis, "setTimeout");
  const { work } = inCall("hidden");
  work(true);
  expect(timers.mock.calls.filter(([, ms]) => ms === 250)).toHaveLength(0);
  timers.mockRestore();
});
