import { BASE_FACTS, CATALOGS, LAPTOP, NUC, THIS } from "../journeys/shots";
import { fixtureLogSources } from "../journeys/log-fixtures";
import { installLogSources } from "../features/crash-reports/log-sources";
import { createRoomStore, type RoomStore } from "../state/room-store";
import { conversationKey, conversationOf, focusedThread, selectedThread } from "../state/room-session-state.js";
import { conversationTitleProblem, normalizeConversationTitle } from "../services/conversation-title.js";
import { defaultVoiceSettings, editVoiceSettings, modelToInstall, recommendedSetupPatch } from "../services/voice-settings.js";
import { createInstallQueue } from "../services/voice-install-queue";
import { setUiLanguage, translator } from "../i18n/translator";
import { followWorking } from "../services/working-clock";
import { standInForAudio, startVoice, writeLevel, type MicrophoneAnswer, type VoiceDriver } from "../journeys/simulated-voice";
import type { HostAgentsState, HostDeviceView, SidevoiceActions } from "../state/room-types";
import { holdPressed } from "../state/shortcuts";
import type { SessionFacts } from "../state/room-session-state.js";
import type { PairingSummary } from "../services/device-pairing.js";
import type { CatalogView } from "../services/model-catalogs.js";
import type { LocalHostStatus, UpdateMode, UpdaterStatus } from "../host";

/* The playground's room (playground.html): the real app on a room of its own, seeded and mutable, with what the runtime
 * would do standing in for it — the actions (`window.sidevoiceActions`), the controls the runtime binds by id (Settings'
 * gear and close, the statistics, the text box), and an app (the members a desktop app injects: its updater, this
 * computer's service, crash reports, the floating card). Nothing reaches a room, a core or a provider: every answer is
 * made here, after a short wait, so that what the page shows while it waits is seen too. */

/** Whose page it is: the desktop app's (an app injected, this computer a machine) or a browser's (no app). */
export type HostKind = "app" | "browser";

/** What the app's updater can be told to show, from the dev panel. */
export type AppUpdateState = "idle" | "available" | "downloading" | "ready" | "failed";

/** The desktop app's version, and the one its updater finds. The services run the minor the app pins (public/service.pin.json). */
const APP_VERSION = "0.34.1";
const NEXT_VERSION = "0.35.0";

/** This computer (MacBook, in the app), the NUC and the old laptop are the journeys' (shots.ts). A machine a pairing code adds (the dev panel copies one: `sampleCode`). */
const WORKSTATION = { fp: "fp-ws", host: "Workstation", urls: ["https://workstation.example:8768"] };

const RUNNING: LocalHostStatus = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.21.4", api: 1 }, product_version: "0.23.0", calls: 0 };
const STOPPED: LocalHostStatus = { ...RUNNING, state: "stopped-by-person", reachable: false };

const ok = { reach: "ok", via: "node" } as const;
const away = { reach: "away", via: "" } as const;

const machineOf = (fp: string) => fp === THIS.fp ? { host: THIS.host, id: "connector-local" } : fp === NUC.fp ? { host: NUC.host, id: "connector-nuc" } : { host: LAPTOP.host, id: "connector-old" };
const person = (node: string, thread_id: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node, machine: machineOf(node), harness: "claude-code", engine: { model: "claude-opus-5-5", effort: "high" }, ...extra });

/** A machine's coding agents as its connector lists them: Claude Code connected, Codex to connect, Cursor connected. */
function agentsListing(): HostAgentsState {
  return { status: "ready", error: null, busy: {}, actionErrors: {}, value: { scanned_at: Date.now(), custom: null, agents: [
    { id: "claude-code", label: "Claude Code", present: true, version: "2.4.1", registration: "connected", connect: "auto", instructions: null },
    { id: "codex", label: "Codex", present: true, version: "0.157.0", registration: "not-connected", connect: "auto", instructions: { command: "codex mcp add sidevoice -- sidevoice mcp", file: null, snippet: null } },
    { id: "cursor", label: "Cursor", present: true, version: null, registration: "connected", connect: "auto", readiness: { state: "ready", reasons: [] } },
  ] } } as unknown as HostAgentsState;
}

let seq = 100;
const line = (thread: string, role: "user" | "assistant", text: string, name: string, ago: number) =>
  ({ segment: "p-" + ++seq, thread, role, text, name: role === "user" ? "" : name, time: Date.now() - ago, session: "s1", seq, ...(role === "assistant" ? { audio: "played" } : { delivery: "read" }) });

const REPLIES = [
  "Done: I updated the two tests and the suite passes again. Anything else?",
  "Good question. I looked at it and the setting is read once at start, so a change needs a reload. Want me to make it live?",
  "I opened the file and left a note where it reads the key. Shall I go on with the refactor?",
  "On it. I'll run the build and tell you when it's green.",
];

/** The room's facts for this host: this device set up, in a call on "sidevoice-web" (the NUC), with its other
 *  conversations, three machines (this computer only in the app), the catalogues, and keys for ElevenLabs only. */
