import type { CatalogView } from "../services/model-catalogs.js";
import { defaultVoiceSettings } from "../services/voice-settings.js";
import { WORKING_SHOWN_AFTER_MS } from "../state/room-session-state.js";
import { emptyOnboardingRecord, type OnboardingRecord, type OnboardingStep } from "../services/onboarding-state";
import type { PairingSummary } from "../services/device-pairing.js";
import type { CrashReportsMode, UpdateMode, UpdaterStatus } from "../host";
import type { ServiceFailure } from "../features/crash-reports/service-failures";
import type { FixtureOptions } from "./log-fixtures";
import type { AgentReadinessStatus, TrialProgress } from "../state/room-types";

/* Every screen the storyboard shows (journeys.html): each a state of the real app, seeded — the room's facts, the
 * setup's record and step, and what to press once it is drawn (Settings open at a section, the transcript, a pairing
 * code entered) — with its caption. Grouped by journey; each shown on a phone and a desktop, light and dark. */

export interface Shot {
  id: string;
  caption: string;
  /** The room's facts, over the base (a device set up, paired with the NUC, in a call with three conversations). */
  facts?: Record<string, unknown>;
  /** The setup open at this step (its record as given, or the base's). */
  setup?: { step: OnboardingStep; record?: Partial<OnboardingRecord> };
  /** The desktop app's bridge, for this computer's machine (absent: a browser): its status, and `install` where the app
   *  installs Sidevoice itself — `true`, an install that runs on; `"fails"`, one that fails at its download. */
  desktop?: Record<string, unknown>;
  /** What is pressed once the page is drawn. */
  after?: (doc: Document) => void | Promise<void>;
  /** Actions the runtime would bind that do something in this shot (the rest do nothing): a try that listens, say. */
  actions?: Record<string, (...args: never[]) => unknown>;
  /** The setup's record over the base's (a device set up on this release). */
  record?: Partial<OnboardingRecord>;
  /** The variants this shot shows (VARIANTS). */
  variants?: Record<string, string>;
  /** The desktop app's updater (a release's), where it has one: its status and its mode. */
  updater?: { status: UpdaterStatus; mode?: UpdateMode };
  /** The desktop app's global shortcuts and headset (`host.shortcuts`'s status), where the shot shows them. */
  shortcuts?: Record<string, unknown>;
  /** The desktop app's floating card settings (CallControlsBridge), where the shot shows them. */
  floatingCard?: boolean;
  /** An app that sends crash reports (`host.crashReports`), with the choice and the first-run notice's flag it starts with; the
   *  service failures it has been told of; and the logs the places can be read from (`sample`, with how they behave; none: no
   *  place can be read, as is the case today). Absent: a browser, which has none of it. */
  crashReports?: { mode?: CrashReportsMode; noticeSeen?: boolean; failures?: ServiceFailure[]; logs?: { sample: FixtureOptions } | "none" };
  /** A pairing code's redemption, for the pairing shots: its refusal, in the controller's words; the addresses the code
   *  lists (its https one when absent); and an address typed in the machine's address. */
  pairRefusal?: string;
  pairUrls?: string[];
  pairAddress?: string;
  views?: ("phone" | "desktop")[];
}

export interface Journey {
  id: string;
  title: string;
  note: string;
  shots: Shot[];
}

const build = (id: string, installed = true) => ({ id, backend: "sherpa-onnx", precision: "int8", accelerator: "cpu", acceleratorClass: "cpu" as const, downloadBytes: 148e6, memoryMb: 300, available: true, reasons: [], installed });
const local = (id: string, family: string, task: string, installed = true, extra: Record<string, unknown> = {}) =>
  ({ id, family, capabilities: [task], parametersM: 74, license: "MIT", languages: ["es", "en"], voices: [], installed, builds: [build(id + "/int8", installed)], recommendedBuild: id + "/int8", ...extra });

export const CATALOGS = [
  { id: "local", name: null, status: { stale: false }, models: [
    local("whisper-base", "whisper", "stt"), local("whisper-small", "whisper", "stt", false),
    local("kokoro-82m-v1.0", "kokoro", "tts", true, { voices: [{ id: "ef_dora", languages: ["es"], gender: "female" }], speed: { min: 0.5, max: 2 } }),
    local("smart-turn-v3", "smart-turn", "end-of-turn"),
  ] },
  { id: "elevenlabs", name: "ElevenLabs", status: { stale: false }, models: [{ id: "scribe_v2", capabilities: ["stt"], languages: [], voices: [] }, { id: "eleven_flash_v2_5", capabilities: ["tts"], languages: [], voices: [] }] },
  { id: "openai", name: "OpenAI", status: { stale: false, reason: { code: "credential-missing", params: {} } }, models: [] },
] as unknown as CatalogView[];

