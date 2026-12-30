import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, within } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore } from "../../state/room-store";
import { defaultVoiceSettings } from "../../services/voice-settings.js";
import { ONBOARDING_STORAGE_KEY } from "../../services/onboarding-state";
import type { SidevoiceActions } from "../../state/room-types";
import type { CatalogView } from "../../services/model-catalogs.js";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The first-run setup's automatic way (Recommended), as the app draws it: the choice after the machine, the screen that
 * waits for the models it asked the room for, its skip, and what the room's own card says of the downloads the setup
 * left on their way. The steps before and after, per host, are Onboarding.test.tsx's and MicrophoneStep.test.tsx's. */

const WHOLE_APP_MS = 15_000;

const catalogs = (installed: boolean, downloadBytes?: number) => [{ id: "local", name: null, status: { stale: false }, models: [
  { id: "whisper-base", family: "whisper", capabilities: ["stt"], languages: ["es", "en"], voices: [], parametersM: 1, license: "MIT", installed, builds: [{ id: "whisper-base/int8", available: true, reasons: [], installed, downloadBytes }] },
  { id: "kokoro-82m-v1.0", family: "kokoro", capabilities: ["tts"], languages: ["es"], voices: [{ id: "ef_dora", languages: ["es"] }], speed: { min: 0.5, max: 2 }, parametersM: 1, license: "MIT", installed, builds: [{ id: "kokoro/int8", available: true, reasons: [], installed, downloadBytes }] },
  { id: "smart-turn-v3", family: "smart-turn", capabilities: ["end-of-turn"], languages: [], voices: [], parametersM: 1, license: "MIT", installed, builds: [{ id: "smart-turn-v3/fp32", available: true, reasons: [], installed, downloadBytes }] },
] }] as unknown as CatalogView[];
const NUC = { fp: "fp-nuc", device_id: "d-1", urls: ["https://nuc.example"], host: "NUC", paired_at: 1_700_000_000, revoked: false };

let actions: Record<string, ReturnType<typeof vi.fn>>;
beforeEach(() => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true }));
  actions = {
    openPairing: vi.fn(), loadVoiceCatalogue: vi.fn().mockResolvedValue(undefined), editVoice: vi.fn(), cancelVoiceTry: vi.fn(),
    loadHostAgents: vi.fn().mockResolvedValue(undefined), installVoiceModel: vi.fn().mockResolvedValue(undefined), cancelVoiceInstall: vi.fn(),
    setUpRecommendedVoice: vi.fn().mockResolvedValue(undefined),
  };
  window.sidevoiceActions = actions as unknown as SidevoiceActions;
});
afterEach(() => { delete window.sidevoiceActions; vi.restoreAllMocks(); localStorage.removeItem(ONBOARDING_STORAGE_KEY); });

function room({ installed = false }: { installed?: boolean } = {}) {
  const store = createRoomStore();
  act(() => store.patch({ machinesReady: true, speechLanguage: "es", voiceSettings: defaultVoiceSettings(), voiceRecommendation: null,
    voiceCatalogue: { state: "ready", catalogs: catalogs(installed), error: "" },
    pairings: [NUC], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } }));
  render(<App store={store} />);
  return store;
}
const record = () => JSON.parse(localStorage.getItem(ONBOARDING_STORAGE_KEY)!);
const click = (element: Element) => act(async () => { fireEvent.click(element); });
const dialog = () => document.getElementById("wizard") as HTMLDialogElement;
const wizard = () => within(dialog());
const title = () => wizard().getByRole("heading", { level: 2 });
const rows = () => [...document.querySelectorAll<HTMLElement>("#wizard .ui-row")];
const enter = () => wizard().getByRole("button", { name: /Enter Sidevoice/ });

test("after the machine, the way to get the voice ready: Recommended is the default and Custom keeps today's model steps", async () => {
  room();
  expect(title()).toHaveTextContent("How do you want to get your voice ready?");
  expect(wizard().getByRole("radio", { name: /Recommended/ })).toHaveAttribute("aria-checked", "true");
  expect(wizard().getByText("You can change the models at any time in Settings.")).toBeInTheDocument();
  // Custom is today's steps, and the room is not asked to prepare anything.
  fireEvent.click(wizard().getByRole("radio", { name: /Custom/ }));
  expect(document.getElementById("wizard-mode-continue")).toHaveTextContent("Continue");
  await click(document.getElementById("wizard-mode-continue")!);
  expect(record().voice_mode).toBe("custom");
  expect(title()).toHaveTextContent("Set up transcription");
  expect(actions.setUpRecommendedVoice).not.toHaveBeenCalled();
  // Back lands on the choice again, and Recommended answered there goes to the progress.
  await click(document.querySelector("#wizard .wizard-back")!);
  expect(title()).toHaveTextContent("How do you want to get your voice ready?");
  fireEvent.click(wizard().getByRole("radio", { name: /Recommended/ }));
  expect(document.getElementById("wizard-mode-continue")).toHaveTextContent("Set up");
  await click(document.getElementById("wizard-mode-continue")!);
  expect(record().voice_mode).toBe("recommended");
  expect(title()).toHaveTextContent("Setting up Sidevoice");
}, WHOLE_APP_MS);

