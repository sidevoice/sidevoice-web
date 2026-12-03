import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Playground, preparePlayground } from "./Playground";
import type { HostKind } from "./mock-room";
import { chooseOption } from "../test/select";
import { startCaptionsChoice, startCaptionsLook } from "../lib/captions-look";
import { working } from "../state/room-session-state.js";

// The runtime never loads here: the playground runs without it (App runtime={false}).
vi.mock("../services/room-session-controller.js", () => ({}));

let dispose: (() => void) | null = null;
afterEach(() => { dispose?.(); dispose = null; localStorage.clear(); });

function boot(kind: HostKind = "app") {
  const prepared = preparePlayground(kind);
  dispose = prepared.dispose;
  render(<Playground mock={prepared.mock} panel={false} />);
  return prepared.mock;
}

const settings = () => document.getElementById("language-settings") as HTMLDialogElement;

test("boots the real room on the mock: in a call on sidevoice-web, its conversations listed", () => {
  const mock = boot();
  expect(screen.getAllByText("sidevoice-web").length).toBeGreaterThan(0);
  expect(screen.getAllByText("release").length).toBeGreaterThan(0);
  expect(mock.store.getState().facts.sessionId).toBe("s1");
  expect(settings().open).toBe(false);
}, 30_000);

test("the gear opens Settings, a section is picked, and close puts it away", async () => {
  const mock = boot();
  await act(async () => { fireEvent.click(document.getElementById("settings-open")!); });
  expect(settings().open).toBe(true);
  const nav = within(settings()).getByRole("navigation");
  await act(async () => { fireEvent.click(within(nav).getByRole("button", { name: /Providers/ })); });
  expect(mock.store.getState().facts.settingsSection).toBe("providers");
  expect(document.getElementById("pane-providers")).toBeVisible();
  await act(async () => { fireEvent.click(document.getElementById("settings-close")!); });
  expect(settings().open).toBe(false);
}, 30_000);

test("every section of Settings draws, in the app and in a browser", async () => {
  for (const kind of ["app", "browser"] as const) {
    const mock = boot(kind);
    await act(async () => { fireEvent.click(document.getElementById("settings-open")!); });
    const entries = within(within(settings()).getByRole("navigation")).getAllByRole("button");
    expect(entries.length).toBeGreaterThan(4);
    for (const entry of entries) {
      await act(async () => { fireEvent.click(entry); });
      const section = mock.store.getState().facts.settingsSection;
      expect(document.getElementById("pane-" + section), section).not.toBeNull();
    }
    dispose?.(); dispose = null;
    cleanup();
  }
}, 30_000);

test("the transcript opens and closes from its button", async () => {
  boot();
  const toggle = () => document.getElementById("transcript-toggle")!;
  const before = toggle().getAttribute("aria-expanded");
  await act(async () => { fireEvent.click(toggle()); });
  expect(toggle().getAttribute("aria-expanded")).toBe(before === "true" ? "false" : "true");
  await act(async () => { fireEvent.click(toggle()); });
  expect(toggle().getAttribute("aria-expanded")).toBe(before);
}, 30_000);

test("what is typed in the call is sent, and the agent answers", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const mock = boot();
    const box = document.getElementById("text-message") as HTMLTextAreaElement;
    expect(box).not.toHaveAttribute("disabled");
    const before = mock.store.getState().facts.history.length;
    box.value = "Can you run the tests?";
    await act(async () => { fireEvent.submit(document.getElementById("text-composer")!); });
    expect(mock.store.getState().facts.history.at(-1)).toMatchObject({ role: "user", text: "Can you run the tests?" });
    // The agent works meanwhile: Working shows once its wait is over, and goes with the reply.
    await act(async () => { vi.advanceTimersByTime(3500); });
    expect(working(mock.store.getState().facts, "fp-nuc|t-web")).toBe(true);
    await act(async () => { vi.advanceTimersByTime(3500); });
    expect(mock.store.getState().facts.history).toHaveLength(before + 2);
    expect(working(mock.store.getState().facts, "fp-nuc|t-web")).toBe(false);
    expect(mock.store.getState().facts.history.at(-1)?.role).toBe("assistant");
    // Out of the call the box waits again, and says why, as the runtime has it.
    await act(async () => { await mock.actions.toggleCall(); });
    expect(box).toHaveAttribute("disabled");
    expect(box).toHaveAttribute("placeholder", "Join the call to write");
  } finally { vi.useRealTimers(); }
}, 30_000);

