import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, within } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore } from "../../state/room-store";
import { defaultVoiceSettings } from "../../services/voice-settings.js";
import { ONBOARDING_STORAGE_KEY } from "../../services/onboarding-state";
import { localHostInstallController } from "../../services/local-host-install";
import type { SidevoiceActions } from "../../state/room-types";
import type { CatalogView } from "../../services/model-catalogs.js";

vi.mock("../../services/room-session-controller.js", () => ({}));

/** The whole App rendered: past vitest's five seconds on a busy machine (see Onboarding.test.tsx). */
const WHOLE_APP_MS = 15_000;

/* The setup's basics in their order, This computer's path with no way to another machine but Back, and the try started from its
 * block or the footer, stopped from the footer alone. */

const CATALOGS = [{ id: "local", name: null, status: { stale: false }, models: [
  { id: "whisper-base", family: "whisper", capabilities: ["stt"], languages: ["es", "en"], voices: [], parametersM: 1, license: "MIT", installed: true, builds: [{ id: "whisper-base/int8", available: true, reasons: [] }] },
  { id: "kokoro-82m-v1.0", family: "kokoro", capabilities: ["tts"], languages: ["es"], voices: [{ id: "ef_dora", languages: ["es"] }], speed: { min: 0.5, max: 2 }, parametersM: 1, license: "MIT", installed: true, builds: [{ id: "kokoro/int8", available: true, reasons: [] }] },
] }] as unknown as CatalogView[];
const NUC = { fp: "fp-nuc", device_id: "d-1", urls: ["https://nuc.example"], host: "NUC", paired_at: 1_700_000_000, revoked: false };

let actions: Record<string, ReturnType<typeof vi.fn>>;
beforeEach(() => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "custom" }));
  actions = {
    openPairing: vi.fn(), loadVoiceCatalogue: vi.fn().mockResolvedValue(undefined), editVoice: vi.fn(),
    // A try that runs until the test is over.
    tryVoiceSettings: vi.fn(() => new Promise(() => {})), cancelVoiceTry: vi.fn(), finishVoiceTry: vi.fn(), loadHostAgents: vi.fn().mockResolvedValue(undefined),
    installVoiceModel: vi.fn().mockResolvedValue(undefined), cancelVoiceInstall: vi.fn(),
  };
  window.sidevoiceActions = actions as unknown as SidevoiceActions;
});
afterEach(() => { delete window.sidevoiceActions; delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; vi.restoreAllMocks(); localStorage.removeItem(ONBOARDING_STORAGE_KEY); });

/** The setup at its transcription step, its machine answering. */
function transcriptionStep() {
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, speechLanguage: "es", voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" } }));
  render(<App store={store} />);
  act(() => store.patch({ pairings: [NUC], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } }));
  expect(within(document.getElementById("wizard")!).getByRole("heading", { level: 2 })).toHaveTextContent("Set up transcription");
}
// Settings is drawn under the setup with the same slots: the setup's are the ones in #wizard.
const stops = () => within(document.getElementById("wizard")!).queryAllByRole("button", { name: "Stop" });

test("the basics: appearance, this device's name, then the interface's language", () => {
  localStorage.removeItem(ONBOARDING_STORAGE_KEY);
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, voiceSettings: defaultVoiceSettings() }));
  render(<App store={store} />);
  expect([...document.querySelectorAll("#wizard .wizard-basics .ui-row-label")].map((label) => label.textContent))
    .toEqual(["Appearance", "This device’s name", "Interface language"]);
});

test("the first try starts from the block's own button or the footer's, and both say Stop while it runs, each stopping it", async () => {
  transcriptionStep();
  // Not tried: the block offers it as well as the footer.
  const card = () => document.querySelector("#wizard #wizard-card-try")!;
  expect(card()).toHaveAccessibleName("Try it: speak");
  await act(async () => { fireEvent.click(card()); });
  expect(actions.tryVoiceSettings).toHaveBeenCalledWith("stt", expect.objectContaining({ keep: true }));
  // The block's button is Stop at once, not a spinner; the footer's, the step's main action, is Stop as it was.
  expect(stops().map((button) => button.id)).toEqual(["wizard-card-try", "wizard-try"]);
  expect(card()).toHaveAccessibleName("Stop");
  expect(card()).not.toHaveAttribute("aria-busy");
  expect(card().querySelector(".ui-spinner")).toBeNull();
  // Pressed, the block's Stop stops the try (a transcription's take ends with what was said), and never starts another.
  await act(async () => { fireEvent.click(card()); });
  expect(actions.tryVoiceSettings).toHaveBeenCalledTimes(1);
  expect(actions.finishVoiceTry).toHaveBeenCalledTimes(1);
  await act(async () => { fireEvent.click(document.querySelector("#wizard #wizard-try")!); });
  expect(actions.finishVoiceTry).toHaveBeenCalledTimes(2);
}, WHOLE_APP_MS);