export function playgroundFacts(kind: HostKind): Record<string, unknown> {
  const app = kind === "app";
  const web = conversationKey(NUC.fp, "t-web")!, release = conversationKey(NUC.fp, "t-release")!, notes = conversationKey(NUC.fp, "t-notes")!;
  const landing = conversationKey(THIS.fp, "t-landing")!;
  const history = [
    ...(BASE_FACTS.history as unknown[]),
    line(release, "user", "Is the release branch ready to tag?", "", 3_600_000),
    line(release, "assistant", "Almost: the changelog needs the two fixes from yesterday. I can add them now.", "release", 3_500_000),
    line(notes, "user", "Remind me what we decided about the sidebar.", "", 86_400_000),
    line(notes, "assistant", "It folds into a rail of avatars, and nothing moves while it does. The count sits in the heading.", "notes", 86_300_000),
    ...(app ? [line(landing, "user", "Can you check the download links on the landing?", "", 7_200_000),
      line(landing, "assistant", "All four links answer, and the macOS one points at the new build.", "landing", 7_100_000)] : []),
  ];
  return {
    ...BASE_FACTS,
    pairings: app ? [THIS, NUC, LAPTOP] : [NUC, LAPTOP],
    machineLinks: { ...(app ? { [THIS.fp]: ok } : {}), [NUC.fp]: ok, [LAPTOP.fp]: away },
    people: [
      person(NUC.fp, "t-web", "sidevoice-web"),
      person(NUC.fp, "t-release", "release", { harness: "codex", engine: { model: "gpt-6-astra", effort: "medium" } }),
      person(NUC.fp, "t-notes", "notes", { harness: "cursor", reach: { state: "holding" } }),
      ...(app ? [person(THIS.fp, "t-landing", "landing")] : []),
    ],
    history,
    roomSeen: { [web]: Date.now(), [release]: Date.now(), [notes]: Date.now(), ...(app ? { [landing]: Date.now() } : {}) },
    hostAgents: { [NUC.fp]: agentsListing(), [LAPTOP.fp]: agentsListing(), ...(app ? { [THIS.fp]: agentsListing() } : {}) },
    // The NUC runs the pinned minor's newest patch; the old laptop an older minor (Settings › Updates says how to update it).
    remoteHostStatus: { [NUC.fp]: { version: "0.23.0" }, [LAPTOP.fp]: { version: "0.20.3" } },
    voiceCatalogue: { state: "ready", catalogs: CATALOGS, error: "" },
    modelsRemovable: true,
    deleteUnusedDays: 7,
    deviceName: app ? "MacBook" : null,
    inApp: app,
    localHostAvailable: app,
    localHostStatus: app ? RUNNING : { state: "absent" },
    audioDevices: {
      inputs: [{ id: "default", label: "MacBook Pro Microphone" }, { id: "airpods", label: "AirPods Pro" }],
      outputs: [{ id: "default", label: "MacBook Pro Speakers" }, { id: "airpods", label: "AirPods Pro" }],
      input: null, output: null, outputSelectable: true,
    },
    micEnabled: true,
    setupDone: true,
  };
}