test("Recommended says how much it downloads once it is known, and that nothing is left to when it is all here", async () => {
  const store = room();
  act(() => store.patch({ voiceRecommendation: undefined }));
  const card = () => document.getElementById("wizard-mode-recommended")!;
  const read = (installed: boolean, bytes?: number) => act(() => store.patch({ voiceCatalogue: { state: "ready", catalogs: catalogs(installed, bytes), error: "" } }));
  read(false, 200e6);
  // The engine has not been asked what it recommends yet: nothing is claimed.
  expect(card()).not.toHaveTextContent("MB");
  act(() => store.patch({ voiceRecommendation: null }));
  expect(card()).toHaveTextContent("Download: 600 MB");
  expect(document.getElementById("wizard-mode-custom")).not.toHaveTextContent("Download");
  read(true, 200e6);
  expect(card()).toHaveTextContent("No download needed");
  read(false);
  expect(card()).not.toHaveTextContent("ownload");
}, WHOLE_APP_MS);

test("Set up waits until this device's models are read and the recommendation known, saying why; a failed read has Retry, and Custom never waits", async () => {
  const store = room();
  const go = () => document.getElementById("wizard-mode-continue")!;
  const catalogue = (state: string, extra = {}) => act(() => store.patch({ voiceCatalogue: { state, catalogs: [], error: "", ...extra } } as never));
  catalogue("loading");
  expect(go()).toHaveAttribute("aria-disabled", "true");
  expect(go()).toHaveAccessibleDescription("Loading the models…");
  await click(go());
  expect(record().voice_mode ?? null).toBeNull();
  expect(actions.setUpRecommendedVoice).not.toHaveBeenCalled();
  catalogue("failed", { error: "Couldn't read the models." });
  expect(go()).toHaveAttribute("aria-disabled", "true");
  // Its error put away, Retry stays.
  await click(document.querySelector(".wizard-mode .ui-alert-dismiss")!);
  await click(wizard().getByRole("button", { name: "Retry" }));
  expect(actions.loadVoiceCatalogue).toHaveBeenCalled();
  // Retry goes as the read starts: focus is on Set up, which says why it waits.
  catalogue("loading");
  expect(wizard().queryByRole("button", { name: "Retry" })).toBeNull();
  expect(go()).toHaveFocus();
  expect(go()).toHaveAccessibleDescription("Loading the models…");
  catalogue("failed", { error: "Couldn't read the models." });
  // Custom is not held, and its steps say the failure themselves.
  fireEvent.click(wizard().getByRole("radio", { name: /Custom/ }));
  expect(go()).not.toHaveAttribute("aria-disabled", "true");
  expect(wizard().queryByRole("button", { name: "Retry" })).toBeNull();
  fireEvent.click(wizard().getByRole("radio", { name: /Recommended/ }));
  // Read again: held until the engine has said what it recommends too. No size in this catalogue: a blank line holds nothing.
  act(() => store.patch({ voiceRecommendation: undefined }));
  catalogue("ready", { catalogs: catalogs(false) });
  expect(go()).toHaveAttribute("aria-disabled", "true");
  act(() => store.patch({ voiceRecommendation: null }));
  expect(wizard().queryByRole("button", { name: "Retry" })).toBeNull();
  expect(document.getElementById("wizard-mode-recommended")).not.toHaveTextContent("MB");
  expect(go()).not.toHaveAttribute("aria-disabled", "true");
  await click(go());
  expect(record().voice_mode).toBe("recommended");
}, WHOLE_APP_MS);

