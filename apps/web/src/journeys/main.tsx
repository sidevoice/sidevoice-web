import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../styles/app.css";
import "./journeys.css";
import { createRoot } from "react-dom/client";
// The components' words (@sidevoice/ui), registered before anything draws (i18n/translator.ts).
import "../i18n/translator";
import { LARGE_TEXT_SCALE } from "../lib/text-scale";
import { App } from "../app/App";
import { createRoomStore } from "../state/room-store";
import { NARROW_QUERY } from "../state/call-layout";
import { createOnboardingRepository, emptyOnboardingRecord } from "../services/onboarding-state";
import { BASE_FACTS, JOURNEYS, type Shot } from "./shots";
import { installApp, installedMembers } from "../host/testing";
import { CRASH_REPORTS_KEY } from "../services/crash-reports";
import { reportServiceFailure } from "../features/crash-reports/service-failures";
import { installLogSources } from "../features/crash-reports/log-sources";
import { fixtureLogSources } from "./log-fixtures";
import { SET_UP } from "./catalogue-kit";

/* The journeys' storyboard (journeys.html, served by the dev server only): every screen and state of the app laid out
 * as the person meets them, on a phone and a desktop, light and dark, each captioned. Not interactive: each frame is
 * the real app in one seeded state (?shot=<id>&theme=…), drawn at the device's width and scaled down here. */