test("Try it in the block and Try it in the footer are one action: one try each time, asked the same way, for transcription and for the voice", async () => {
  transcriptionStep();
  const footer = () => document.querySelector("#wizard #wizard-try")!;
  const card = () => document.querySelector("#wizard #wizard-card-try")!;
  // The try the step offers, as the page is asked for it: what is tried, and with what.
  const asked = () => actions.tryVoiceSettings.mock.calls.map(([task, options]) => JSON.stringify([task, options.keep, options.text ?? null, options.language ?? null, Object.keys(options).sort()]));
  // A try that fails leaves both buttons where they were (a done one leaves the block's alone), so each is pressed in turn.
  actions.tryVoiceSettings.mockRejectedValue(Object.assign(new Error("download-failed"), { code: "download-failed" }));
  for (const button of [footer, card, card, footer, card]) await act(async () => { fireEvent.click(button()); });
  expect(actions.tryVoiceSettings).toHaveBeenCalledTimes(5);
  expect(new Set(asked()).size, "transcription: the same try from either button").toBe(1);
  expect(JSON.parse(asked()[0]).slice(0, 2)).toEqual(["stt", true]);

  actions.tryVoiceSettings.mockReset();
  actions.tryVoiceSettings.mockRejectedValue(Object.assign(new Error("download-failed"), { code: "download-failed" }));
  await act(async () => { fireEvent.click(document.getElementById("wizard-stage-action")!); });
  expect(within(document.getElementById("wizard")!).getByRole("heading", { level: 2 })).toHaveTextContent("Set up voice");
  for (const button of [footer, card, card, footer, card]) await act(async () => { fireEvent.click(button()); });
  expect(actions.tryVoiceSettings).toHaveBeenCalledTimes(5);
  expect(new Set(asked()).size, "voice: the same try from either button").toBe(1);
  expect(JSON.parse(asked()[0]).slice(0, 2)).toEqual(["tts", true]);
  expect(JSON.parse(asked()[0])[2]).toEqual(expect.stringMatching(/\S/));
}, WHOLE_APP_MS);

test("preparing this computer, the setup offers no other machine in any state of the install: Back is the way there", async () => {
  let settle!: { resolve(status: unknown): void; reject(error: unknown): void };
  const install = vi.fn(() => Object.assign(new Promise((resolve, reject) => { settle = { resolve, reject }; }), { job: "prep-job" }));
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { localHost: {
    state: vi.fn(async () => ({ state: "absent" })), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null), install,
  } } } });
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "custom", choice: "agents" }));
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, localHostAvailable: true, localHostStatus: { state: "absent" }, voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" } }));
  render(<App store={store} />);
  const setup = within(document.getElementById("wizard")!);
  expect(setup.getByRole("heading", { level: 2 })).toHaveTextContent("Prepare this computer");
  const noOtherMachine = (phase: string) => {
    expect(localHostInstallController.getSnapshot().phase).toBe(phase);
    expect(setup.queryByRole("button", { name: "Connect to another machine" })).toBeNull();
    expect(setup.queryByRole("button", { name: /another machine/i })).toBeNull();
  };
  try {
    noOtherMachine("idle");
    await act(async () => { fireEvent.click(document.getElementById("wizard-prepare")!); });
    noOtherMachine("installing");
    await act(async () => { settle.reject({ key: "install.unknown", step: "download" }); await Promise.resolve(); });
    noOtherMachine("failed");
    await act(async () => { fireEvent.click(setup.getByRole("button", { name: "Retry" })); });
    await act(async () => { settle.reject({ key: "install.cancelled", step: "download" }); await Promise.resolve(); });
    noOtherMachine("cancelled");
    await act(async () => { fireEvent.click(setup.getByRole("button", { name: "Retry" })); });
    await act(async () => { settle.resolve({ state: "starting", installed: true, reachable: false }); await Promise.resolve(); });
    noOtherMachine("succeeded");
    expect(setup.getByText("Preparing this computer")).toBeInTheDocument();
  } finally { act(() => localHostInstallController.clear()); }
}, WHOLE_APP_MS);