test("models that are not read, or a recommendation that never comes, offer Retry after a while; an answer that comes late is taken", async () => {
  const store = room();
  const go = () => document.getElementById("wizard-mode-continue")!;
  const retry = () => wizard().queryByRole("button", { name: "Retry" });
  const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  vi.useFakeTimers();
  try {
    act(() => store.patch({ voiceCatalogue: { state: "loading", catalogs: [], error: "" }, voiceRecommendation: undefined }));
    pass(14_000);
    expect(retry()).toBeNull();
    pass(1_000);
    expect(retry()).toBeInTheDocument();
    // Asked again, the wait starts again, with focus on Set up; still held.
    actions.loadVoiceCatalogue.mockClear();
    act(() => { fireEvent.click(retry()!); });
    expect(actions.loadVoiceCatalogue).toHaveBeenCalledTimes(1);
    expect(go()).toHaveFocus();
    expect(retry()).toBeNull();
    // The models read, but the engine does not say which it recommends: Retry too.
    act(() => store.patch({ voiceCatalogue: { state: "ready", catalogs: catalogs(false, 10e6), error: "" } }));
    pass(15_000);
    expect(retry()).toBeInTheDocument();
    expect(go()).toHaveAttribute("aria-disabled", "true");
    // It answers late, unasked: taken.
    act(() => store.patch({ voiceRecommendation: null }));
    expect(retry()).toBeNull();
    expect(go()).not.toHaveAttribute("aria-disabled", "true");
    pass(60_000);
    expect(retry()).toBeNull();
  } finally { vi.useRealTimers(); }
}, WHOLE_APP_MS);

test("Recommended waits for each model as a manual step does, by what it is for and never by its id; Skip for now asks first", async () => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "recommended" }));
  const store = room();
  await act(async () => {});
  expect(title()).toHaveTextContent("Setting up Sidevoice");
  expect(actions.setUpRecommendedVoice).toHaveBeenCalledTimes(1);
  expect(rows().map((row) => row.textContent)).toEqual(["End of turnNot downloaded", "Speech to textNot downloaded", "Text to speechNot downloaded"]);
  for (const id of ["whisper-base", "kokoro-82m-v1.0", "smart-turn-v3"]) expect(dialog()).not.toHaveTextContent(id);
  expect(enter()).toHaveAttribute("aria-disabled", "true");
  // The first model is on its way, the others wait: no step is skippable by itself, the whole wait is.
  act(() => store.patch({ voiceInstall: { task: "end-of-turn", model: "smart-turn-v3", state: "running", fraction: 0.4, error: "", details: "" },
    voiceQueue: [{ task: "stt", model: "whisper-base", state: "waiting", error: "", details: "" }, { task: "tts", model: "kokoro-82m-v1.0", state: "waiting", error: "", details: "" }] }));
  expect(within(rows()[0]).getByRole("progressbar")).toBeInTheDocument();
  // Waiting its turn it is "Not downloaded" here (D7); the room's card, which has a Download button to hold back, says it waits.
  expect(within(rows()[1]).getByText("Not downloaded")).toBeInTheDocument();
  expect(within(rows()[2]).getByText("Not downloaded")).toBeInTheDocument();
  expect(within(rows()[1]).queryByRole("button")).toBeNull();
  // Skip for now says what it loses before it goes on, and Go back stays in the screen.
  await click(wizard().getByRole("button", { name: "Skip for now" }));
  const ask = within(document.getElementById("wizard-skip-models")!);
  expect(ask.getByText("Continue without waiting?")).toBeInTheDocument();
  await click(ask.getByRole("button", { name: "Go back" }));
  expect(document.getElementById("wizard-skip-models")).toBeNull();
  expect(record().completed_at ?? null).toBeNull();
  await click(wizard().getByRole("button", { name: "Skip for now" }));
  await click(within(document.getElementById("wizard-skip-models")!).getByRole("button", { name: "Got it" }));
  expect(record().completed_at).toBeGreaterThan(0);
  expect(dialog().hasAttribute("open")).toBe(false);
}, WHOLE_APP_MS);

test("nothing counts as ready before the room has decided what to download: where the catalogue could not be read, the setup asks again once it is", async () => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "recommended" }));
  // Asked while the catalogue is not read, the room says it decided nothing (false).
  actions.setUpRecommendedVoice.mockResolvedValueOnce(false).mockResolvedValueOnce(false);
  const store = room({ installed: true });
  await act(async () => {});
  // Everything on disk already, but the setup could not decide: no Enter yet.
  expect(actions.setUpRecommendedVoice).toHaveBeenCalledTimes(1);
  expect(enter()).toHaveAttribute("aria-disabled", "true");
  act(() => store.patch({ voiceCatalogue: { state: "failed", catalogs: [], error: "Couldn't read the models.", details: "" } }));
  act(() => store.patch({ voiceCatalogue: { state: "ready", catalogs: catalogs(true), error: "" } }));
  await act(async () => {});
  expect(actions.setUpRecommendedVoice).toHaveBeenCalledTimes(3);
  expect(title()).toHaveTextContent("You’re all set — talk to your agents");
  // Decided, it is not asked again by a catalogue read after a download.
  act(() => store.patch({ voiceCatalogue: { state: "loading", catalogs: catalogs(true), error: "" } }));
  act(() => store.patch({ voiceCatalogue: { state: "ready", catalogs: catalogs(true), error: "" } }));
  await act(async () => {});
  expect(actions.setUpRecommendedVoice).toHaveBeenCalledTimes(3);
}, WHOLE_APP_MS);