export const NUC: PairingSummary = { fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const WORKSTATION: PairingSummary = { fp: "fp-ws", host: "Workstation", urls: [], device_id: "d-ws", paired_at: 1_700_000_000, revoked: false };
export const LAPTOP: PairingSummary = { fp: "fp-old", host: "Old laptop", urls: ["https://laptop.example"], device_id: "d-old", paired_at: 1_690_000_000, revoked: false };
export const THIS: PairingSummary = { fp: "fp-local", host: "MacBook", urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false, local: true };

const person = (thread_id: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node: "fp-nuc", machine: { host: "NUC", id: "connector-nuc" }, harness: "claude-code", engine: { model: "claude-opus-5-5", effort: "high" }, ...extra });
/** A machine's coding agents as its connector lists them: Claude Code connected, Codex to connect. */
const agentsListing = () => ({ status: "ready", error: null, busy: {}, actionErrors: {}, value: { scanned_at: Date.now(), custom: null, agents: [
  { id: "claude-code", label: "Claude Code", present: true, version: "2.4.1", registration: "connected", connect: "auto", instructions: null },
  { id: "codex", label: "Codex", present: true, version: "0.157.0", registration: "not-connected", connect: "auto", actionable: false, instructions: { command: "codex mcp add sidevoice -- sidevoice mcp", file: null, snippet: null } },
] } });
/** Connector #130's readiness is independent of MCP registration. */
const cursorReadiness = (state: "ready" | "needs_attention" | "unsupported" | "unknown_code"): AgentReadinessStatus => ({
  state: state === "unknown_code" ? "needs_attention" : state,
  reasons: state === "needs_attention" ? [{ code: "cursor.bridge_not_running", message: "Voice in the Cursor editor needs Cursor's Desktop Bridge: in Cursor, open Settings › Beta, enable “Allow CLI to access desktop agents”, then restart Cursor." }] :
    state === "unknown_code" ? [{ code: "cursor.future_code", message: "Check the new Cursor setup." }] :
      state === "unsupported" ? [{ code: "cursor.unsupported", message: "Cursor editor voice is not supported on this computer." }] : [],
});
const cursorAgentsListing = (state: "ready" | "needs_attention" | "unsupported" | "unknown_code") => {
  const listing = agentsListing();
  return { ...listing, value: { ...listing.value, agents: [...listing.value.agents,
    { id: "cursor", label: "Cursor", present: true, version: null, registration: "connected", connect: "auto", readiness: cursorReadiness(state) }] } };
};
const showCursorReadinessInSettings = async (doc: Document) => {
  openSettings("machines")(doc);
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (!doc.querySelector<HTMLElement>(".host-agent-readiness")?.getClientRects().length) {
    doc.querySelector<HTMLElement>('.machine-entry[data-machine="local-host"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  doc.querySelector<HTMLElement>(".host-agent-readiness-toggle")?.click();
};
const REPLY = "I ran the tests: two fail in the settings pane, both about the Save button that no longer exists. Shall I update them?";
/** A reply longer than a page of the stage's bubble, to see its pages follow the voice. */
export const LONG_REPLY = "I went through the settings pane: every toggle saves again, and the one for automatic updates had lost its listener " +
  "in yesterday's refactor, so I put it back and added a test that flips it and reloads. The whole suite passes. Shall I open the pull request?";

/** A device set up, paired with the NUC, in a call on "sidevoice-web" with two other conversations. */
export const BASE_FACTS: Record<string, unknown> = {
  machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  ws: {}, sessionId: "s1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
  people: [person("t-web", "sidevoice-web"), person("t-release", "release", { harness: "codex", engine: { model: "gpt-6-astra", effort: "medium" } }),
    person("t-notes", "notes", { harness: "cursor", reach: { state: "holding" } })],
  harness: {},
  hostAgents: { "fp-nuc": agentsListing(), "fp-local": agentsListing(), "fp-ws": agentsListing() },
  history: [
    { segment: "h-1", thread: "fp-nuc|t-web", role: "user", text: "Can you run the tests and tell me what fails?", name: "", time: Date.now() - 60_000, session: "s1", seq: 1, delivery: "read" },
    { segment: "h-2", thread: "fp-nuc|t-web", role: "assistant", text: REPLY, name: "sidevoice-web", time: Date.now() - 30_000, session: "s1", seq: 2, audio: "played" },
  ],
  voiceSettings: { ...defaultVoiceSettings(), end_of_turn: "smart-turn" },
  voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" },
  providerKeys: { elevenlabs: true, openai: false },
  localHostStatus: { state: "absent" },
  speechLanguage: "en",
};

const DONE: Partial<OnboardingRecord> = { basics_done: true, choice: "remote", agents_done: true, turn_done: true, completed_at: 1 };
const openSettings = (section: string) => (doc: Document) => {
  (doc.defaultView as unknown as { __journeyStore: { patch(facts: unknown): void } }).__journeyStore.patch({ settingsSection: section, settingsLevel: "page" });
  // Modal, as the runtime opens it: above the room's header; on a phone at the section's page, as an opening asked for.
  const dialog = doc.getElementById("language-settings") as HTMLDialogElement | null;
  if (dialog && !dialog.open) dialog.showModal();
};
const press = (id: string) => (doc: Document) => { doc.getElementById(id)?.click(); };
/** New conversation pressed, where it shows: at the list's foot on a desktop, in a phone's header. */
const openNewConversation = (doc: Document) => {
  const shown = [...doc.querySelectorAll<HTMLElement>(".sidebar-new button, .room-header .header-new")].find((button) => {
    const box = button.getBoundingClientRect();
    return box.width > 0 && box.top >= 0 && box.bottom <= (doc.defaultView?.innerHeight ?? 0);
  });
  shown?.click();
};
/** A reply of the agent's arriving once the page is drawn, after the transcript has marked the rest seen. */
const arrives = (text: string) => (doc: Document) => {
  const history = BASE_FACTS.history as Record<string, unknown>[];
  const reply = { ...history[1], segment: "h-3", text, time: Date.now(), seq: 3 };
  (doc.defaultView as unknown as { __journeyStore: { patch(facts: unknown): void } }).__journeyStore.patch({ history: [...history, reply] });
};
/** What `id` opens, opened (a disclosure: DisclosureButton). */
const disclose = (id: string) => (doc: Document) => { doc.querySelector<HTMLElement>(`[aria-controls="${id}"][aria-expanded="false"]`)?.click(); };
const running = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const localBridge = (status: Record<string, unknown>) => ({ state: status, pairingCode: true });
const stopped = { ...running, state: "stopped-by-person", reachable: false, installed: false, service: "none" };
/** No machine yet, and the pairing dialog open. */
const PAIRING = { pairings: [], callNode: null, machineLinks: {}, pairingOpen: true };
/** The catalogues with the models `ids` not on this device yet. */
export const absent = (...ids: string[]) => ({ voiceCatalogue: { state: "ready", error: "", catalogs: CATALOGS.map((catalog) => ({ ...catalog, models: catalog.models.map((model) => !ids.includes(model.id) ? model
  : { ...model, installed: false, builds: model.builds?.map((entry) => ({ ...entry, installed: false })) }) })) } });
const never = () => new Promise(() => {});
/** Transcription from a provider whose key is not kept yet. */
const KEYLESS = { voiceSettings: { ...defaultVoiceSettings(), stt: { catalog: "openai", model: "", language: null } } };
/** The voice steps' tries, as the runtime's actions would run them: listening (the level up) or playing (half the
 *  sentence heard) until the shot ends, or done — what was heard, how quick. */
const TRIES = {
  starting: { tryVoiceSettings: () => never() },
  listening: { tryVoiceSettings: (_task: string, progress: TrialProgress) => { progress.onListening?.(); progress.onLevel?.(0.5); return never(); } },
  playing: { tryVoiceSettings: (_task: string, progress: TrialProgress) => { progress.onListening?.(); progress.onProgress?.({ from: 0, to: 24 }); return never(); } },
  heard: { tryVoiceSettings: async (task: string) => task === "stt"
    ? { text: "Hello, can you hear me?", timings: { ready_ms: 300, recognition_ms: 420 } } : { timings: { ready_ms: 300, first_sound_ms: 320 } } },
};
/** The end of turn's try: listening until the shot ends, or a turn whose end it decided 0.9 s into the silence. */
const TURN_TRIES = {
  listening: { tryTurnSettings: (progress: TrialProgress) => { progress.onTurnStep?.({ step: "listening", again: false }); progress.onLevel?.(0.5); return never(); } },
  heard: { tryTurnSettings: (progress: TrialProgress) => {
    progress.onTurnStep?.({ step: "heard", text: "Can you look at the failing test? I think it's the reconnect one.", endpoint_silence_ms: 900 });
    // Decided, the try is stopped (cancelVoiceTry): it ends cancelled, with the turn it heard.
    return new Promise((_, reject) => setTimeout(() => reject({ code: "trial-cancelled" }), 0));
  } },
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Settings at Crash reports, its rows opened as asked (the setting's preview, the logs). */
const crashReportsOpen = (...open: ("report" | "logs")[]) => async (doc: Document) => {
  openSettings("crash-reports")(doc);
  await wait(100);
  const toggles = doc.querySelectorAll<HTMLElement>(".crash-disclosure");
  if (open.includes("report")) toggles[0]?.click();
  if (open.includes("logs")) toggles[1]?.click();
  // The lines (or what says there are none) drawn: the places are read, not at once on a busy machine.
  for (let tries = 0; open.includes("logs") && tries < 60 && !doc.querySelector("#pane-crash-reports .logview, #pane-crash-reports .logs-status-box, #pane-crash-reports .logs-offline"); tries++) await wait(50);
  await wait(150);
  // The viewer at the top of the page, where the log is to be seen whole.
  doc.querySelector<HTMLElement>("#pane-crash-reports .logs-viewer")?.scrollIntoView({ block: "start" });
};
/** A text typed into a field, as React hears it. */
const typeInto = (field: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
};
/** The logs' places: this device, the NUC (answering) and an old laptop (not). */
const LOG_MACHINES = { pairings: [NUC, LAPTOP], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" }, [LAPTOP.fp]: { reach: "away", via: "" } } };
const APP_RUNNING = { desktop: localBridge(running), facts: { ...LOG_MACHINES, pairings: [THIS, ...LOG_MACHINES.pairings], localHostStatus: running, localHostAvailable: true,
  machineLinks: { ...LOG_MACHINES.machineLinks, [THIS.fp]: { reach: "ok", via: "node" } } } };
const SAMPLE_LOGS = { sample: {} };
const FAILURES: ServiceFailure[] = [
  { id: "f-1", piece: "connector", machine: null, code: "connector.process_exited", at: new Date(2026, 10, 14, 14, 32, 4).getTime(), version: "0.21.0", exit: { code: 101 } },
  { id: "f-2", piece: "core", machine: "fp-nuc", code: "core.panic", at: new Date(2026, 10, 14, 14, 32, 51).getTime(), version: "0.9.3", exit: { code: 101 } },
  // The connector failed twice more: the same piece, place and code, so one strip with its count.
  { id: "f-3", piece: "connector", machine: null, code: "connector.process_exited", at: new Date(2026, 10, 14, 14, 33, 40).getTime(), version: "0.21.0", exit: { code: 101 } },
  { id: "f-4", piece: "connector", machine: null, code: "connector.process_exited", at: new Date(2026, 10, 14, 14, 35, 12).getTime(), version: "0.21.0", exit: { code: 101 } },
];

export const JOURNEYS: Journey[] = [
  { id: "first-run", title: "First run", note: "The setup, step by step, on a device that has none yet.", shots: [
    { id: "w0", caption: "The basics: appearance (System), the interface's language and the one you speak (Automatic).", setup: { step: "W0", record: {} } },
    { id: "w1", caption: "Where you use your agents: this computer preselected in the desktop app; another machine.", setup: { step: "W1", record: { basics_done: true } }, desktop: localBridge({ state: "absent" }) },
    { id: "w2", caption: "Prepare this computer: the app installs Sidevoice here (its progress in place); under it, I'll do it myself, closed.", setup: { step: "W2", record: { basics_done: true, choice: "agents" } },
      desktop: { ...localBridge({ state: "absent" }), install: true } },
    { id: "w2-manual", caption: "I'll do it myself, opened: the command to run here (or an agent runs it); on by itself once this computer answers.", setup: { step: "W2", record: { basics_done: true, choice: "agents" } },
      desktop: { ...localBridge({ state: "absent" }), install: true }, after: disclose("wizard-prepare-manual") },
    { id: "w2-failed", caption: "The app's install failed: what failed and Retry, and I'll do it myself opened by itself.", setup: { step: "W2", record: { basics_done: true, choice: "agents" } },
      desktop: { ...localBridge({ state: "absent" }), install: "fails" }, after: press("wizard-prepare") },
    { id: "w2-command", caption: "Where the app does not install Sidevoice: the command alone, shown as it is.", setup: { step: "W2", record: { basics_done: true, choice: "agents" } }, desktop: localBridge({ state: "absent" }) },
    { id: "w2-stopped", caption: "Prepare this computer, installed but stopped: Start, not the command.", setup: { step: "W2", record: { basics_done: true, choice: "agents" } },
      desktop: localBridge(stopped), facts: { localHostStatus: stopped, localHostAvailable: true } },
    { id: "w3", caption: "Ready here: the agents on this computer, Connect or Disconnect each.", setup: { step: "W3", record: { basics_done: true, choice: "agents" } }, desktop: localBridge(running),
      facts: { pairings: [THIS], callNode: null, machineLinks: { [THIS.fp]: { reach: "ok", via: "node" } }, localHostStatus: running, localHostAvailable: true } },
    { id: "w3-cursor-bridge", caption: "Cursor readiness on the shared onboarding agent card.", setup: { step: "W3", record: { basics_done: true, choice: "agents" } }, desktop: localBridge(running),
      facts: { pairings: [THIS], callNode: null, machineLinks: { [THIS.fp]: { reach: "ok", via: "node" } }, localHostStatus: running, localHostAvailable: true,
        hostAgents: { [THIS.fp]: cursorAgentsListing("needs_attention") } }, after: async (doc) => {
          await new Promise((resolve) => setTimeout(resolve, 100));
          doc.querySelector<HTMLElement>("#wizard .host-agent-readiness-toggle")?.click();
        } },
    { id: "w2r", caption: "Another machine: how to prepare it, then its one-time code.", setup: { step: "W2r", record: { basics_done: true, choice: "remote" } }, facts: { pairings: [], callNode: null, machineLinks: {} } },
    { id: "wm", caption: "How to get the voice ready: Recommended (preselected) or Custom, and the caption that it can be changed in Settings.", setup: { step: "WM", record: { basics_done: true, choice: "remote" } } },
    { id: "wp", caption: "Recommended, waiting: one row per model, the end of turn first; the first downloads, the others wait their turn. Skip for now asks first.", setup: { step: "WP", record: { basics_done: true, choice: "remote", voice_mode: "recommended" } },
      facts: { ...absent("smart-turn-v3", "whisper-base", "kokoro-82m-v1.0"), voiceInstall: { task: "end-of-turn", model: "smart-turn-v3", state: "running", fraction: 0.4, error: "", details: "" },
        voiceQueue: [{ task: "stt", model: "whisper-base", state: "waiting", error: "", details: "" }, { task: "tts", model: "kokoro-82m-v1.0", state: "waiting", error: "", details: "" }] } },
    { id: "wp-ready", caption: "Recommended, every model ready: a calm title and Enter Sidevoice, no skip left.", setup: { step: "WP", record: { basics_done: true, choice: "remote", voice_mode: "recommended" } } },
    { id: "w4", caption: "Transcription, its model not downloaded yet: the try's block already there, its button and the footer's waiting for the model, saying why.", setup: { step: "W4", record: { basics_done: true, choice: "remote" } },
      facts: { voiceSettings: { ...defaultVoiceSettings(), stt: { catalog: "local", model: "whisper-small", language: null } } } },
    { id: "w4-ready", caption: "Transcription, its model ready: Try it in the try's block and in the footer — recommended, not required.", setup: { step: "W4", record: { basics_done: true, choice: "remote" } } },
    { id: "w4-starting", caption: "Transcription, getting ready: the block's button is Stop from the moment it is pressed, as the footer's is.", setup: { step: "W4", record: { basics_done: true, choice: "remote" } },
      actions: TRIES.starting, after: press("wizard-try") },
    { id: "w4-listening", caption: "Transcription, listening: the level moving, the take's bar filling; Stop in the block and in the footer.", setup: { step: "W4", record: { basics_done: true, choice: "remote" } },
      actions: TRIES.listening, after: press("wizard-try") },
    { id: "w4-heard", caption: "Transcription, tried: what was heard and how quick, Speak again in the block; Continue.", setup: { step: "W4", record: { basics_done: true, choice: "remote" } },
      actions: TRIES.heard, after: press("wizard-try") },
    { id: "w4-keyless", caption: "Transcription from a provider without its key: its key's line says it (the badge, Connect), the Model dropdown is disabled, and there is no Continue — only skipping, or the key, goes on.",
      setup: { step: "W4", record: { basics_done: true, choice: "remote" } }, facts: KEYLESS },
    { id: "w4v-absent", caption: "Voice, its model not downloaded yet: the try's block already there, waiting for the model, saying why.", setup: { step: "W4v", record: { basics_done: true, choice: "remote" } },
      facts: absent("kokoro-82m-v1.0") },
    { id: "w4v", caption: "Voice: a sentence to hear, editable; Try it in the try's block and in the footer.", setup: { step: "W4v", record: { basics_done: true, choice: "remote" } } },
    { id: "w4v-playing", caption: "Voice, playing: the sentence lit as it is heard; Stop in the block and in the footer.", setup: { step: "W4v", record: { basics_done: true, choice: "remote" } },
      actions: TRIES.playing, after: press("wizard-try") },
    { id: "w4v-heard", caption: "Voice, tried: how quick its first sound was, Play again in the block; Continue.", setup: { step: "W4v", record: { basics_done: true, choice: "remote" } },
      actions: TRIES.heard, after: press("wizard-try") },
    { id: "w5-absent", caption: "When your turn ends, Smart's model not downloaded yet: the try's block already there, waiting for it, saying why.", setup: { step: "W5", record: { basics_done: true, choice: "remote" } },
      facts: absent("smart-turn-v3") },
    { id: "w5", caption: "When your turn ends: Smart (recommended) or Silence, patience with its timings; Try it in the try's block and in the footer.", setup: { step: "W5", record: { basics_done: true, choice: "remote" } } },
    { id: "w5-listening", caption: "When your turn ends, listening: talk as you would to the agent; the footer's Stop is the one.", setup: { step: "W5", record: { basics_done: true, choice: "remote" } },
      actions: TURN_TRIES.listening, after: press("wizard-try") },
    { id: "w5-heard", caption: "When your turn ends, tried: when it decided you had finished; Continue.", setup: { step: "W5", record: { basics_done: true, choice: "remote" } },
      actions: TURN_TRIES.heard, after: press("wizard-try") },
    { id: "w6", caption: "Ready: into the room.", setup: { step: "W6", record: { basics_done: true, choice: "remote", turn_done: true } } },
  ] },
  { id: "pairing", title: "Pairing a machine", note: "The code pasted in this device; what it says when the code cannot be used.", shots: [
    { id: "pair-open", caption: "Pairing: paste the code the machine gave.", facts: PAIRING },
    { id: "pair-expired", caption: "The code expired or was used: run pair-device again.", facts: PAIRING, pairRefusal: "The code expired" },
    { id: "pair-unreachable", caption: "The code's addresses did not answer: its address is asked for.", facts: PAIRING, pairRefusal: "unreachable" },
    { id: "pair-insecure", caption: "Plain http written to another computer's address: said under the address, nothing sent.", facts: PAIRING, pairRefusal: "address-insecure", pairAddress: "http://203.0.113.5:8768" },
    { id: "pair-used", caption: "The code was already used: maybe by somebody else, and what to do then.", facts: PAIRING, pairRefusal: "code-used" },
    { id: "pair-untrusted", caption: "Something else answered in the machine's place: nothing sent, and no way on.", facts: PAIRING, pairRefusal: "machine-untrusted" },
    { id: "pair-uncertified", caption: "A public name with no valid certificate: nothing sent; use the IP address, or put HTTPS in front.", facts: PAIRING, pairRefusal: "machine-uncertified" },
    { id: "pair-unencrypted", caption: "It answered without encryption: nothing sent, update Sidevoice there; no way to go on without it.", facts: PAIRING, pairRefusal: "machine-unencrypted" },
    { id: "pair-proxy", caption: "A public name typed: the server there can read what passes.", facts: PAIRING, pairRefusal: "code-expired", pairAddress: "mac.example" },
  ] },
  { id: "room", title: "The room", note: "The call with a conversation on the stage, and around it.", shots: [
    { id: "no-machine", caption: "No machine yet: connect one.", facts: { pairings: [], callNode: null, machineLinks: {} } },
    { id: "no-conversation", caption: "In the room, no conversation on the stage: choose one.", facts: { roomBinding: null, people: [] } },
    { id: "titles", caption: "Titles as the agents gave them, built one way: one line, no quotes, no part naming the harness or the model (its icon and the stage's badge say them); cut with an ellipsis, whole on hover.",
      facts: { roomBinding: { thread_id: "t-web", title: "Sidevoice: supervisión", binding_id: "b1" }, people: [person("t-web", "Sidevoice: supervisión"),
        person("t-release", "Codex — release notes for 0.3 (gpt-6-astra)", { harness: "codex", engine: { model: "gpt-6-astra", effort: "medium" } }),
        person("t-review", "\"Review of PR #109: every language and the end-of-turn try\"", { harness: "claude-code" }), person("t-notes", "notes (Cursor)", { harness: "cursor", reach: { state: "holding" } })] } },
    { id: "conversations", caption: "A conversation on the stage; the others beside it (a phone: from the header).", facts: {} },
    // sidevoice-web#645: the list open, and collapsed to its rail (its control in the logo's slot).
    { id: "conversations-open", caption: "The list open: the control to collapse it at the logo row's end.", views: ["desktop" as const],
      after: (doc: Document) => { if (!doc.querySelector("#conversations[data-collapsed]")) return; doc.querySelector<HTMLElement>("[data-conversations-toggle]")?.click(); } },
    { id: "conversations-rail", caption: "The list collapsed to its rail: the control to expand it in the logo's slot.", views: ["desktop" as const],
      after: (doc: Document) => { if (doc.querySelector("#conversations[data-collapsed]")) return; doc.querySelector<HTMLElement>("[data-conversations-toggle]")?.click(); } },
    { id: "new-conversation", caption: "New conversation: the page cannot start one, so it says what to tell the agent, the phrase ready to copy.", after: openNewConversation },
    { id: "speaking", caption: "The agent speaking: its words as they are said.", facts: { botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [
      ...(BASE_FACTS.history as unknown[]).slice(0, 1), { ...(BASE_FACTS.history as Record<string, unknown>[])[1], audio: "playing" }] } },
    { id: "speaking-long", caption: "A long reply: three lines at a time, its pages following the voice, the end of the page before fading above.",
      facts: { botLive: true, karaokeState: { segment: "h-3", from: 160, to: 200 }, history: [...(BASE_FACTS.history as unknown[]),
        { segment: "h-3", thread: "fp-nuc|t-web", role: "assistant", text: LONG_REPLY, name: "sidevoice-web", time: Date.now() - 5_000, session: "s1", seq: 3, audio: "playing" }] } },
    { id: "working", caption: "The agent working, for longer than the 3 s Working waits before it shows.", facts: { harness: { "fp-nuc|t-web": true }, workingSince: { "fp-nuc|t-web": 0 }, now: WORKING_SHOWN_AFTER_MS } },
    { id: "working-transcript", caption: "The agent working, in the transcript: its status dot (purple, blinking), then Working and one static ellipsis.", facts: { harness: { "fp-nuc|t-web": true }, workingSince: { "fp-nuc|t-web": 0 }, now: WORKING_SHOWN_AFTER_MS }, after: press("transcript-toggle") },
    { id: "working-soon", caption: "The agent busy for less than 3 s: nothing says Working yet, so a quick back-and-forth never flashes it.", facts: { harness: { "fp-nuc|t-web": true }, workingSince: { "fp-nuc|t-web": 0 }, now: WORKING_SHOWN_AFTER_MS - 1000 } },
    { id: "listening", caption: "You speaking: your turn, as it is heard.", facts: { userLive: true, userTurn: { id: "u", segment: "u", thread: "fp-nuc|t-web" }, pendingPhase: "listening" } },
    { id: "transcribing", caption: "Your turn being transcribed: the same five bars blink, no word.", facts: { userLive: false, userTurn: { id: "u", segment: "u", thread: "fp-nuc|t-web" }, pendingPhase: "transcribing" } },
    { id: "transcript", caption: "The transcript open.", after: press("transcript-toggle") },
    { id: "transcript-listening", caption: "You speaking, in the transcript: your turn's pill, its bars following your voice.",
      facts: { userLive: true, userTurn: { id: "u", segment: "u", thread: "fp-nuc|t-web" }, pendingPhase: "listening" }, after: press("transcript-toggle") },
    { id: "transcript-transcribing", caption: "Your turn being transcribed, in the transcript: the same pill, its five bars blinking.",
      facts: { userLive: true, userTurn: { id: "u", segment: "u", thread: "fp-nuc|t-web" }, pendingPhase: "transcribing" }, after: press("transcript-toggle") },
    { id: "turn-manual-heard", caption: "A written reply heard through manual replay keeps its original delivery record without a current not-played mark.",
      facts: { history: [...(BASE_FACTS.history as unknown[]), { segment: "turn-manual-heard", thread: "fp-nuc|t-web", role: "assistant", text: "I found the failing setting and fixed it.", name: "sidevoice-web", time: Date.now(), session: "s1", seq: 3, audio: "text_only", audio_reason: "voice_off", heard_chars: 41, hearing: "heard", globally_heard: true, replayable: false }] },
      after: press("transcript-toggle") },
    { id: "turn-hearing-marks", caption: "Confirmed partial and not-heard replies.",
      facts: { history: [...(BASE_FACTS.history as unknown[]),
        { segment: "turn-partial", thread: "fp-nuc|t-web", role: "assistant", text: "I found the failing setting and fixed it.", name: "sidevoice-web", time: Date.now() - 3_000, session: "s1", seq: 3, audio: "interrupted", hearing: "partial", heard_chars: 20, replayable: true },
        { segment: "turn-not-heard", thread: "fp-nuc|t-web", role: "assistant", text: "The next result arrived with the agents muted.", name: "sidevoice-web", time: Date.now() - 2_000, session: "s1", seq: 4, audio: "text_only", audio_reason: "agents_muted", hearing: "not_heard", replayable: true }] },
      after: press("transcript-toggle") },
    { id: "turn-unavailable-audience", caption: "A reply saved while this device was in another conversation or disconnected states the recorded reason.",
      facts: { history: [...(BASE_FACTS.history as unknown[]),
        { segment: "turn-inactive", thread: "fp-nuc|t-web", role: "assistant", text: "I have the result for this conversation.", name: "sidevoice-web", time: Date.now() - 1_000, session: "s1", seq: 3, audio: "text_only", audio_reason: "inactive_conversation", hearing: "not_heard", globally_heard: false, replayable: true },
        { segment: "turn-disconnected", thread: "fp-nuc|t-web", role: "assistant", text: "The result arrived while your call was away.", name: "sidevoice-web", time: Date.now(), session: "s1", seq: 4, audio: "text_only", audio_reason: "disconnected", hearing: "not_heard", globally_heard: false, replayable: true }] },
      after: press("transcript-toggle") },
    { id: "transcript-unread", caption: "A reply arrived while the transcript was closed: a dot on its button.", after: arrives("Both tests pass now. Shall I push the fix?") },
  ] },
  { id: "settings", title: "Settings", note: "Each section, applied as it changes (no Save).", shots: [
    { id: "s-general", caption: "General: language and appearance.", after: openSettings("general") },
    { id: "s-transcription", caption: "Transcription: source and model, the model prepared in place.", after: openSettings("transcription") },
    { id: "s-transcription-keyless", caption: "Transcription from a provider without its key: its key's line says it (the badge, Connect), the Model dropdown is disabled.", facts: KEYLESS, after: openSettings("transcription") },
    { id: "s-voice", caption: "Voice.", after: openSettings("voice") },
    { id: "s-call", caption: "Call: end of turn and patience (with their timings), the thinking sound, the screen.", after: openSettings("call") },
    { id: "s-floating-card", caption: "Floating card (the desktop app): its style with a still preview of each, its starting size, its first corner, the controls always shown, and a reset.", floatingCard: true, views: ["desktop"], after: openSettings("floating-card") },
    { id: "s-shortcuts", caption: "Shortcuts in a browser with a keyboard: only the keys inside Sidevoice, each recorded in the same field.", views: ["desktop"], after: openSettings("shortcuts") },
    { id: "s-shortcuts-desktop", caption: "Shortcuts in the desktop app: anywhere on the computer (with a single key and its permission), the headset's buttons, and inside Sidevoice.", views: ["desktop"],
      shortcuts: { shortcuts: {
        holdToTalk: { accelerator: "Fn:hold", label: "Fn", state: "needsPermission", alternatives: [], voiceOver: false },
        mute: { accelerator: "Ctrl+Alt+Shift+M", label: "Ctrl+Alt+Shift+M", state: "on", alternatives: [], voiceOver: false },
        oneTurn: { accelerator: null, label: null, state: "off", alternatives: [], voiceOver: false } },
        permission: { kind: "inputMonitoring", state: "notAsked" }, headset: { press: "mute", doublePress: "skip", outsideCall: "leave" } },
      after: openSettings("shortcuts") },
    { id: "s-shortcuts-phone", caption: "Shortcuts on an Android phone: the host (the mobile app) reports the headset alone, both presses with every action, so only Single press and Double press show; no keys of the page's own, whatever the device.", views: ["phone"],
      shortcuts: { shortcuts: {}, permission: null, inApp: false, headset: { press: "mute", doublePress: "oneTurn", outsideCall: "leave",
        actions: { press: ["mute", "oneTurn", "skip", "none"], doublePress: ["mute", "oneTurn", "skip", "none"] } } },
      after: openSettings("shortcuts") },
    { id: "s-shortcuts-iphone", caption: "Shortcuts on an iPhone (no CallKit): no double press reaches the app, and the single press is the system's Press to Mute alone: its usual row, disabled on Mute, with a note saying why.", views: ["phone"],
      shortcuts: { shortcuts: {}, permission: null, inApp: false, headset: { press: "mute", doublePress: null, outsideCall: "leave", actions: { press: ["mute"] } } },
      after: openSettings("shortcuts") },
    { id: "s-shortcuts-phone-older", caption: "Shortcuts on a phone whose app predates the granular report (iOS TestFlight 61): both rows with every action, and the note on the playback card, as before.", views: ["phone"],
      shortcuts: { shortcuts: {}, permission: null, inApp: false, headset: { press: "mute", doublePress: "oneTurn", outsideCall: "leave", nonDefaultAddsCard: true } },
      after: openSettings("shortcuts") },
    { id: "s-shortcuts-phone-system", caption: "Shortcuts on a phone while the system's call holds the headset: the rows stay, read-only, and say the system mutes.", views: ["phone"],
      shortcuts: { shortcuts: {}, permission: null, inApp: false, headset: { press: "mute", doublePress: "none", outsideCall: "leave", managedBySystem: true } },
      after: openSettings("shortcuts") },
    { id: "s-providers-none", caption: "Providers: none connected.", facts: { providerKeys: { elevenlabs: false, openai: false } }, after: openSettings("providers") },
    { id: "s-providers", caption: "Providers: one connected, one to connect.", after: openSettings("providers") },
    { id: "s-providers-error", caption: "Providers: a key the provider refused, in its words.", facts: { voiceCatalogue: { state: "ready", error: "", catalogs: CATALOGS.map((c) => c.id === "elevenlabs" ? { ...c, status: { stale: false, reason: { code: "credential-rejected" }, detail: "invalid_api_key" } } : c) } }, after: openSettings("providers") },
    { id: "s-this-computer-prepare", caption: "This device, not prepared yet: the setup's two ways, the app's Prepare and I'll do it myself.", desktop: { ...localBridge({ state: "absent" }), install: true },
      facts: { localHostAvailable: true, inApp: true }, after: openSettings("this-computer") },
    { id: "s-machine-local", caption: "Machines: this computer, running — its service, agents, devices.", desktop: localBridge(running),
      facts: { pairings: [THIS, NUC], machineLinks: { [THIS.fp]: { reach: "ok", via: "node" }, [NUC.fp]: { reach: "ok", via: "node" } }, localHostStatus: running, localHostAvailable: true }, after: openSettings("machines") },
    ...(["ready", "needs_attention", "unsupported", "unknown_code"] as const).map((state) => ({
      id: `s-cursor-readiness-${state}`, caption: `Cursor readiness: ${state}.`, desktop: localBridge(running),
      facts: { pairings: [THIS], machineLinks: { [THIS.fp]: { reach: "ok", via: "node" } }, localHostStatus: running, localHostAvailable: true,
        hostAgents: { [THIS.fp]: cursorAgentsListing(state) } }, after: showCursorReadinessInSettings,
    })),
    { id: "s-machine-stopped", caption: "Machines: this computer, stopped — Start brings it back.", desktop: localBridge(stopped),
      facts: { pairings: [THIS, NUC], localHostStatus: stopped, localHostAvailable: true }, after: openSettings("machines") },
    { id: "s-machine-remote", caption: "Machines: a remote machine, connected.", facts: { pairings: [NUC, WORKSTATION, LAPTOP], machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } } }, after: openSettings("machines") },
    { id: "s-machine-offline", caption: "Machines: a remote machine that does not answer.", facts: { pairings: [LAPTOP, NUC], callNode: null, machineLinks: { [LAPTOP.fp]: { reach: "away", via: "" }, [NUC.fp]: { reach: "ok", via: "node" } } }, after: openSettings("machines") },
    { id: "s-machine-revoked", caption: "Machines: a machine that no longer knows this device.", facts: { pairings: [{ ...NUC, revoked: true }], callNode: null, machineLinks: { [NUC.fp]: { reach: "revoked", via: "" } } }, after: openSettings("machines") },
    { id: "s-advanced", caption: "Advanced: memory when idle, the downloaded models, reset, the build.", facts: { modelsRemovable: true }, after: openSettings("advanced") },
  ] },
  { id: "crash-reports", title: "Crash reports and logs", note: "Where the app sends them (the desktop and mobile apps; a browser sends none): the one setting, what a report holds, the logs of this device and of each machine, the one-line notice once, and a service that failed told as any failure is.", shots: [
    { id: "cr-section", caption: "Settings › Crash reports: Send automatically (the default) with See what is sent under its words, then Logs with their advice and See logs; both closed.",
      crashReports: { logs: "none" }, after: openSettings("crash-reports") },
    { id: "cr-report", caption: "See what is sent, opened: the fields of a report, an example of each, and what is never sent. Opens with no line above it.",
      crashReports: { logs: "none" }, after: crashReportsOpen("report") },
    { id: "cr-never", caption: "Don't send chosen: its words say nothing is sent, and the preview stays one press away.", crashReports: { mode: "never", logs: "none" }, after: crashReportsOpen() },
    { id: "cr-logs", caption: "See logs, opened on this device: its tabs (this device, then each machine), the search and Filters, the lines as the file has them (a panic with its backtrace in full), how many, how many to ask for, Copy and Open folder.",
      crashReports: { logs: SAMPLE_LOGS }, ...APP_RUNNING, after: crashReportsOpen("logs") },
    { id: "cr-logs-filters", caption: "Filters: the level as cards with counts, the pieces as chips with counts, what is left in sight; what is on shows under the search as chips that come off.", views: ["desktop"],
      crashReports: { logs: SAMPLE_LOGS }, ...APP_RUNNING, after: async (doc) => {
        await crashReportsOpen("logs")(doc);
        doc.querySelector<HTMLElement>("#pane-crash-reports .logs-row button")?.click();
        await wait(150);
        doc.querySelector<HTMLElement>('.logs-pop [role=radio][data-level=warn]')?.click();
        await wait(50);
        [...doc.querySelectorAll<HTMLElement>(".logs-pop .logs-chip")].find((chip) => chip.textContent?.startsWith("Connector"))?.click();
        await wait(150);
      } },
    { id: "cr-logs-search-empty", caption: "A search nothing matches: the log says so, and Clear filters brings the lines back.", views: ["desktop"],
      crashReports: { logs: SAMPLE_LOGS }, ...APP_RUNNING, after: async (doc) => {
        await crashReportsOpen("logs")(doc);
        typeInto(doc.querySelector<HTMLInputElement>("#pane-crash-reports [role=searchbox]")!, "no such text");
        await wait(250);
      } },
    { id: "cr-logs-away", caption: "Scrolled up from the end: the log keeps its place, and the chat's way back to the latest floats over it, with a dot once new lines have come.", views: ["desktop"],
      crashReports: { logs: { sample: { liveEveryMs: 300 } } }, ...APP_RUNNING, after: async (doc) => {
        await crashReportsOpen("logs")(doc);
        const log = doc.querySelector<HTMLElement>("#pane-crash-reports .logview");
        if (log) { log.scrollTop = Math.max(0, log.scrollHeight / 2); log.dispatchEvent(new Event("scroll")); }
        await wait(1000);
      } },
    { id: "cr-logs-offline", caption: "A machine that is not connected: its tab says so and its logs will appear when it reconnects (the app keeps none of them).", views: ["desktop"],
      crashReports: { logs: SAMPLE_LOGS }, ...APP_RUNNING, after: async (doc) => {
        await crashReportsOpen("logs")(doc);
        [...doc.querySelectorAll<HTMLElement>("#pane-crash-reports [role=tab]")].find((tab) => tab.textContent?.includes("Old laptop"))?.click();
        await wait(150);
      } },
    { id: "cr-logs-unavailable", caption: "Where no log can be read from yet (today: the app and the machines serve no lines), the tab says so.", views: ["desktop"],
      crashReports: { logs: "none" }, ...APP_RUNNING, after: crashReportsOpen("logs") },
    { id: "cr-logs-loading", caption: "A place being read: the box keeps its size and says so, so nothing moves when the lines arrive.", views: ["desktop"],
      crashReports: { logs: { sample: { delayMs: 2 ** 31 - 1 } } }, ...APP_RUNNING, after: crashReportsOpen("logs") },
    { id: "cr-notice", caption: "The first-run notice, once after the setup (and once on a device that updates): one line under the header, a link to the setting and a ×; it asks nothing and blocks nothing.",
      crashReports: { noticeSeen: false } },
    { id: "cr-failure", caption: "A connector or a core that failed and restarted, told as the app tells a failure: the danger strip, its facts behind Details (code, time, version, how it ended), and a × to put it away. A service that keeps failing is one strip with its count.",
      crashReports: { failures: FAILURES }, after: (doc) => { doc.querySelector<HTMLElement>(".service-failure-notices summary")?.click(); } },
  ] },
  { id: "updates", title: "Updates and what's new", note: "What wants updating, said with the room's notices at the top of its content; what a release added, shown once, never the setup again.", shots: [
    { id: "u-web", caption: "A new version of the page while in a call: Reload loads it at once, in the call or not.", facts: { webUpdate: "b2" } },
    { id: "u-several", caption: "Several at once: the notice says the most pressing, the desktop app's Restart to update; its × shows the next, the page's Reload. This computer's service is Settings › Updates' to say.", facts: { webUpdate: "b2", pairings: [THIS, NUC], localHostStatus: running, localHostAvailable: true },
      updater: { status: { state: "ready", version: "0.5.0" } }, desktop: { ...localBridge(running), version: { bridge: 1, bundled: { version: "0.5.0" }, installed: { version: "0.4.0" }, core_api: 1, update: "available" } } },
    { id: "u-app-manual", caption: "The desktop app's update in manual mode, downloading: the room says nothing until it is ready (its progress is in Settings › Updates), then Restart to update.",
      updater: { status: { state: "downloading", version: "0.5.0", progress: 0.4 }, mode: "manual" } },
    { id: "whats-new", caption: "What's new for someone set up on an earlier release: only what needs them, marked new where it is set up.", record: { baseline_release: 0 },
      facts: { ws: null, voiceSettings: { ...defaultVoiceSettings(), end_of_turn: "silence" } } },
  ] },
];