const params = new URLSearchParams(location.search);
const shotId = params.get("shot");
const theme = params.get("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;
// ?scale=1.35: the phone's text size, as lib/text-scale.ts says it, for a shot of the layout at that size.
const scale = Number(params.get("scale"));
if (scale > 0) {
  document.documentElement.style.setProperty("--sv-text-scale", String(scale));
  document.documentElement.toggleAttribute("data-text-large", scale >= LARGE_TEXT_SCALE);
}
const root = createRoot(document.getElementById("root")!);

/** ?transcript=dock, on a phone: the transcript's button where the dock has ⋮, to compare with its place in the title's row. A
 *  stand-in of this page alone: it presses the app's own button, which is hidden with ⋮ (journeys.css). */
function dockTranscript() {
  const own = document.getElementById("transcript-toggle"), dock = document.querySelector("#call-controls .call-actions");
  if (!own || !dock || !matchMedia(NARROW_QUERY).matches) return;
  document.documentElement.dataset.transcript = "dock";
  const button = own.cloneNode(true) as HTMLElement;
  button.id = ""; button.className = "call-button";
  new MutationObserver(() => button.setAttribute("aria-expanded", own.getAttribute("aria-expanded")!)).observe(own, { attributes: true });
  button.onclick = () => own.click();
  dock.append(button);
}

const noop = () => undefined;
const later = () => Promise.resolve(undefined);

/** One shot, the whole page: the room's store seeded, the setup's record kept in memory, the actions doing nothing. */
function renderShot(shot: Shot) {
  document.documentElement.dataset.shot = "";
  const memory = new Map<string, string>();
  const record = shot.setup ? { ...emptyOnboardingRecord(), ...shot.setup.record } : { ...emptyOnboardingRecord(), ...SET_UP, ...shot.record };
  memory.set("sidevoice.onboarding", JSON.stringify(record));
  const repository = createOnboardingRepository({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
  // The variants this shot shows, read by this frame alone: the frames share one storage, and each shows its own.
  const getItem = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key: string) {
    return this === localStorage && key === "sidevoice.variants" ? JSON.stringify(shot.variants ?? {}) : getItem.call(this, key);
  };
  if (shot.updater) {
    const { status, mode = "automatic" } = shot.updater;
    installApp({ updater: {
      status: async () => status, settings: async () => ({ mode }), setMode: async () => ({ mode }), subscribe: () => noop,
      check: async () => status, download: async () => status, cancel: async () => undefined, restart: later } });
  }
  if (shot.floatingCard) {
    installApp({ ...installedMembers(), callControls: {
      settings: async () => ({ alwaysShown: false, corner: "tr", moved: true }), setAlwaysShown: async (alwaysShown: boolean) => ({ alwaysShown }),
      setCorner: async (corner: string) => ({ corner }), resetPlace: later, preview: noop } });
  }
  if (shot.shortcuts) {
    const now = shot.shortcuts as unknown as { shortcuts: Record<string, unknown> };
    installApp({ ...installedMembers(), shortcuts: {
      get: async () => now, set: async (_action: string, accelerator: string | null) => ({ accelerator, label: accelerator, state: "on", alternatives: [], voiceOver: false }),
      subscribe: () => noop, request: async () => now, setHeadset: async () => now } });
  }
  if (shot.desktop) {
    const status = shot.desktop.state as Record<string, unknown>;
    installApp({ ...installedMembers(), localHost: {
      state: async () => status, subscribe: () => noop, pairing: async () => null,
      start: later, stop: later, restart: later, serviceInstall: later, serviceUninstall: later, ...(shot.crashReports ? { revealLog: later } : {}), agents: async () => ({ agents: [
        { id: "claude-code", label: "Claude Code", version: "2.4" }, { id: "codex", label: "Codex", version: "0.157" }] }),
      ...(shot.desktop.pairingCode ? { pairingCode: async () => ({ code: "SV1.7KQ2-M9XA", expires_in: 600, reach: "direct" }) } : {}),
      ...(shot.desktop.version ? { version: async () => shot.desktop!.version, update: later } : {}),
      // Installing Sidevoice from the app, where a shot asks for it: running on, or failing at its download.
      ...(shot.desktop.install ? { install: () => Object.assign(shot.desktop!.install === "fails"
        ? new Promise((_, reject) => setTimeout(() => reject({ key: "install.network", step: "download" }), 0)) : new Promise(noop), { job: "j" }) } : {}),
    } });
  }
  if (shot.crashReports) {
    const { mode = "auto", noticeSeen = true, failures = [], logs } = shot.crashReports;
    // The mode is the app's, held here in memory as an app holds it: a change made in the frame stays in it and shows in it.
    let held = mode;
    installApp({ ...installedMembers(), crashReports: { get: async () => held, set: async (next: typeof mode) => { held = next; } },
      // An app says its build: the report's preview names the version it runs.
      build: { channel: "release", version: "0.33.1" } });
    // Whether the notice was put away is the page's, and this frame's own, kept in memory too (the frames share one storage).
    let stored = JSON.stringify({ noticeSeen });
    const read = Storage.prototype.getItem;
    const write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key: string) { return this === localStorage && key === CRASH_REPORTS_KEY ? stored : read.call(this, key); };
    Storage.prototype.setItem = function (key: string, value: string) { if (this === localStorage && key === CRASH_REPORTS_KEY) stored = value; else write.call(this, key, value); };
    for (const failure of failures) reportServiceFailure(failure);
    if (logs && logs !== "none") installLogSources(fixtureLogSources(logs.sample));
  }
  // The actions the runtime would bind: here they do nothing — but those the shot gives (a try that listens) — and a
  // pairing code is refused as the shot says.
  window.sidevoiceActions = new Proxy({}, { get: (_target, name) => typeof name === "string" && shot.actions?.[name] ? shot.actions[name] : name === "pairDevice"
    ? async () => { throw new Error(shot.pairRefusal ?? "unreachable"); }
    : name === "interfaceLanguage" ? () => "" : () => Promise.resolve(undefined) }) as typeof window.sidevoiceActions;
  const store = createRoomStore();
  store.patch({ ...BASE_FACTS, ...shot.facts } as never);
  (window as unknown as { __journeyStore: typeof store }).__journeyStore = store;
  root.render(<App store={store} runtime={false} onboarding={{ repository, startAt: shot.setup?.step }} />);
  setTimeout(async () => {
    if (params.get("transcript") === "dock") dockTranscript();
    await shot.after?.(document);
    if (shot.pairRefusal) {
      // A code for the NUC, valid for ten minutes, where the shot says it lists the machine; an address typed when it
      // says one; then Connect.
      const field = document.getElementById("device-pairing-code") as HTMLTextAreaElement | null;
      if (!field) return;
      type(field, sampleCode(shot.pairUrls ?? ["https://nuc.example:8768"]));
      await drawn();
      if (shot.pairAddress) {
        // Its field opened from the link under the code, unless it is open already.
        document.querySelector<HTMLButtonElement>("#device-pairing .pairing-address-toggle[aria-expanded=false]")?.click();
        await drawn();
        const address = document.getElementById("device-pairing-address") as HTMLInputElement | null;
        if (address) type(address, shot.pairAddress);
        await drawn();
      }
      field.form?.requestSubmit();
    }
  }, 300);
}

/** What a person typing puts in a field, as React hears it. */
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
const drawn = () => new Promise((resolve) => setTimeout(resolve, 50));
/** A pairing code as `npx sidevoice pair-device` prints it, for the NUC at `urls`, valid for ten minutes. */
function sampleCode(urls: string[]) {
  const payload = { v: 1, fp: "A".repeat(43), host: "NUC", urls, secret: "c2VjcmV0", exp: Math.floor(Date.now() / 1000) + 600 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const VIEWS = { phone: { width: 390, height: 844, scale: 0.42 }, desktop: { width: 1280, height: 800, scale: 0.3 } } as const;

/** The storyboard: each journey a row of its shots, each shot on a phone and a desktop, in the theme chosen. */
function Storyboard() {
  return (
    <main className="journeys">
      <header className="journeys-head">
        <h1>Sidevoice · Journeys</h1>
        <p>Every screen and state, as the person meets them. Each frame is the real app in one state; nothing here is live.</p>
        <nav aria-label="Theme"><a href="?theme=light" aria-current={theme === "light" ? "page" : undefined}>Light</a> · <a href="?theme=dark" aria-current={theme === "dark" ? "page" : undefined}>Dark</a></nav>
      </header>
      {JOURNEYS.map((journey) => (
        <section key={journey.id} className="journey" aria-labelledby={"j-" + journey.id}>
          <h2 id={"j-" + journey.id}>{journey.title}</h2>
          <p className="journey-note">{journey.note}</p>
          <ol className="journey-shots">
            {journey.shots.map((shot) => (
              <li key={shot.id} className="journey-shot">
                <div className="journey-frames">
                  {(shot.views ?? ["phone", "desktop"]).map((view) => {
                    const size = VIEWS[view];
                    return <div key={view} className="journey-frame" data-view={view} style={{ width: size.width * size.scale, height: size.height * size.scale }}>
                      <iframe title={`${shot.caption} (${view})`} loading="lazy" tabIndex={-1} src={`?shot=${shot.id}&theme=${theme}`}
                        style={{ width: size.width, height: size.height, transform: `scale(${size.scale})` }} />
                    </div>;
                  })}
                </div>
                <p className="journey-caption">{shot.caption}</p>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}

const shot = shotId ? JOURNEYS.flatMap((journey) => journey.shots).find((entry) => entry.id === shotId) : null;
if (shot) renderShot(shot);
else root.render(<Storyboard />);
