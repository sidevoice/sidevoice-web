import { THIS } from "../journeys/shots";
import type { CatalogView } from "../services/model-catalogs.js";
import type { AutoItem, AutoItemId, AutoSetupDesign, AutoSetupSnapshot, AutoSetupSource } from "../features/onboarding/auto-setup";
import type { PlaygroundMock } from "./mock-room";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): the automatic setup's installs, faked on the playground's room.
 * Nothing is downloaded. The models are the ones the room recommends (its recommendation, else its settings), their sizes
 * the catalogue's; they leave the catalogue as the setup starts and come back as each "download" ends, with
 * `voiceInstall` moving as the runtime moves it, so the room's own call area shows what is still on its way once the
 * person enters early. The service's steps are the app's own install steps. The panel's scenario switches pause it
 * (no connection) or make the next download fail. */

const PREFS_KEY = "sidevoice.playground.autoSetup";
const TICK_MS = 150;
/** Bytes a tick: about 32 MB/s, so the three models take some fifteen seconds. */
const STEP = 32e6 * TICK_MS / 1000;
const SERVICE_STEPS = ["localInstall.step.download", "localInstall.step.verification", "localInstall.step.staging", "localInstall.step.serviceStart", "localInstall.step.pairing"] as const;
const SERVICE_STEP_TICKS = 5;

export function readAutoSetupDesign(): AutoSetupDesign {
  let stored: Partial<AutoSetupDesign> = {};
  try { stored = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") ?? {}; } catch { /* the defaults */ }
  return { flow: stored.flow === "steps" ? "steps" : "automatic", agents: stored.agents === "ask" ? "ask" : "automatic" };
}

export function writeAutoSetupDesign(design: AutoSetupDesign) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(design)); } catch { /* this visit only */ }
}

export interface MockAutoSetup extends AutoSetupSource {
  /** No connection: what downloads holds, and goes on once it is back. */
  setOffline(on: boolean): void;
  offline(): boolean;
  /** The next download (or the one under way) fails part of the way. */
  failNext(): void;
}

/** `firstRun`: the setup runs from nothing; otherwise everything is already there (Settings shows it in use). */
export function createMockAutoSetup(mock: PlaygroundMock, design: AutoSetupDesign, firstRun: boolean): MockAutoSetup {
  const facts = () => mock.store.getState().facts;
  const catalogs = () => facts().voiceCatalogue.catalogs as CatalogView[];
  const local = () => catalogs().find((catalog) => catalog.id === "local");
  const setInstalled = (id: string, installed: boolean) => mock.store.patch({ voiceCatalogue: { ...facts().voiceCatalogue, state: "ready", error: "", catalogs: catalogs().map((catalog) => ({ ...catalog,
    models: catalog.models.map((model) => model.id !== id ? model : { ...model, installed, builds: (model as { builds?: { installed: boolean }[] }).builds?.map((build) => ({ ...build, installed })) }) })) } } as never);

  // The engine's recommendation as the room has it; the slot's model where it has none.
  const settings = facts().voiceDraft ?? facts().voiceSettings;
  const recommended = (task: "stt" | "tts") => facts().voiceRecommendation?.[task]?.choice?.model ?? settings?.[task].model ?? null;
  const turnModel = local()?.models.find((model) => model.capabilities.includes("end-of-turn"))?.id ?? null;
  const size = (id: string | null) => {
    const model = local()?.models.find((candidate) => candidate.id === id) as { builds?: { id: string; downloadBytes: number }[]; recommendedBuild?: string } | undefined;
    return model?.builds?.find((build) => build.id === model.recommendedBuild)?.downloadBytes ?? model?.builds?.[0]?.downloadBytes ?? 0;
  };
  const model = (id: AutoItemId, name: string | null): AutoItem => ({ id, model: name, state: firstRun ? "queued" : "done", received: firstRun ? 0 : size(name), total: size(name) });
  let items: AutoItem[] = [
    ...(mock.kind === "app" ? [{ id: "service", model: null, state: firstRun ? "queued" : "done", received: 0, total: 0 } as AutoItem] : []),
    model("end-of-turn", turnModel), model("stt", recommended("stt")), model("tts", recommended("tts")),
  ];
  let snapshot: AutoSetupSnapshot = { started: !firstRun, items };
  const listeners = new Set<() => void>();
  const publish = () => { snapshot = { ...snapshot, items }; for (const listener of listeners) listener(); };
  const update = (id: AutoItemId, change: Partial<AutoItem>) => { items = items.map((item) => item.id === id ? { ...item, ...change } : item); publish(); };

  // From nothing: the models leave the room's catalogue (as on a new device); a browser starts paired with no machine.
  if (firstRun) {
    for (const item of items) if (item.model) setInstalled(item.model, false);
    if (mock.kind === "browser") mock.setUnpaired(true);
  }

  let timer: ReturnType<typeof setInterval> | null = null;
  let offline = false;
  let failing = false;
  let serviceTicks = 0;

  /** Every agent found here connected, once the service answers (the automatic answer to the agents question). */
  function connectAgents() {
    if (design.agents !== "automatic") return;
    const listing = facts().hostAgents[THIS.fp];
    for (const agent of listing?.value?.agents ?? []) if (agent.present && agent.registration !== "connected") void mock.actions.hostAgentAction?.(THIS.fp, agent.id, "connect");
  }

  function tick() {
    const current = items.find((item) => item.state === "queued" || item.state === "active" || item.state === "paused");
    if (!current) { stop(); return; }
    if (offline) { if (current.state !== "paused") update(current.id, { state: "paused" }); return; }
    if (current.id === "service") {
      serviceTicks += 1;
      const step = Math.min(SERVICE_STEPS.length - 1, Math.floor(serviceTicks / SERVICE_STEP_TICKS));
      if (serviceTicks >= SERVICE_STEPS.length * SERVICE_STEP_TICKS) { update("service", { state: "done", step: undefined }); connectAgents(); return; }
      update("service", { state: "active", step: SERVICE_STEPS[step] });
      return;
    }
    const received = Math.min(current.total, current.received + STEP * (0.75 + Math.random() * 0.5));
    if (failing && received > current.total * 0.4) {
      failing = false;
      update(current.id, { state: "failed", error: "voice.failure.download-failed" });
      if (current.id !== "end-of-turn") mock.store.patch({ voiceInstall: null } as never);
      return;
    }
    if (received >= current.total) {
      update(current.id, { state: "done", received: current.total });
      if (current.id !== "end-of-turn") mock.store.patch({ voiceInstall: null } as never);
      if (current.model) setInstalled(current.model, true);
      return;
    }
    update(current.id, { state: "active", received });
    if (current.id !== "end-of-turn" && current.model) mock.store.patch({ voiceInstall: { task: current.id, model: current.model, state: "running", fraction: received / current.total, error: "" } } as never);
  }

  function run() { if (!timer) timer = setInterval(tick, TICK_MS); }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    start() {
      if (snapshot.started) return;
      snapshot = { ...snapshot, started: true };
      publish();
      // No service to wait for (a browser): the agents are on the machine paired, connected from there.
      run();
    },
    retry(id) {
      update(id, { state: "queued", received: 0, error: undefined });
      run();
    },
    setOffline(on) {
      offline = on;
      if (!on) items = items.map((item) => item.state === "paused" ? { ...item, state: "active" } : item);
      publish();
    },
    offline: () => offline,
    failNext() { failing = true; },
  };
}