/** A pairing code as `npx sidevoice pair-device` prints it, for the Workstation, valid for ten minutes: what the dev panel copies. */
export function sampleCode() {
  const payload = { v: 1, fp: "W".repeat(43), host: WORKSTATION.host, urls: WORKSTATION.urls, secret: "c2VjcmV0", exp: Math.floor(Date.now() / 1000) + 600 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** A refusal as the runtime throws one: its code, which the page words (error-message.ts). */
const refused = (code: string) => Object.assign(new Error(code), { code });

/** How the app's pairing codes behave (Settings › This device › Pair a device), as the panel picks it: ten minutes, as the
 *  app's do; forty seconds, to watch one run out; or the app failing to make one. */
export type PairingCodeLife = "ten-minutes" | "short" | "fails";

/** The person's voice in the call, as the panel picks it: none, a simulated one speaking (a turn open, the level moving like
 *  speech) or quiet (the microphone on, nobody speaking). */
export type PlaygroundVoice = "off" | "speaking" | "quiet";

export interface PlaygroundMock {
  kind: HostKind;
  store: RoomStore;
  actions: SidevoiceActions;
  /** What an app injects (`installApp`), for the app's page; none for a browser's. */
  members: Record<string, unknown> | null;
  /** The app's update, as the panel picks it. */
  showAppUpdate(state: AppUpdateState): void;
  appUpdate(): AppUpdateState;
  /** Be told when the app's update moves (its own buttons move it too); returns the unsubscription. */
  subscribeAppUpdate(listener: () => void): () => void;
  /** A new build of the page served, or none. */
  showPageUpdate(on: boolean): void;
  /** How the app's pairing codes behave from now on, and how they do now. */
  setPairingCodes(life: PairingCodeLife): void;
  pairingCodes(): PairingCodeLife;
  /** In the call, the microphone giving no sound though not muted (another app holding it, as the voice reports it), or
   *  giving it again. Leaving the call ends it, as the voice's state goes with it. */
  setMicSilent(on: boolean): void;
  /** This device paired with no machine at all (its pairings set aside, the call left), or paired as before again. In the
   *  desktop app this computer's service stays, so the room shows the call's space (V11); in a browser, the no-machine screen. */
  setUnpaired(on: boolean): void;
  /** The person's voice (journeys/simulated-voice.ts), in the call only: the level written as the runtime writes it (the call bar's
   *  pill, the turn's bars) and the person's turn opened on the call's conversation while they speak. Muted or silent, nothing is
   *  heard, as in a call. */
  setVoice(voice: PlaygroundVoice): void;
  voice(): PlaygroundVoice;
  /** Whether this device's microphone drives the voice instead of the simulated one. */
  microphoneOn(): boolean;
  /** This device's microphone instead of the simulated voice (from the click that asks), or the simulated one again. */
  useMicrophone(on: boolean): Promise<MicrophoneAnswer | "off" | "closed">;
  /** Be told when the voice changes; returns the unsubscription. */
  subscribeVoice(listener: () => void): () => void;
  /** Binds what the runtime binds by id in `doc`; returns what unbinds it. */
  bind(doc?: Document): () => void;
  /** Stops every timer the mock runs. */
  dispose(): void;
}

export function createPlaygroundMock(kind: HostKind): PlaygroundMock {
  const store = createRoomStore();
  store.patch(playgroundFacts(kind) as never);
  const facts = () => store.getState().facts;
  const patch = (values: Partial<SessionFacts>) => store.patch(values);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const after = (ms: number, run: () => void) => { const timer = setTimeout(() => { timers.delete(timer); run(); }, ms); timers.add(timer); return timer; };
  const stop = (timer: ReturnType<typeof setTimeout> | null | undefined) => { if (timer) { clearTimeout(timer); clearInterval(timer); timers.delete(timer); } };
  const every = (ms: number, run: () => void) => { const timer = setInterval(run, ms); timers.add(timer); return timer; };

  // The names machines had before the person renamed them here (renameMachine), and each machine's devices.
  const ownNames = new Map<string, string>([[THIS.fp, THIS.host!], [NUC.fp, NUC.host!], [LAPTOP.fp, LAPTOP.host!], [WORKSTATION.fp, WORKSTATION.host]]);
  const devices = new Map<string, HostDeviceView[]>();
  const devicesOf = (fp: string) => {
    if (!devices.has(fp)) devices.set(fp, [
      { device_id: "d-this", name: kind === "app" ? "MacBook" : "Chrome on MacBook", kind: "code", current: true, created_at: Date.now() - 30 * 86_400_000, last_seen_at: Date.now() },
      { device_id: "d-phone", name: "iPhone", kind: "code", created_at: Date.now() - 12 * 86_400_000, last_seen_at: Date.now() - 3_600_000 },
      { device_id: "d-work", name: "Work laptop", kind: "code", created_at: Date.now() - 90 * 86_400_000, last_seen_at: Date.now() - 20 * 86_400_000 },
    ]);
    return devices.get(fp)!;
  };

  /* The catalogues, mutated as models are downloaded and deleted and as keys are given. */
  const catalogs = () => facts().voiceCatalogue.catalogs as CatalogView[];
  const setCatalogs = (next: CatalogView[]) => patch({ voiceCatalogue: { ...facts().voiceCatalogue, state: "ready", catalogs: next, error: "" } } as never);
  const setInstalled = (id: string, installed: boolean) => setCatalogs(catalogs().map((catalog) => ({ ...catalog, models: catalog.models.map((model) => model.id !== id ? model
    : { ...model, installed, builds: model.builds?.map((build) => ({ ...build, installed })) }) })) as CatalogView[]);
  const PROVIDER_MODELS: Record<string, unknown[]> = {
    openai: [{ id: "gpt-4o-transcribe", capabilities: ["stt"], languages: [], voices: [] }, { id: "gpt-4o-mini-tts", capabilities: ["tts"], languages: [], voices: [{ id: "alloy", languages: [] }] }],
  };
  const setKey = (provider: string, kept: boolean) => {
    patch({ providerKeys: { ...facts().providerKeys, [provider]: kept } } as never);
    setCatalogs(catalogs().map((catalog) => catalog.id !== provider ? catalog : {
      ...catalog, status: kept ? { stale: false } : { stale: false, reason: { code: "credential-missing", params: {} } },
      models: kept ? (catalog.models.length ? catalog.models : PROVIDER_MODELS[provider] ?? []) : catalog.models,
    }) as CatalogView[]);
  };

  /* The call: joined in steps, left at once. */
  let join: ReturnType<typeof setTimeout> | null = null;
  const inCall = () => !!facts().sessionId;
  const binding = (key: string | null) => {
    const to = conversationOf(key);
    const row = (facts().people as { node: string; thread_id: string; title: string }[]).find((entry) => entry.node === to?.node && entry.thread_id === to?.thread);
    return row ? { thread_id: row.thread_id, title: row.title, binding_id: "b-" + row.thread_id } : null;
  };
  function leave() {
    stop(join);
    // Out of the call no hold is held (the runtime lets go of it as the call ends), the microphone left as it is.
    held.key = null; held.host = false; held.opened = false;
    patch({ ws: null, sessionId: null, connecting: false, joinStep: null, joinSubject: "", voiceState: null, userLive: false, botLive: false, userTurn: null, holding: false } as never);
  }
  function startJoin() {
    const key = facts().viewedThread || selectedThread(facts()) || conversationKey(NUC.fp, "t-web");
    const target = binding(key);
    patch({ connecting: true, joinStep: "voice", joinFailure: "", joinSubject: target?.title ?? "" } as never);
    join = after(700, () => {
      patch({ joinStep: "room" } as never);
      join = after(700, () => {
        patch({ joinStep: "conversation" } as never);
        join = after(600, () => {
          join = null;
          // The call's conversation is on screen (viewedThread null follows it), unless another was picked meanwhile.
          patch({ connecting: false, joinStep: null, ws: {}, sessionId: "s" + Date.now().toString(36), callNode: conversationOf(key)?.node ?? NUC.fp, roomBinding: target,
            viewedThread: facts().viewedThread === key ? null : facts().viewedThread } as never);
        });
      });
    });
  }

  /* A conversation picked: looked at at once; the call, when there is one, goes to it after a beat (its avatar spins). */
  let switching: ReturnType<typeof setTimeout> | null = null;
  function select(key: string) {
    stop(switching);
    if (!inCall()) { patch({ viewedThread: key }); return; }
    patch({ viewedThread: key, switching: true, movingTo: conversationOf(key)?.node !== facts().callNode ? key : null } as never);
    switching = after(600, () => {
      switching = null;
      patch({ switching: false, movingTo: null, callNode: conversationOf(key)?.node ?? facts().callNode, roomBinding: binding(key), viewedThread: null } as never);
    });
  }

  /* What the person types: in the conversation on screen, and the agent's reply a few seconds later. Meanwhile its
   * harness says it works, and the runtime's working clock (followWorking) shows Working once the wait is over. */
  const stopWorking = followWorking(store);
  function say(text: string) {
    // The conversation on screen (the call's, unless another is being looked at).
    const thread = focusedThread(facts());
    if (!thread) return;
    const title = binding(thread)?.title ?? "";
    // Delivered at once, then read as its conversation takes it (its one tick, then the two), as the room says of a sent message.
    const sent = { ...line(thread, "user", text, "", 0), delivery: "delivered" };
    patch({ history: [...facts().history, sent], harness: { ...facts().harness, [thread]: true } } as never);
    after(900, () => patch({ history: facts().history.map((row) => (row as { segment?: string }).segment === sent.segment ? { ...row, delivery: "read" } : row) } as never));
    after(4000 + Math.round(Math.random() * 2500), () => {
      const reply = REPLIES[seq % REPLIES.length];
      patch({ history: [...facts().history, line(thread, "assistant", reply, title, 0)], harness: { ...facts().harness, [thread]: false }, roomSeen: { ...facts().roomSeen, [thread]: Date.now() } } as never);
    });
  }

  /* A model downloading, its progress in `voiceInstall`; the ones asked for meanwhile wait in `voiceQueue`, as the runtime has it
     (the real queue, over a fake download). */
  function installSlot(task: "stt" | "tts" | "end-of-turn") {
    const settings = facts().voiceDraft || facts().voiceSettings;
    if (task === "end-of-turn") return catalogs().find((catalog) => catalog.id === "local")?.models.find((model) => model.capabilities.includes("end-of-turn"))?.id ?? null;
    return (settings as unknown as Record<string, { model?: string } | undefined> | null)?.[task]?.model ?? null;
  }

  /* A voice try: listening with a moving level, or a sentence lit as it is "heard". Stopped by cancel or finish. */
  let trying: { cancel(): void; finish(): void } | null = null;
  function level(progress: { onLevel?(value: number): void }) {
    const start = Date.now();
    return every(80, () => progress.onLevel?.(0.25 + 0.25 * Math.sin((Date.now() - start) / 140) + Math.random() * 0.2));
  }

  /* The desktop app's updater: what the panel picks, and what its buttons do (check, download, cancel, restart). */
  let update: UpdaterStatus = { state: "idle" };
  let updateMode: UpdateMode = "automatic";
  const updateListeners = new Set<(status: UpdaterStatus) => void>();
  let downloading: ReturnType<typeof setTimeout> | null = null;
  const setUpdate = (next: UpdaterStatus) => { update = next; for (const listener of updateListeners) listener(next); return next; };
  function download() {
    stop(downloading);
    let progress = 0;
    setUpdate({ state: "downloading", version: NEXT_VERSION, progress });
    downloading = every(250, () => {
      progress = Math.min(1, progress + 0.04);
      if (progress < 1) { setUpdate({ state: "downloading", version: NEXT_VERSION, progress }); return; }
      stop(downloading); downloading = null;
      setUpdate({ state: "ready", version: NEXT_VERSION });
    });
  }
  const updater = {
    status: async () => update,
    settings: async () => ({ mode: updateMode }),
    setMode: async (mode: UpdateMode) => { updateMode = mode; return { mode }; },
    subscribe: (listener: (status: UpdaterStatus) => void) => { updateListeners.add(listener); return () => { updateListeners.delete(listener); }; },
    check: async () => { await later(900); return update.state === "idle" ? setUpdate({ state: "available", version: NEXT_VERSION }) : update; },
    download: async () => { download(); return update; },
    cancel: async () => { stop(downloading); downloading = null; setUpdate({ state: "available", version: NEXT_VERSION }); },
    restart: async () => { await later(600); setUpdate({ state: "idle" }); },
  };

  /* This computer's service, in the app: started, stopped, restarted. */
  const setService = (status: LocalHostStatus) => patch({ localHostStatus: status, machineLinks: { ...facts().machineLinks, [THIS.fp]: status.reachable ? ok : away } } as never);
  let crashMode: "auto" | "never" = "auto";
  let codeLife: PairingCodeLife = "ten-minutes";
  const members: Record<string, unknown> | null = kind === "browser" ? null : {
    build: { channel: "release", version: APP_VERSION },
    deviceName: "MacBook",
    updater,
    crashReports: { get: async () => crashMode, set: async (next: typeof crashMode) => { crashMode = next; }, installId: async () => ({ installId: "9c1e4b27f08a4d63b5e2a7d19c3f6e80" }) },
    localHost: {
      state: async () => facts().localHostStatus,
      subscribe: () => () => undefined,
      pairing: async () => null,
      start: async () => { setService({ ...RUNNING, state: "starting", reachable: false }); await later(1200); setService(RUNNING); },
      stop: async () => { await later(500); setService(STOPPED); },
      restart: async () => { setService({ ...RUNNING, state: "starting", reachable: false }); await later(1500); setService(RUNNING); },
      serviceInstall: async () => { await later(800); },
      serviceUninstall: async () => { await later(800); },
      setStartAtLogin: async () => { await later(300); },
      revealLog: async () => undefined,
      agents: async () => ({ agents: [{ id: "claude-code", label: "Claude Code", version: "2.4" }, { id: "codex", label: "Codex", version: "0.157" }] }),
      pairingCode: async () => {
        await later(500);
        if (codeLife === "fails") throw refused("core.unreachable");
        return { code: sampleCode(), expires_in: codeLife === "short" ? 40 : 600, reach: "direct" };
      },
      version: async () => ({ bridge: 1, bundled: { minor: "0.23" }, installed: { version: "0.23.0" }, core_api: 1, update: "current", latest: "0.23.0" }),
      update: async () => facts().localHostStatus,
    },
    callControls: {
      settings: async () => ({ alwaysShown: false, corner: "tr", moved: false }),
      setAlwaysShown: async (alwaysShown: boolean) => ({ alwaysShown }),
      setCorner: async (corner: string) => ({ corner }),
      resetPlace: async () => undefined,
      preview: () => undefined,
    },
  };

  const installs = createInstallQueue({
    model: (task) => installSlot(task),
    publish: (queue) => patch({ voiceQueue: queue } as never),
    run: ({ task, model, signal, waiting }) => new Promise((resolve) => {
      let fraction = 0;
      patch({ voiceQueue: waiting, voiceInstall: { task, model, state: "running", fraction: null, error: "" } } as never);
      const timer = every(200, () => {
        fraction = Math.min(1, fraction + 0.035);
        if (fraction < 1) { patch({ voiceInstall: { task, model, state: "running", fraction, error: "" } } as never); return; }
        stop(timer);
        patch({ voiceInstall: null } as never);
        setInstalled(model, true);
        resolve({ result: "done" });
      });
      signal.addEventListener("abort", () => { stop(timer); patch({ voiceInstall: null } as never); resolve({ result: "cancelled" }); });
    }),
  });

  const actions: SidevoiceActions = {
    cancelInput: async () => { patch({ userTurn: null, pendingPhase: "", pendingUserText: "" }); },
    skipReply: () => patch({ karaokeState: null }),
    setSpeechOutput: (output) => patch({ speechOutput: output }),
    editVoice: (change) => {
      const next = editVoiceSettings(facts().voiceDraft || facts().voiceSettings || defaultVoiceSettings(), change, catalogs(), null);
      // There is no Save: what is edited is kept at once, as the runtime keeps it.
      patch({ voiceDraft: next, voiceSettings: next, settingsSavedAt: Date.now() } as never);
    },
    saveProviderKey: async (provider, key) => { await later(700); setKey(provider, !!key); },
    // A key with "bad" or "wrong" in it is refused, as a provider would; any other connects.
    connectProviderKey: async (provider, key) => {
      await later(1100);
      if (/bad|wrong/i.test(key)) throw refused("credential-rejected");
      setKey(provider, true);
    },
    interfaceLanguage: () => facts().uiLanguage || "",
    setInterfaceLanguage: (value) => { setUiLanguage(value || ""); patch({ uiLanguage: value || "", settingsSavedAt: Date.now() }); },
    resetSettings: () => { setUiLanguage(""); patch({ uiLanguage: "", voiceDraft: defaultVoiceSettings(), voiceSettings: defaultVoiceSettings(), settingsSavedAt: Date.now() } as never); },
    testProviderKey: async () => { await later(900); },
    loadVoiceCatalogue: async () => { patch({ voiceCatalogue: { ...facts().voiceCatalogue, state: "loading", error: "" } } as never); await later(500); setCatalogs(catalogs()); },
    replayReply: async () => undefined,
    toggleMic: () => { held.opened = false; held.host = false; patch({ micEnabled: !facts().micEnabled, holding: false } as never); },
    holdStart: () => { if (!inCall() || held.host) return; held.host = true; openForHold(); },
    holdEnd: () => { if (!held.host) return; held.host = false; releaseHold(); },
    oneTurn: () => undefined,
    toggleCall: async () => { if (inCall() || facts().connecting) leave(); else startJoin(); },
    keepVoiceOn: () => patch({ callIdleWarning: false } as never),
    selectParticipant: (key) => select(key),
    closeParticipant: async (key) => {
      await later(300);
      const to = conversationOf(key);
      const people = (facts().people as { node: string; thread_id: string }[]).filter((row) => !(row.node === to?.node && row.thread_id === to?.thread));
      const wasCall = selectedThread(facts()) === key;
      patch({ people, ...(facts().viewedThread === key ? { viewedThread: null } : {}) } as never);
      if (wasCall && people[0]) select(conversationKey(people[0].node, people[0].thread_id)!);
      else if (wasCall) patch({ roomBinding: null });
    },
    // The room's own answer is the name (trimmed and collapsed as the room does); the real runtime shows it at once, here after the wait.
    renameParticipant: async (key, title) => {
      const name = normalizeConversationTitle(title);
      if (conversationTitleProblem(name)) return;
      await later(400);
      const to = conversationOf(key);
      const people = (facts().people as { node: string; thread_id: string }[]).map((row) => row.node === to?.node && row.thread_id === to?.thread ? { ...row, title: name } : row);
      patch({ people } as never);
    },
    forgetMachine: async (fp) => {
      // This computer's pairing is the app's: it is never forgotten here (the real runtime refuses too).
      if (facts().pairings.some((pairing) => pairing.fp === fp && pairing.local)) return;
      await later(500);
      const { [fp]: _gone, ...links } = facts().machineLinks;
      const people = (facts().people as { node: string }[]).filter((row) => row.node !== fp);
      patch({ pairings: facts().pairings.filter((pairing) => pairing.fp !== fp), machineLinks: links, people,
        history: facts().history.filter((entry) => conversationOf(entry.thread)?.node !== fp),
        ...(conversationOf(facts().viewedThread)?.node === fp ? { viewedThread: null } : {}) } as never);
      if (facts().callNode === fp) { leave(); patch({ callNode: facts().pairings.find((pairing) => !pairing.local)?.fp ?? null, roomBinding: null }); }
    },
    pairDevice: async (code) => {
      await later(1200);
      let host = WORKSTATION.host;
      try { host = JSON.parse(atob(code.slice(4).replace(/-/g, "+").replace(/_/g, "/"))).host || host; } catch { /* the sample's */ }
      if (/fail|unreach/i.test(host)) throw refused("unreachable");
      if (!facts().pairings.some((pairing) => pairing.fp === WORKSTATION.fp)) {
        const pairing: PairingSummary = { fp: WORKSTATION.fp, host, urls: WORKSTATION.urls, device_id: "d-ws", paired_at: Math.floor(Date.now() / 1000), revoked: false };
        patch({ pairings: [...facts().pairings, pairing], machineLinks: { ...facts().machineLinks, [WORKSTATION.fp]: ok },
          hostAgents: { ...facts().hostAgents, [WORKSTATION.fp]: agentsListing() } } as never);
      }
      return { host };
    },
    openPairing: () => patch({ pairingOpen: true, pairingNote: "" }),
    closePairing: () => patch({ pairingOpen: false, pairingNote: "" }),
    tryVoiceSettings: (task, options = {}) => new Promise((resolve, reject) => {
      trying?.cancel();
      const end = () => { trying = null; stop(levels); stop(words); stop(heard); };
      let levels: ReturnType<typeof setTimeout> | null = null, words: ReturnType<typeof setTimeout> | null = null, heard: ReturnType<typeof setTimeout> | null = null;
      const cancel = () => { end(); reject(refused("trial-cancelled")); };
      if (task === "stt") {
        const finish = () => {
          stop(levels); stop(heard);
          options.onTranscribing?.(true);
          after(700, () => {
            if (trying?.cancel !== cancel) return;
            end(); options.onTranscribing?.(false); resolve({ text: "Hello, can you hear me?", timings: { ready_ms: 310, recognition_ms: 420 } as never });
          });
        };
        trying = { cancel, finish };
        after(400, () => { if (trying?.cancel !== cancel) return; options.onListening?.(); levels = level(options); heard = after(3500, finish); });
      } else {
        const text = options.text ?? "";
        trying = { cancel, finish: cancel };
        options.onProgress?.({ from: 0, to: 0 });
        let at = 0;
        words = every(220, () => {
          const next = text.indexOf(" ", at + 1);
          at = next < 0 ? text.length : next;
          options.onProgress?.({ from: 0, to: at });
          if (at >= text.length) { end(); resolve({ timings: { ready_ms: 300, first_sound_ms: 320 } as never }); }
        });
      }
    }),
    tryTurnSettings: (progress = {}) => new Promise((_resolve, reject) => {
      trying?.cancel();
      const levels = level(progress);
      let turn: ReturnType<typeof setTimeout> | null = null;
      const listen = (again: boolean) => {
        progress.onTurnStep?.({ step: "listening", again } as never);
        turn = after(3000, () => {
          progress.onTurnStep?.({ step: "heard", text: "Can you look at the failing test? I think it's the reconnect one.", endpoint_silence_ms: 900 } as never);
          turn = after(2500, () => listen(true));
        });
      };
      const cancel = () => { trying = null; stop(levels); stop(turn); reject(refused("trial-cancelled")); };
      trying = { cancel, finish: cancel };
      listen(false);
    }),
    installVoiceModel: async (task) => { void installs.add([task]); },
    // Recommended in the first-run setup: this device's defaults in the settings (the page has no recommendation), and what is
    // not downloaded on its way, the end of turn first.
    setUpRecommendedVoice: async () => {
      const settings = facts().voiceDraft || facts().voiceSettings || defaultVoiceSettings();
      const change = recommendedSetupPatch(settings as never, null);
      if (change) actions.editVoice(change as never);
      const now = (facts().voiceDraft || facts().voiceSettings) as never;
      void installs.add((["end-of-turn", "stt", "tts"] as const).filter((task) => modelToInstall(now, task, catalogs())));
      return true;
    },
    cancelVoiceInstall: () => installs.cancel(),
    uninstallVoiceModel: async (model) => { await later(600); setInstalled(model, false); },
    setDeleteUnusedModels: async (days) => { patch({ deleteUnusedDays: days } as never); },
    cancelVoiceTry: () => trying?.cancel(),
    finishVoiceTry: () => trying?.finish(),
    loadHostAgents: async () => undefined,
    hostAgentAction: async (fp, id, action) => {
      const before = facts().hostAgents[fp];
      if (!before?.value) return;
      const set = (state: HostAgentsState) => patch({ hostAgents: { ...facts().hostAgents, [fp]: state } });
      set({ ...before, busy: { ...before.busy, [id]: action } } as HostAgentsState);
      await later(1000);
      const now = facts().hostAgents[fp];
      if (!now?.value) return;
      const agents = (now.value.agents as { id: string; registration: string }[]).flatMap((agent) => agent.id !== id ? [agent]
        : action === "dismiss" ? [] : [{ ...agent, registration: action === "connect" ? "connected" : "not-connected" }]);
      const { [id]: _done, ...busy } = now.busy;
      set({ ...now, busy, value: { ...now.value, agents } } as HostAgentsState);
    },
    openAgentSettings: (fp) => { document.getElementById("settings-open")?.click(); patch({ settingsSection: "machines", settingsLevel: "page", machinesView: { machine: fp } } as never); },
    showSettingsSection: (section) => patch({ settingsSection: section, settingsLevel: "page" }),
    localHostDevices: async () => { await later(400); return devicesOf(THIS.fp); },
    revokeLocalHostDevice: async (id) => { await later(500); devices.set(THIS.fp, devicesOf(THIS.fp).filter((device) => device.device_id !== id)); },
    renameLocalHostDevice: async (id, name) => { await later(400); devices.set(THIS.fp, devicesOf(THIS.fp).map((device) => device.device_id === id ? { ...device, name } : device)); },
    machineDevices: async (fp) => { await later(400); return devicesOf(fp); },
    revokeMachineDevice: async (fp, id) => { await later(500); devices.set(fp, devicesOf(fp).filter((device) => device.device_id !== id)); },
    renameMachineDevice: async (fp, id, name) => { await later(400); devices.set(fp, devicesOf(fp).map((device) => device.device_id === id ? { ...device, name } : device)); },
    renameMachine: (fp, name) => {
      const own = ownNames.get(fp) ?? fp;
      patch({ pairings: facts().pairings.map((pairing) => pairing.fp !== fp ? pairing : name?.trim()
        ? { ...pairing, host: name.trim(), machine_host: own, alias: true } : { ...pairing, host: own, machine_host: undefined, alias: undefined }) as PairingSummary[] });
    },
    loadMachineInfo: async () => undefined,
    setDeviceName: async (name) => { await later(400); patch({ deviceName: name.trim() || null } as never); return 0; },
    setAudioDevices: async (choice) => {
      const now = facts().audioDevices!;
      const next = { ...now, ...("input" in choice ? { input: choice.input ?? null } : {}), ...("output" in choice ? { output: choice.output ?? null } : {}) };
      patch({ audioDevices: next });
      return next;
    },
    refreshAudioDevices: async () => undefined,
    reloadToUpdate: () => patch({ webUpdate: null }),
    rejoinCall: async () => undefined,
    abortRejoin: () => undefined,
  };

  function showAppUpdate(state: AppUpdateState) {
    stop(downloading); downloading = null;
    if (state === "downloading") download();
    else if (state === "failed") setUpdate({ state: "available", version: NEXT_VERSION, error: { code: "update-download-failed" } });
    else setUpdate(state === "idle" ? { state } : { state, version: NEXT_VERSION });
  }
  const appUpdate = (): AppUpdateState => update.error ? "failed" : update.state;

  /* Hold to talk, as the runtime has it (room-session-controller.js, which never loads here: App runtime={false}): the held key (the
   * shortcuts' table, state/shortcuts.ts holdPressed) or the host's hold (holdStart/holdEnd) opens a muted microphone while it is
   * held, in a call only, and mutes it again on release only if the hold opened it; `holding` is that hold. The page's key is let go
   * of with its keyup, the window's blur or the page hidden; the host's hold only by holdEnd. */
  const held: { key: string | null; host: boolean; opened: boolean } = { key: null, host: false, opened: false };
  function openForHold() {
    if (facts().micEnabled) return;
    held.opened = true;
    patch({ micEnabled: true, holding: true } as never);
  }
  function releaseHold() {
    held.key = null;
    if (!held.opened) return;
    held.opened = false;
    patch({ micEnabled: false, holding: false } as never);
  }

  function bind(doc: Document = document) {
    const dialog = (id: string) => doc.getElementById(id) as HTMLDialogElement | null;
    const open = (id: string) => {
      const node = dialog(id);
      if (!node || node.open) return;
      if (typeof node.showModal === "function") node.showModal(); else node.setAttribute("open", "");
    };
    const close = (id: string) => {
      const node = dialog(id);
      if (!node?.open) return;
      if (typeof node.close === "function") node.close();
      else { node.removeAttribute("open"); node.dispatchEvent(new Event("close")); }
    };
    const closeMenus = (unless?: Node) => {
      for (const menu of doc.querySelectorAll<HTMLDetailsElement>(".participant-menu[open], .call-menu[open]")) if (!unless || !menu.contains(unless)) menu.open = false;
    };
    // The gear: Settings opens on what this device keeps (the runtime's #settings-open), at the section it was left at.
    const openSettings = () => {
      patch({ voiceDraft: facts().voiceDraft || facts().voiceSettings, settingsError: null } as never);
      open("language-settings");
    };
    // The statistics: what the runtime measures, made up here — the two medians and when, refreshed by Refresh.
    const measure = () => {
      const t = translator();
      const live = inCall();
      const set = (id: string, text: string) => { const node = doc.getElementById(id); if (node) node.textContent = text; };
      set("stats-status", t(live ? "stats.status.live" : "stats.status.join"));
      set("stats-recognition", live ? `${380 + Math.round(Math.random() * 120)} ms` : "—");
      set("stats-response", live ? `${(1.6 + Math.random() * 0.8).toFixed(1)} s` : "—");
      set("stats-updated", new Date().toLocaleTimeString(doc.documentElement.lang || undefined));
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      closeMenus(target);
      if (target.closest("#settings-open")) openSettings();
      else if (target.closest("#settings-close")) close("language-settings");
      else if (target.closest("#stats-open")) { closeMenus(); measure(); open("connection-stats"); }
      else if (target.closest("#stats-close")) close("connection-stats");
      else if (target.closest("#stats-refresh")) measure();
      // A click on the statistics' backdrop closes them, as the runtime has it.
      else if (target.id === "connection-stats") {
        const box = target.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close("connection-stats");
      }
    };
    const onSubmit = (event: Event) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      if (form?.id === "language-form") { event.preventDefault(); return; }
      if (form?.id !== "text-composer") return;
      event.preventDefault();
      const box = doc.getElementById("text-message") as HTMLTextAreaElement | null;
      const text = box?.value.trim();
      if (!box || !text) return;
      box.value = "";
      box.dispatchEvent(new Event("input", { bubbles: true }));
      say(text);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenus();
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.id === "text-message" && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        (doc.getElementById("text-composer") as HTMLFormElement | null)?.requestSubmit?.();
      }
    };
    // The text box and Send: the runtime's, enabled in a call, and what the box says, which never changes, as the
    // runtime's (#653). React draws them disabled once and leaves them alone.
    const syncComposer = () => {
      const live = inCall();
      for (const id of ["text-message", "text-send"]) {
        const node = doc.getElementById(id);
        if (node && node.hasAttribute("disabled") === live) node.toggleAttribute("disabled", !live);
      }
      const box = doc.getElementById("text-message");
      if (!box) return;
      const words = translator()("transcript.placeholder");
      if (box.getAttribute("placeholder") !== words) box.setAttribute("placeholder", words);
    };
    // The held key, on the window and before anything else hears it (capture), as the runtime's: never in a text field, a menu or
    // with Alt; on ⋮'s summary it is the summary's own Space.
    const view = doc.defaultView ?? window;
    const typing = (event: KeyboardEvent) => event.target instanceof Element
      && !!event.target.closest("input,textarea,select,[contenteditable=true],[role=menu],[role=menuitem],[data-radix-popper-content-wrapper]");
    const holdDown = (event: KeyboardEvent) => {
      if (typing(event) || event.altKey || !inCall() || !holdPressed(event)) return;
      if (event.target instanceof Element && event.target.closest("summary")) return;
      event.preventDefault();
      if (held.key) return;
      held.key = event.code;
      openForHold();
    };
    const holdUp = (event: KeyboardEvent) => { if (held.key && event.code === held.key) { event.preventDefault(); if (!held.host) releaseHold(); else held.key = null; } };
    const letGo = () => { if (held.key && !held.host) releaseHold(); };
    const hidden = () => { if (doc.hidden) letGo(); };
    view.addEventListener("keydown", holdDown, true);
    view.addEventListener("keyup", holdUp, true);
    view.addEventListener("blur", letGo);
    doc.addEventListener("visibilitychange", hidden);
    doc.addEventListener("click", onClick);
    doc.addEventListener("submit", onSubmit);
    doc.addEventListener("keydown", onKey);
    const observer = new MutationObserver(syncComposer);
    observer.observe(doc.body, { childList: true, subtree: true });
    const unsubscribe = store.subscribe(syncComposer);
    syncComposer();
    return () => {
      view.removeEventListener("keydown", holdDown, true);
      view.removeEventListener("keyup", holdUp, true);
      view.removeEventListener("blur", letGo);
      doc.removeEventListener("visibilitychange", hidden);
      doc.removeEventListener("click", onClick);
      doc.removeEventListener("submit", onSubmit);
      doc.removeEventListener("keydown", onKey);
      observer.disconnect();
      unsubscribe();
    };
  }

  /* Paired with nothing: what the pairings brought, set aside to give back. Decided by the room as it is now, not by what was
   * set aside: a machine paired meanwhile (Pair a machine, then a code) is paired, and is what the next "on" sets aside. */
  let setAside: Partial<SessionFacts> | null = null;
  function setUnpaired(on: boolean) {
    const now = facts();
    if (on && now.pairings.length) {
      setAside = { pairings: now.pairings, machineLinks: now.machineLinks, people: now.people, callNode: now.callNode, roomBinding: now.roomBinding,
        viewedThread: now.viewedThread } as Partial<SessionFacts>;
      leave();
      patch({ pairings: [], machineLinks: {}, people: [], callNode: null, roomBinding: null, viewedThread: null } as never);
    } else if (!on && !now.pairings.length && setAside) {
      patch(setAside);
      setAside = null;
    }
  }

  /* The person's voice: a driver while it is on, its level written as the runtime writes it and its turn on the call's conversation
   * (the stage's bubble, the transcript's open turn). Only what a call would hear: in a call, the microphone on and giving sound. */
  let driver: VoiceDriver | null = null;
  let voice: PlaygroundVoice = "off";
  let microphone = false;
  let wantsTurn = false;
  let giveBackAudio: (() => void) | null = null;
  const voiceListeners = new Set<() => void>();
  const voiceChanged = () => { for (const listener of [...voiceListeners]) listener(); };
  const heard = () => { const now = facts(); return !!now.ws && !!now.micEnabled && now.voiceState?.microphone !== "muted"; };
  const TURN = "pg-voice";
  let closing: ReturnType<typeof setTimeout> | null = null;
  const showTurn = () => {
    const open = wantsTurn && heard();
    const turn = facts().userTurn as { id?: string; thread?: string | null } | null | undefined;
    const ours = turn?.id === TURN;
    // On the call's conversation: where the call moves (another conversation picked), the open turn goes with it.
    const thread = conversationKey(facts().callNode, facts().roomBinding?.thread_id);
    if (open && (!ours || facts().pendingPhase !== "listening" || turn?.thread !== thread)) {
      stop(closing); closing = null;
      if (thread) patch({ userLive: true, userTurn: { id: TURN, segment: TURN, thread }, pendingPhase: "listening" } as never);
    } else if (!open && ours && facts().pendingPhase === "listening") {
      // As a call does: transcribed a moment (the bars blink), then gone (nothing is sent: no words were said).
      patch({ userLive: false, pendingPhase: "transcribing" } as never);
      closing = after(700, () => { closing = null; if ((facts().userTurn as { id?: string } | null)?.id === TURN) patch({ userTurn: null, pendingPhase: "" } as never); });
    }
  };
  function setVoice(next: PlaygroundVoice) {
    voice = next;
    if (next === "off") {
      driver?.stop(); driver = null; microphone = false; wantsTurn = false;
      writeLevel(document.getElementById("mic-control"), 0, document.getElementById("mic-level-meter"));
      giveBackAudio?.(); giveBackAudio = null;
      showTurn();
    } else if (driver) driver.set(next);
    else {
      driver = startVoice({
        moment: next,
        onLevel: (level) => { writeLevel(document.getElementById("mic-control"), heard() ? level : 0, document.getElementById("mic-level-meter")); showTurn(); },
        onTurn: (open) => { wantsTurn = open; showTurn(); },
      });
      giveBackAudio = standInForAudio(() => (heard() && driver ? driver.level() : 0));
    }
    voiceChanged();
  }
  async function useMicrophone(on: boolean): Promise<MicrophoneAnswer | "off" | "closed"> {
    if (!on) { driver?.closeMicrophone(); microphone = false; voiceChanged(); return "off"; }
    if (voice === "off") setVoice("quiet");
    const answer = await driver!.microphone();
    if (answer === "closed") return answer;
    microphone = answer === "listening";
    voiceChanged();
    return answer;
  }

  return {
    kind, store, actions, members, bind, showAppUpdate, appUpdate,
    setVoice, useMicrophone,
    voice: () => voice,
    microphoneOn: () => microphone,
    subscribeVoice: (listener) => { voiceListeners.add(listener); return () => voiceListeners.delete(listener); },
    setMicSilent: (on) => patch({ voiceState: { listening: "listening", recognising: 0, playback: "idle", ...facts().voiceState, microphone: on ? "muted" : "live" } } as never),
    setUnpaired,
    subscribeAppUpdate: (listener) => updater.subscribe(() => listener()),
    showPageUpdate: (on) => patch({ webUpdate: on ? "b-next" : null } as never),
    setPairingCodes: (life) => { codeLife = life; },
    pairingCodes: () => codeLife,
    dispose: () => { setVoice("off"); stopWorking(); for (const timer of timers) { clearTimeout(timer); clearInterval(timer); } timers.clear(); trying = null; },
  };
}

/** The fixture logs the viewer reads (this device, the NUC, the old laptop); returns what takes them away. */
export function installPlaygroundLogs() {
  return installLogSources(fixtureLogSources({}));
}