test("the panel switches an open decision and makes the app's update happen, and follows Settings when it opens", async () => {
  const stopCaptions = [startCaptionsLook(), startCaptionsChoice()];
  try {
    const prepared = preparePlayground("app");
    dispose = prepared.dispose;
    render(<Playground mock={prepared.mock} />);
    // The captions' look and where they are chosen (lib/captions-look.ts): the app follows the panel's pick.
    chooseOption("pg-captions-look", "lower-third");
    expect(document.documentElement).toHaveAttribute("data-sv-captions", "lower-third");
    chooseOption("pg-captions-choice", "menu");
    expect(document.documentElement).toHaveAttribute("data-sv-captions-choice", "menu");
    await waitFor(() => expect(document.getElementById("captions-options")).not.toBeNull());
    // The dock's devices and the level's display are decided (A and the meter): no row for them.
    expect(document.getElementById("pg-dock-devices")).toBeNull();
    expect(document.getElementById("pg-level-display")).toBeNull();
    chooseOption("pg-update", "ready");
    await waitFor(() => expect(document.querySelector(".update-notice")).not.toBeNull());
    await act(async () => { fireEvent.click(document.getElementById("settings-open")!); });
    await waitFor(() => expect(settings().querySelector(".playground-dock")).not.toBeNull());
  } finally {
    for (const stop of stopCaptions) stop();
    for (const attribute of ["data-sv-captions", "data-sv-captions-choice"]) document.documentElement.removeAttribute(attribute);
  }
}, 30_000);

test("picking another conversation moves the call to it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const mock = boot();
    const row = screen.getAllByRole("button", { name: /release/ })[0];
    await act(async () => { fireEvent.click(row); });
    await act(async () => { vi.advanceTimersByTime(800); });
    expect(mock.store.getState().facts.roomBinding?.thread_id).toBe("t-release");
  } finally { vi.useRealTimers(); }
}, 30_000);

test("a provider is connected with a key, and refused with a bad one", async () => {
  const mock = boot();
  await act(async () => { await mock.actions.connectProviderKey!("openai", "sk-good-key"); });
  expect(mock.store.getState().facts.providerKeys.openai).toBe(true);
  await expect(mock.actions.connectProviderKey!("openai", "sk-bad")).rejects.toMatchObject({ code: "credential-rejected" });
  await act(async () => { await mock.actions.saveProviderKey("openai", null); });
  expect(mock.store.getState().facts.providerKeys.openai).toBe(false);
}, 30_000);

test("a model downloads with its progress, and a download can be cancelled", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const mock = boot();
    act(() => mock.actions.editVoice({ stt: { catalog: "local", model: "whisper-small" } }));
    await act(async () => { await mock.actions.installVoiceModel!("stt"); });
    await act(async () => { vi.advanceTimersByTime(1000); });
    const running = mock.store.getState().facts.voiceInstall as { state: string; fraction: number } | null;
    expect(running?.state).toBe("running");
    expect(running!.fraction).toBeGreaterThan(0);
    act(() => mock.actions.cancelVoiceInstall!());
    expect(mock.store.getState().facts.voiceInstall).toBeNull();
    await act(async () => { await mock.actions.installVoiceModel!("stt"); });
    await act(async () => { vi.advanceTimersByTime(8000); });
    await waitFor(() => expect(mock.store.getState().facts.voiceInstall).toBeNull());
    const whisper = mock.store.getState().facts.voiceCatalogue.catalogs.find((catalog) => catalog.id === "local")!.models.find((model) => model.id === "whisper-small");
    expect(whisper?.installed).toBe(true);
  } finally { vi.useRealTimers(); }
}, 30_000);

