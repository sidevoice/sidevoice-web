import type {
  AppBuild, AppLogBridge, AppUpdater, AppVoice, CallControlsBridge, CallLinkBridge, AudioRouteBridge, CallSurfaceBridge, CodeScannerBridge, CrashReportsBridge, CueBridge, Host, HostDebugBridge, HostIdentity, HostPresence, HostStorage, LocalHostBridge,
  MediaDuckBridge, MessageOverlay, MachinesBridge, MachineTransport, MicrophoneBridge, MuteShortcutBridge, PairingsStore, ResetBridge, ScreenAwake, ScreenBridge, ShortcutsBridge, TextScaleBridge,
} from "./types";

/* What an app injects into its page: `window.__sidevoiceHost`, the object the desktop and mobile apps share
 * (sidevoice-desktop `docs/BRIDGE.md`). Its `host` has one optional member per thing the app offers, and a member that is
 * there is offered. A member is looked for as it is asked for, and used only when it has the functions the page calls: an
 * app before a member has none of it, and the page then shows nothing of it. The members are the app's own objects, passed
 * through as they are: a live getter stays live. `version` says which contract the app speaks; `snapshot()` and `run()` are
 * the app's presence protocol, which it reads and calls and the page does not touch.
 *
 * There is no other name: the web and the app ship together, and the one they used before (`__sidevoiceDesktop`) is not read. */
declare global {
  interface Window {
    __sidevoiceHost?: { version?: number; host?: Record<string, unknown> } & Record<string, unknown>;
  }
}

type Injected = Record<string, unknown>;

function injected(): Injected | undefined {
  return (globalThis.window as Window | undefined)?.__sidevoiceHost?.host;
}

/** A member the app offers, when it is an object with every one of `functions`. */
function member<T>(app: Injected | undefined, name: string, functions: readonly string[]): T | null {
  const found = app?.[name] as Record<string, unknown> | undefined;
  return found && functions.every((fn) => typeof found[fn] === "function") ? found as T : null;
}

function build(app: Injected | undefined): AppBuild | null {
  const found = app?.build as Record<string, unknown> | undefined;
  if (!found || typeof found !== "object") return null;
  const channel = found.channel === "release" || found.channel === "nightly" || found.channel === "dev" ? found.channel : "unknown";
  const text = (value: unknown) => typeof value === "string" ? value : null;
  return { channel, version: text(found.version) ?? "", commit: text(found.commit), date: text(found.date) };
}

const named = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : null;

/** The members an app offers through the global it injects, `null` for the rest; the identity here is what the app says
 *  (its build, its computer's name, its shortcut modifier), the browser's to tell where it does not. */
export type NativeHost = Omit<Host, "callLink" | "exclusive" | "systemTextSize" | "identity" | "microphone" | "machines" | "presence" | "storage" | "voice"> & {
  identity: Omit<HostIdentity, "deviceName" | "shortcutModifier" | "followKeyboardLayout"> & { deviceName(): string | null; shortcutModifier: string | null };
  /** The app's permission bridge, and its help for a blocked one when it words it. */
  microphone: Partial<MicrophoneBridge> | null;
  /** An app hosts this page: it injected a host, even an empty one (an old app that says nothing of itself). */
  inApp: boolean;
  presence: Pick<HostPresence, "media"> & { /** The app's own hold on the screen, where it has one (a phone's webview has no Screen Wake Lock that holds); null where the app has none (the desktop app, or one that predates the member): the page offers no hold there, and the browser's lock is not handed in its place. */ screenAwake: ScreenAwake | null };
  /** The app's way to a paired machine; null where the page asks it itself. */
  machines: MachineTransport | null;
  /** The app's pairings; null where it keeps none for the page. */
  storage: { pairings: PairingsStore } | null;
  /** The call's link to the room the app holds; null where the page opens its own socket. */
  callLink: CallLinkBridge | null;
  /** The voice and the models the app runs for the page; null where the page runs them. */
  voice: AppVoice | null;
};

/** The app's overlay for one language, as the app gives it (it is read as every text is drawn, so it is not copied or
 *  filtered: the translator takes only the texts that are text). An app without one, a language it has none for, or one
 *  that fails, has none. */
function overlay(app: Injected | undefined, language: string): MessageOverlay {
  try {
    const found = app?.messages;
    if (typeof found !== "function") return {};
    const table: unknown = found.call(app, language);
    return table && typeof table === "object" ? table as MessageOverlay : {};
  } catch { return {}; }
}

/** The app's overlay for `language` without the rest of the host: the translator's source. */
export function messageOverlay(language: string): MessageOverlay {
  return overlay(injected(), language);
}

/** Whether a request stays on this computer, where the page asks for itself: its own files, or this computer's core. */
function staysHere(url: URL): boolean {
  return url.origin === globalThis.location?.origin || /^http:\/\/(127(\.\d{1,3}){3}|localhost|\[::1\])(:\d+)?$/.test(url.origin);
}

/** The longest a request to a machine may take where its caller gives it up sooner by itself: past a held answer's 25 s. */
const MACHINE_TIMEOUT_MS = 60_000;

/** `fetch` for `machine` (its fingerprint), sent by the app: a failure is a TypeError as a browser's is, with the app's key for it
 *  (`machine_untrusted`, `machine_unencrypted`…) as its `code`, and a request given up an AbortError. Text goes and text comes back. */