test("Recommended ends where Ready does: once every model is on disk, a calm title and Enter, with no skip left", async () => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "recommended" }));
  const store = room();
  await act(async () => {});
  expect(wizard().getByRole("button", { name: "Skip for now" })).toBeInTheDocument();
  act(() => store.patch({ voiceCatalogue: { state: "ready", catalogs: catalogs(true), error: "" } }));
  expect(title()).toHaveTextContent("You’re all set — talk to your agents");
  expect(rows().every((row) => row.textContent?.endsWith("Ready"))).toBe(true);
  expect(wizard().queryByRole("button", { name: "Skip for now" })).toBeNull();
  expect(enter()).not.toHaveAttribute("aria-disabled", "true");
  await click(enter());
  expect(record().completed_at).toBeGreaterThan(0);
  expect(dialog().hasAttribute("open")).toBe(false);
}, WHOLE_APP_MS);

test("a download that failed says so on its row, with Retry asking the room for that model again", async () => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "recommended" }));
  const store = room();
  await act(async () => {});
  act(() => store.patch({ voiceQueue: [{ task: "tts", model: "kokoro-82m-v1.0", state: "failed", error: "The model could not be downloaded. Check the connection and try again.", details: "net" }] }));
  const row = rows()[2];
  expect(row).toHaveTextContent("Couldn't download Text to speech");
  expect(row).toHaveTextContent("The model could not be downloaded. Check the connection and try again.");
  await click(within(row).getByRole("button", { name: /Retry|Try again/ }));
  expect(actions.installVoiceModel).toHaveBeenCalledWith("tts");
  expect(enter()).toHaveAttribute("aria-disabled", "true");
}, WHOLE_APP_MS);

test("after skipping, the room's card shows what the setup still has on its way as waiting, with no Download to invite a second download", async () => {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ basics_done: true, voice_mode: "recommended", completed_at: 1 }));
  const store = room();
  const card = () => within(document.querySelector(".voice-setup-card") as HTMLElement);
  // Nothing on its way: each model offers its Download.
  expect(card().getAllByRole("button", { name: "Download" })).toHaveLength(2);
  // Speech to text downloads and text to speech waits its turn: neither is offered, the waiting one says so.
  act(() => store.patch({ voiceInstall: { task: "stt", model: "whisper-base", state: "running", fraction: 0.3, error: "", details: "" },
    voiceQueue: [{ task: "tts", model: "kokoro-82m-v1.0", state: "waiting", error: "", details: "" }] }));
  expect(card().queryByRole("button", { name: "Download" })).toBeNull();
  expect(card().getByText("waiting to download")).toBeInTheDocument();
  expect(card().getByRole("status")).toHaveTextContent("Text to speech: waiting to download");
  // It comes to its turn: the room says it is the running one, still no Download.
  act(() => store.patch({ voiceInstall: { task: "tts", model: "kokoro-82m-v1.0", state: "running", fraction: null, error: "", details: "" }, voiceQueue: [] }));
  const speaker = () => within(document.querySelector(".voice-setup-card")!.querySelectorAll<HTMLElement>(".voice-model")[1]);
  expect(speaker().queryByRole("button")).toBeNull();
  expect(card().getAllByRole("button", { name: "Download" })).toHaveLength(1);
  // One that failed again offers its retry, not a Download.
  act(() => store.patch({ voiceInstall: null, voiceQueue: [{ task: "tts", model: "kokoro-82m-v1.0", state: "failed", error: "The model could not be downloaded. Check the connection and try again.", details: "net" }] }));
  expect(card().getAllByRole("button")).toHaveLength(2);
  expect(card().getAllByRole("button", { name: "Download" })).toHaveLength(1);
  expect(card().getByRole("button", { name: "Try again" })).toBeInTheDocument();
  // What waits is a model's, not the slot's: another model chosen meanwhile is offered its own Download, never fetched unasked.
  act(() => store.patch({ voiceQueue: [{ task: "tts", model: "piper-es", state: "waiting", error: "", details: "" }] }));
  expect(card().getAllByRole("button", { name: "Download" })).toHaveLength(2);
}, WHOLE_APP_MS);