test("your voice in the call: speaking writes the level where the runtime does and opens the turn on the call's conversation; muted hears nothing; off ends it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const prepared = preparePlayground("app");
    dispose = prepared.dispose;
    render(<Playground mock={prepared.mock} />);
    const mock = prepared.mock;
    const pill = () => document.getElementById("mic-control")!;
    const level = () => Number(pill().style.getPropertyValue("--mic-level"));
    await act(async () => { fireEvent.click(screen.getByRole("radio", { name: "Speaking" })); });
    expect(mock.voice()).toBe("speaking");
    await act(async () => { vi.advanceTimersByTime(3_000); });
    const facts = mock.store.getState().facts;
    expect(facts.pendingPhase).toBe("listening");
    expect(facts.userTurn?.thread).toBe("fp-nuc|t-web");
    // The turn's bars read the same level.
    expect(Math.abs(window.sidevoiceAudio!.level!() - level())).toBeLessThan(0.006);
    const heard: number[] = [];
    for (let tick = 0; tick < 30; tick += 1) { await act(async () => { vi.advanceTimersByTime(40); }); heard.push(level()); }
    expect(Math.max(...heard)).toBeGreaterThan(0.4);
    // Muted: nothing heard, the turn transcribed and gone.
    await act(async () => { mock.actions.toggleMic(); });
    await act(async () => { vi.advanceTimersByTime(1_000); });
    expect(level()).toBe(0);
    expect(mock.store.getState().facts.userTurn).toBeNull();
    await act(async () => { mock.actions.toggleMic(); });
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(mock.store.getState().facts.pendingPhase).toBe("listening");
    // The call moves to another conversation: the open turn goes with it.
    const row = screen.getAllByRole("button", { name: /release/ })[0];
    await act(async () => { fireEvent.click(row); });
    await act(async () => { vi.advanceTimersByTime(800); });
    expect(mock.store.getState().facts.roomBinding?.thread_id).toBe("t-release");
    expect(mock.store.getState().facts.userTurn?.thread).toBe("fp-nuc|t-release");
    expect(mock.store.getState().facts.pendingPhase).toBe("listening");
    await act(async () => { fireEvent.click(screen.getByRole("radio", { name: "Off" })); });
    await act(async () => { vi.advanceTimersByTime(1_000); });
    expect(level()).toBe(0);
    expect(mock.store.getState().facts.userTurn).toBeNull();
    expect(window.sidevoiceAudio).toBeUndefined();
  } finally { vi.useRealTimers(); }
}, 30_000);

/* Hold to talk (the runtime's held key, which never loads here: the mock stands in, mock-room.ts): held, a muted microphone opens and
 * the call hears the voice (the meter moves); let go, it mutes again — only if the hold opened it; nothing outside a call or in a
 * text field; the host's hold (holdStart/holdEnd) the same. */
test("holding Space opens a muted microphone while held, the meter moving with the voice; letting go mutes it again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const mock = boot();
    const facts = () => mock.store.getState().facts;
    const level = () => Number(document.getElementById("mic-control")!.style.getPropertyValue("--mic-level"));
    const space = (type: "keydown" | "keyup", target: EventTarget = document.body) => act(async () => {
      target.dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true }));
    });
    mock.setVoice("speaking");
    await act(async () => { mock.actions.toggleMic(); });
    expect(facts().micEnabled).toBe(false);
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(level()).toBe(0);
    await space("keydown");
    expect(facts().micEnabled).toBe(true);
    expect(facts().holding).toBe(true);
    expect(document.getElementById("mute")).toHaveClass("holding");
    // Held, the key repeats: nothing changes.
    await space("keydown");
    const heard: number[] = [];
    for (let tick = 0; tick < 30; tick += 1) { await act(async () => { vi.advanceTimersByTime(40); }); heard.push(level()); }
    expect(Math.max(...heard)).toBeGreaterThan(0.4);
    await space("keyup");
    expect(facts().micEnabled).toBe(false);
    expect(facts().holding).toBe(false);
    // Open already: a hold neither opens nor, let go, mutes it.
    await act(async () => { mock.actions.toggleMic(); });
    await space("keydown");
    expect(facts().holding).toBe(false);
    await space("keyup");
    expect(facts().micEnabled).toBe(true);
    // In a text field the key is the field's.
    await act(async () => { mock.actions.toggleMic(); });
    const box = document.getElementById("text-message")!;
    await space("keydown", box);
    expect(facts().micEnabled).toBe(false);
    await space("keyup", box);
    // The host's hold, the same; the window losing focus does not let go of it.
    await act(async () => { mock.actions.holdStart!(); });
    expect(facts().micEnabled).toBe(true);
    await act(async () => { window.dispatchEvent(new Event("blur")); });
    expect(facts().micEnabled).toBe(true);
    await act(async () => { mock.actions.holdEnd!(); });
    expect(facts().micEnabled).toBe(false);
    // The page's hold is let go of when the window loses focus.
    await space("keydown");
    expect(facts().micEnabled).toBe(true);
    await act(async () => { window.dispatchEvent(new Event("blur")); });
    expect(facts().micEnabled).toBe(false);
    // Out of the call nothing opens.
    await act(async () => { await mock.actions.toggleCall(); });
    await space("keydown");
    expect(facts().micEnabled).toBe(false);
    await space("keyup");
    mock.setVoice("off");
  } finally { vi.useRealTimers(); }
}, 30_000);