function machineFetch(machines: MachinesBridge, machine: string): typeof fetch {
  return async (input, init = {}) => {
    const url = new URL(String(input), globalThis.location?.href);
    if (staysHere(url)) return fetch(input, init);
    const { signal } = init;
    signal?.throwIfAborted();
    let answer;
    try {
      answer = await machines.request({
        url: url.href, machine, method: init.method ?? "GET", headers: [...new Headers(init.headers)],
        body: init.body == null ? null : String(init.body), timeout: MACHINE_TIMEOUT_MS,
      }, signal ?? undefined);
    } catch (error) {
      signal?.throwIfAborted();
      const code = (error as { key?: unknown } | null)?.key;
      throw Object.assign(new TypeError("the machine did not answer the request"), typeof code === "string" ? { code } : {});
    }
    // A redirect is refused as `redirect: "error"` does: the app follows none, and the page asked for none.
    if (answer.status >= 300 && answer.status < 400) throw new TypeError("the machine answered with a redirect");
    // A status that has no body takes none, not even an empty one.
    return new Response([204, 205].includes(answer.status) ? null : answer.body, { status: answer.status, headers: answer.headers });
  };
}

export function nativeHost(): NativeHost {
  const app = injected();
  const pairings = app?.pairings as PairingsStore | undefined;
  const storage: HostStorage | null = pairings && typeof pairings.read === "function" && typeof pairings.write === "function" ? { pairings } : null;
  const machines = member<MachinesBridge>(app, "machines", ["request"]);
  const presence = app?.presence as { media?: unknown; screenAwake?: unknown } | undefined;
  const screenAwake = presence?.screenAwake as Partial<ScreenAwake> | undefined;
  const debug = app?.debug as Partial<HostDebugBridge> | undefined;
  const microphone = app?.microphone as Partial<MicrophoneBridge> | undefined;
  const updater = app?.updater as AppUpdater | undefined;
  return {
    inApp: app !== undefined,
    messages: (language) => overlay(app, language),
    identity: {
      build: build(app),
      deviceName: () => named(app?.deviceName),
      shortcutModifier: named(app?.shortcutModifier),
    },
    microphone: microphone && typeof microphone === "object" ? microphone : null,
    voice: app?.voice ? { voice: app.voice as AppVoice["voice"], engine: app.engine as AppVoice["engine"] } : null,
    presence: {
      media: presence?.media === "app" ? "app" : "page",
      // Used only when it has the functions the page calls, as every member is.
      screenAwake: screenAwake && typeof screenAwake.acquire === "function" && typeof screenAwake.release === "function" && typeof screenAwake.onReleased === "function" ? screenAwake as ScreenAwake : null,
    },
    machines: machines && { fetch: (machine) => machineFetch(machines, machine) },
    storage,
    callLink: member<CallLinkBridge>(app, "callLink", ["open"]),
    localHost: member<LocalHostBridge>(app, "localHost", ["state", "subscribe", "pairing"]),
    reset: member<ResetBridge>(app, "reset", ["deleteAll", "resetReport"]),
    muteShortcut: member<MuteShortcutBridge>(app, "muteShortcut", ["get", "set"]),
    shortcuts: member<ShortcutsBridge>(app, "shortcuts", ["get"]),
    mediaDuck: member<MediaDuckBridge>(app, "mediaDuck", ["get", "set"]),
    textScale: member<TextScaleBridge>(app, "textScale", ["get"]),
    callControls: member<CallControlsBridge>(app, "callControls", ["settings", "setAlwaysShown"]),
    callSurface: member<CallSurfaceBridge>(app, "callSurface", ["active", "still", "forget"]),
    cue: member<CueBridge>(app, "cue", ["start", "stop"]),
    audioRoute: member<AudioRouteBridge>(app, "audioRoute", ["open", "current", "subscribe"]),
    screen: member<ScreenBridge>(app, "screen", ["locked"]),
    crashReports: member<CrashReportsBridge>(app, "crashReports", ["get", "set"]),
    appLog: member<AppLogBridge>(app, "appLog", ["read"]),
    codeScanner: member<CodeScannerBridge>(app, "codeScanner", ["request", "scan", "cancel", "openSettings"]),
    updater: updater && typeof updater.status === "function" ? updater : null,
    debug: debug && Array.isArray(debug.available) && typeof debug.set === "function" ? debug as HostDebugBridge : null,
  };
}

/** How often, and how many times, a member an app offers late is looked for (`watchHostMember`): every quarter of a second
 *  for the first half minute of the watch. */
const LATE_MEMBER = { everyMs: 250, looks: 120 } as const;

/** Calls `arrived` once the app's host offers `name`: at once if it already does (it may have come since the caller last
 *  looked), else when it does. An app may offer a member only after a reply of its own, soon after the page loads (iOS's
 *  `cue`: whether the phone has a player is asked once, as the page loads), and says nothing when it does, so the member is
 *  looked for again, a while: never in a browser (no app to offer it), never once it is there. Returns the unsubscription. */
export function watchHostMember(name: string, arrived: () => void): () => void {
  if (!(globalThis.window as Window | undefined)?.__sidevoiceHost) return () => undefined;
  if (injected()?.[name]) { arrived(); return () => undefined; }
  let left: number = LATE_MEMBER.looks;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    if (injected()?.[name]) { arrived(); return; }
    if (--left > 0) timer = setTimeout(look, LATE_MEMBER.everyMs);
  };
  timer = setTimeout(look, LATE_MEMBER.everyMs);
  return () => clearTimeout(timer);
}

/** The seam of the app's call controls card, in the card's own window: its contract is the card's (call-controls/host.ts),
 *  not the room's `callControls` member, which carries the same name there. */
export function nativeCardSeam(): unknown {
  return injected()?.callControls ?? null;
}