test("an install that fails says what failed and opens I'll do it myself by itself, Retry still there; a retry hides both ways while it runs, a cancel brings them back", async () => {
  let settle!: { resolve(status: unknown): void; reject(error: unknown): void };
  const install = vi.fn(() => Object.assign(new Promise((resolve, reject) => { settle = { resolve, reject }; }), { job: "prep-job" }));
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { localHost: {
    state: vi.fn(async () => ({ state: "absent" })), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null), install,
  } } } });
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "custom", choice: "agents" }));
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, localHostAvailable: true, localHostStatus: { state: "absent" }, voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" } }));
  render(<App store={store} />);
  const setup = within(document.getElementById("wizard")!);
  const toggle = () => setup.queryByRole("button", { name: "I’ll do it myself" });
  const command = () => [...document.querySelectorAll("#wizard .ui-snippet code")].map((code) => code.textContent);
  try {
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    await act(async () => { fireEvent.click(document.getElementById("wizard-prepare")!); });
    await act(async () => { settle.reject({ key: "install.network", step: "download" }); await Promise.resolve(); });
    // What failed, in its words and at which step, as the install's panel says it; the command open under it, unasked.
    const panel = document.querySelector("#wizard .local-install-panel")!;
    expect(panel).toHaveAttribute("data-phase", "failed");
    expect(within(panel as HTMLElement).getByRole("alert")).toHaveTextContent("Downloading the service");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(command()).toEqual(["npx sidevoice@latest install"]);
    expect(document.querySelector("#wizard .prepare-here-wait")).toHaveTextContent("Waiting for the Sidevoice service…");
    // The panel's Retry is the app's way again (no second Prepare beside it); it closes like any other.
    expect(document.getElementById("wizard-prepare")).toBeNull();
    expect(setup.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    await act(async () => { fireEvent.click(toggle()!); });
    expect(command()).toEqual([]);
    await act(async () => { fireEvent.click(toggle()!); });
    await act(async () => { fireEvent.click(setup.getByRole("button", { name: "Retry" })); });
    expect(install).toHaveBeenCalledTimes(2);
    expect(toggle()).toBeNull();
    expect(command()).toEqual([]);
    // Cancelled: the app's Retry again, and the person's way as they left it (open).
    await act(async () => { settle.reject({ key: "install.cancelled", step: "download" }); await Promise.resolve(); });
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
  } finally { act(() => localHostInstallController.clear()); }
}, WHOLE_APP_MS);

test("installed here but not running, preparing this computer offers what starts it: never the install, nor its command", async () => {
  const install = vi.fn(), start = vi.fn(async () => undefined), restart = vi.fn(async () => undefined), serviceInstall = vi.fn(async () => undefined);
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { localHost: {
    state: vi.fn(async () => ({ state: "stopped-by-person" })), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null), install, start, restart, serviceInstall,
  } } } });
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "custom", choice: "agents" }));
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, localHostAvailable: true, localHostStatus: { state: "stopped-by-person", service: "launchd", reachable: false },
    voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" } }));
  render(<App store={store} />);
  const setup = within(document.getElementById("wizard")!);
  expect(setup.getByRole("heading", { level: 2 })).toHaveTextContent("Prepare this computer");
  const action = () => document.getElementById("wizard-prepare-recover")!;
  const nothingElse = () => {
    expect(document.getElementById("wizard-prepare")).toBeNull();
    expect(document.querySelector("#wizard .ui-snippet")).toBeNull();
    expect(setup.queryByRole("button", { name: "I’ll do it myself" })).toBeNull();
  };
  // Stopped: Start.
  expect(setup.getByText("The service is stopped.")).toBeInTheDocument();
  expect(action()).toHaveTextContent("Start");
  nothingElse();
  await act(async () => { fireEvent.click(action()); });
  expect(start).toHaveBeenCalledOnce();
  // Failed: Retry is a restart (contract gap #12), said as an alert.
  act(() => store.patch({ localHostStatus: { state: "failed", service: "launchd", reachable: false, failure: { key: "start.failed" } } }));
  expect(setup.getByRole("alert")).toHaveTextContent(/^The service couldn't start: /);
  expect(action()).toHaveTextContent("Retry");
  nothingElse();
  await act(async () => { fireEvent.click(action()); });
  expect(restart).toHaveBeenCalledOnce();
  // Its service not set up: Start sets it up, which starts it.
  act(() => store.patch({ localHostStatus: { state: "not-installed", service: "none", installed: false, reachable: false } }));
  expect(action()).toHaveTextContent("Start");
  await act(async () => { fireEvent.click(action()); });
  expect(serviceInstall).toHaveBeenCalledOnce();
  expect(install).not.toHaveBeenCalled();
}, WHOLE_APP_MS);

test("incompatible here, preparing this computer says so, ending on Update it:, and the install command follows", async () => {
  // The desktop app as it ships: no install of its own, so the command is shown as is (#101).
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { localHost: {
    state: vi.fn(async () => ({ state: "incompatible" })), subscribe: vi.fn(() => () => {}), pairing: vi.fn(async () => null),
    start: vi.fn(), restart: vi.fn(), serviceInstall: vi.fn(),
  } } } });
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "custom", choice: "agents" }));
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, localHostAvailable: true, localHostStatus: { state: "incompatible", service: "launchd", reachable: false },
    voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" } }));
  render(<App store={store} />);
  const setup = within(document.getElementById("wizard")!);
  const said = setup.getByText("The service on this computer isn't compatible with this version of the app. Update it:");
  expect(said.nextElementSibling).toHaveClass("prepare-here");
  expect(said.nextElementSibling!.querySelector(".ui-snippet")).toHaveTextContent("npx sidevoice@latest install");
  expect(document.getElementById("wizard-prepare-recover")).toBeNull();
}, WHOLE_APP_MS);
