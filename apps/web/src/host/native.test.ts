import { afterEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { cardSeam, host } from ".";
import { browserDeviceName, browserShortcutModifier } from "./identity";
import { translator } from "../i18n/translator";
import { nativeHost, watchHostMember } from "./native";

const withHost = (members: Record<string, unknown> | undefined) => {
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: members && { host: members } });
  onTestFinished(() => { Reflect.deleteProperty(window, "__sidevoiceHost"); });
};

describe("a page outside an app", () => {
  test("has no member an app alone offers, and media is the page's", () => {
    withHost(undefined);
    const outside = host();
    expect(outside.identity.build).toBeNull();
    expect(nativeHost().identity.deviceName()).toBeNull();
    expect(outside.presence.media).toBe("page");
    expect(outside.voice.runs).toBe("page");
    expect(nativeHost().storage).toBeNull();
    for (const member of [nativeHost().microphone, outside.localHost, outside.reset, outside.muteShortcut, outside.mediaDuck, outside.textScale,
      outside.callControls, outside.callSurface, outside.cue, outside.audioRoute, outside.screen, outside.updater, outside.debug, outside.crashReports, outside.appLog]) expect(member).toBeNull();
    expect(cardSeam()).toBeNull();
  });

  test("an app that has injected an empty host offers nothing either", () => {
    withHost({});
    expect(nativeHost().storage).toBeNull();
    expect(host().localHost).toBeNull();
  });
});

describe("a host that arrives after the page's script", () => {
  test("is read where it is asked for, not kept", () => {
    withHost(undefined);
    expect(host().localHost).toBeNull();
    const localHost = { state: async () => ({ state: "absent" }), subscribe: () => () => {}, pairing: async () => null };
    withHost({ localHost });
    expect(host().localHost).toBe(localHost);
  });
});

describe("storage and reset", () => {
  const pairings = { read: async () => ({ pairings: [], pendingRevokes: [] }), write: async () => {} };
  const reset = { deleteAll: async () => ({}), resetReport: async () => null };

  test("pairings are the app's to keep on every OS, and the reset is offered only where the app can do it", () => {
    withHost({ pairings });
    expect(host().storage.pairings).toBe(pairings);
    expect(host().reset).toBeNull();
    withHost({ pairings, reset });
    expect(host().reset).toBe(reset);
  });

  test("a store without the functions the page calls is none", () => {
    withHost({ pairings: { read: async () => ({}) } });
    expect(nativeHost().storage).toBeNull();
  });

  test("a reset does not depend on the app keeping pairings", () => {
    withHost({ reset });
    expect(nativeHost().storage).toBeNull();
    expect(host().reset).toBe(reset);
  });

  test("uninstall is the reset's, where the app has it", () => {
    withHost({ reset });
    expect(host().reset?.uninstall).toBeUndefined();
    withHost({ reset: { ...reset, uninstall: async () => ({}) } });
    expect(typeof host().reset?.uninstall).toBe("function");
  });

  test("the old shape, a data member that holds both, is not read", () => {
    withHost({ data: { pairings, ...reset } });
    expect(nativeHost().storage).toBeNull();
    expect(host().reset).toBeNull();
  });
});

describe("identity", () => {
  test.each(["release", "nightly", "dev"] as const)("reads a %s build as the app says it", (channel) => {
    withHost({ build: { channel, version: "0.5.0", commit: "abcdef0123456789", date: "2026-10-13T08:00:00Z" } });
    expect(host().identity.build).toEqual({ channel, version: "0.5.0", commit: "abcdef0123456789", date: "2026-10-13T08:00:00Z" });
  });

  test("a build without commit or date has them null", () => {
    withHost({ build: { channel: "dev", version: "0.5.0-dev" } });
    expect(host().identity.build).toEqual({ channel: "dev", version: "0.5.0-dev", commit: null, date: null });
  });

  test("outside the app, or with an app too old to say its build, there is none", () => {
    withHost(undefined);
    expect(host().identity.build).toBeNull();
    withHost({ localHost: {} });
    expect(host().identity.build).toBeNull();
  });

  // A newer app's channel (sidevoice-core#112) is a build all the same, of a channel this version does not know.
  test.each([{ channel: "beta", version: "0.5.0" }, { version: "0.5.0" }, { channel: 7, version: "0.5.0", arch: "arm64" }])("an unknown channel is an unknown one: %j", (build) => {
    withHost({ build });
    expect(host().identity.build).toEqual({ channel: "unknown", version: "0.5.0", commit: null, date: null });
  });

  test("extra fields are ignored, and a field of a shape it does not know is none", () => {
    withHost({ build: { channel: "release", version: "0.5.0", commit: 42, date: { at: "x" }, signed: true } });
    expect(host().identity.build).toEqual({ channel: "release", version: "0.5.0", commit: null, date: null });
  });

  test("a build that is not an object is no build", () => {
    withHost({ build: "nightly" });
    expect(host().identity.build).toBeNull();
  });

  test("the computer's name is trimmed, and none when it is empty or not text", () => {
    withHost({ deviceName: "  Mac de Ana " });
    expect(host().identity.deviceName()).toBe("Mac de Ana");
    withHost({ deviceName: "   " });
    expect(nativeHost().identity.deviceName()).toBeNull();
    withHost({ deviceName: 7 });
    expect(nativeHost().identity.deviceName()).toBeNull();
  });

  test("a name is always there: the computer's where the app has one, else what this browser is", () => {
    withHost({ deviceName: "Mac de Ana" });
    expect(host().identity.deviceName()).toBe("Mac de Ana");
    withHost({});
    expect(host().identity.deviceName()).toBe(browserDeviceName());
    withHost({ deviceName: "  " });
    expect(host().identity.deviceName()).toBe(browserDeviceName());
  });
});

describe("presence", () => {
  test("the app owns the lock screen's media where it says so", () => {
    withHost({ presence: { media: "app" } });
    expect(host().presence.media).toBe("app");
    withHost({ presence: { media: "page" } });
    expect(host().presence.media).toBe("page");
    withHost({ mediaKeys: "native" });
    expect(host().presence.media).toBe("page");
  });
});

describe("the shortcut modifier and the transport", () => {
  test("an app says its modifier's label, and the browser's stands where it says none", () => {
    withHost({ shortcutModifier: "⌘" });
    expect(host().identity.shortcutModifier).toBe("⌘");
    withHost({ shortcutModifier: " Strg " });
    expect(host().identity.shortcutModifier).toBe("Strg");
    for (const bad of ["", "  ", 7, null]) {
      withHost({ shortcutModifier: bad });
      expect(host().identity.shortcutModifier).toBe(browserShortcutModifier());
    }
    withHost({});
    expect(host().identity.shortcutModifier).toBe(browserShortcutModifier());
  });

  test("an app that still says `os` is not read for it: no system is asked", () => {
    withHost({ os: "ios" });
    expect(host().identity).not.toHaveProperty("os");
    expect(host().identity.shortcutModifier).toBe(browserShortcutModifier());
  });
});

describe("the old name", () => {
  test("is not read: the web and the app ship together", () => {
    Object.defineProperty(window, "__sidevoiceDesktop", { configurable: true, value: { host: { build: { channel: "release", version: "0.3.0" }, localHost: {
      state: async () => ({}), subscribe: () => () => {}, pairing: async () => null } } } });
    onTestFinished(() => { Reflect.deleteProperty(window, "__sidevoiceDesktop"); });
    expect(host().identity.build).toBeNull();
    expect(host().localHost).toBeNull();
    expect(cardSeam()).toBeNull();
  });
});

describe("voice", () => {
  test("the app's voice and engine are the app's own objects, and an app without a voice runs none", () => {
    const voice = { call: () => {} };
    const engine = { catalogs: async () => [] };
    withHost({ voice, engine });
    expect(nativeHost().voice?.voice).toBe(voice);
    expect(nativeHost().voice?.engine).toBe(engine);
    expect(host().voice.runs).toBe("app");
    withHost({ engine });
    expect(nativeHost().voice).toBeNull();
    expect(host().voice.runs).toBe("page");
  });
});

describe("the members an app calls through", () => {
  test("a member is offered only with the functions the page calls", () => {
    withHost({
      localHost: { state: async () => ({}), subscribe: () => () => {} },
      muteShortcut: { get: async () => ({}) },
      callControls: { settings: async () => ({}) },
      callSurface: { active: () => true },
      cue: { start() {} },
      audioRoute: { open: async () => {}, current: async () => null },
      screen: {},
      updater: { cancel: async () => {} },
      crashReports: { set: async () => {} },
      appLog: {},
    });
    expect(host().screen).toBeNull();
    expect(host().localHost).toBeNull();
    expect(host().muteShortcut).toBeNull();
    expect(host().callControls).toBeNull();
    expect(host().callSurface).toBeNull();
    expect(host().cue).toBeNull();
    expect(host().audioRoute).toBeNull();
    expect(host().updater).toBeNull();
    expect(host().crashReports).toBeNull();
    expect(host().appLog).toBeNull();
  });

  test("a complete member is the app's own object", () => {
    const localHost = { state: async () => ({}), subscribe: () => () => {}, pairing: async () => null };
    const muteShortcut = { get: async () => ({}), set: async () => ({}) };
    const callControls = { settings: async () => ({}), setAlwaysShown: async () => ({}) };
    const updater = { status: async () => ({}), cancel: async () => {} };
    const callSurface = { active: () => true, still() {}, forget() {} };
    const cue = { start() {}, stop() {} };
    const audioRoute = { open: async () => {}, current: async () => null, subscribe: () => () => {} };
    const screen = { locked: async () => false };
    const crashReports = { get: async () => "auto", set: async () => {}, subscribe: () => () => {} };
    withHost({ localHost, muteShortcut, callControls, callSurface, cue, audioRoute, screen, updater, crashReports });
    expect(host().screen).toBe(screen);
    expect(host().callSurface).toBe(callSurface);
    expect(host().cue).toBe(cue);
    expect(host().audioRoute).toBe(audioRoute);
    expect(host().localHost).toBe(localHost);
    expect(host().muteShortcut).toBe(muteShortcut);
    expect(host().callControls).toBe(callControls);
    expect(host().updater).toBe(updater);
    expect(host().crashReports).toBe(crashReports);
  });

  test("the microphone is whatever the app says, a settings link alone included, and its help is always there", () => {
    const microphone = { openSettings: async () => {} };
    withHost({ microphone });
    expect(nativeHost().microphone).toBe(microphone);
    expect(host().microphone.openSettings).toBe(microphone.openSettings);
    expect(host().microphone.state).toBeUndefined();
    expect(host().microphone.help("en").steps.length).toBeGreaterThan(0);
    withHost({ microphone: "granted" });
    expect(nativeHost().microphone).toBeNull();
    expect(host().microphone.openSettings).toBeUndefined();
  });

  test("a live member of the app's microphone stays live through the host's", () => {
    let listening = 0;
    const microphone = Object.freeze({ get listeners() { return listening; }, help: () => ({ steps: ["Open it."] }) });
    withHost({ microphone });
    listening = 2;
    expect((host().microphone as unknown as { listeners: number }).listeners).toBe(2);
  });
});

describe("the microphone's help", () => {
  test("is the app's words, asked in the page's language, and shown as they are", () => {
    const help = (language: string) => ({ steps: [language === "es" ? "Abre Ajustes." : "Open Settings."], openSettings: "Open it" });
    withHost({ microphone: Object.freeze({ help }) });
    expect(host().microphone.help("es")).toEqual({ steps: ["Abre Ajustes."], openSettings: "Open it" });
    expect(host().microphone.help("en")).toEqual({ steps: ["Open Settings."], openSettings: "Open it" });
  });

  test("in a browser is the web's own, from its catalogue, in the language asked and English otherwise", () => {
    withHost(undefined);
    expect(host().microphone.help("en").steps[0]).toBe(translator("en")("wizard.mic.denied.site"));
    expect(host().microphone.help("es").steps[0]).toBe(translator("es")("wizard.mic.denied.site"));
    expect(host().microphone.help("tlh").steps[0]).toBe(translator("en")("wizard.mic.denied.site"));
    expect(host().microphone.help("en").openSettings).toBeUndefined();
  });

  test("an answer the page cannot draw is not help: the browser's stands", () => {
    const browser = (() => { withHost(undefined); return host().microphone.help("en"); })();
    for (const found of [undefined, null, "text", {}, { steps: [] }, { steps: [""] }, { steps: [1] }, { steps: ["x"], openSettings: 3 }]) {
      withHost({ microphone: { help: () => found } });
      expect(host().microphone.help("en")).toEqual(browser);
    }
    withHost({ microphone: { help: () => { throw new Error("no words"); } } });
    expect(host().microphone.help("en")).toEqual(browser);
    withHost({ microphone: { help: "not a function" } });
    expect(host().microphone.help("en")).toEqual(browser);
  });
});

describe("debug", () => {
  test("is the app's own object, so its getters stay live", () => {
    let inspectable = false;
    const debug = { available: ["inspectable"], get inspectable() { return inspectable; }, compositingBorders: false, repaintCounters: false, set: async () => {} };
    withHost({ debug });
    expect(host().debug).toBe(debug);
    inspectable = true;
    expect(host().debug?.inspectable).toBe(true);
  });

  test("a platform with no switches still has the seam: an empty list", () => {
    withHost({ debug: { available: [], inspectable: false, compositingBorders: false, repaintCounters: false, set: async () => {} } });
    expect(host().debug?.available).toEqual([]);
  });

  test.each([
    ["none (a release, a browser)", undefined],
    ["not an object", "inspectable"],
    ["no list of switches", { inspectable: false, set: async () => {} }],
    ["a list that is not a list", { available: "inspectable", set: async () => {} }],
    ["no set", { available: ["inspectable"], inspectable: false }],
    ["set that is not a function", { available: ["inspectable"], set: true }],
    ["the seam before this one, with setInspectable", { inspectable: false, setInspectable: async () => {} }],
  ])("is none for %s", (_, debug) => {
    withHost({ debug });
    expect(host().debug).toBeNull();
  });
});

describe("the call controls card's seam", () => {
  test("is the card window's own, whatever it holds", () => {
    const seam = { subscribe: () => () => {}, run: () => {}, layout: () => {}, drag: () => {} };
    withHost({ callControls: seam });
    expect(cardSeam()).toBe(seam);
  });
});

describe("the host's message overlay", () => {
  test("is the app's table for a language, drawn over the catalogue by exact tag, then primary subtag, in every language", () => {
    const tables: Record<string, Record<string, string>> = {
      en: { "devices.speakerFixed": "Change it from Control Center." },
      es: { "devices.speakerFixed": "Cámbialo en el Centro de control." },
    };
    withHost({ messages: (language: string) => tables[language] });
    expect(translator("en")("devices.speakerFixed")).toBe("Change it from Control Center.");
    expect(translator("es")("devices.speakerFixed")).toBe("Cámbialo en el Centro de control.");
    expect(translator("es-419")("devices.speakerFixed")).toBe("Cámbialo en el Centro de control.");
    // A language without a table keeps the web's own words, as does a key the table lacks.
    expect(translator("de")("devices.speakerFixed")).toMatch(/Browser/);
    expect(translator("en")("devices.mic")).toBe("Microphone");
  });

  test("in a browser, or from an app that gives none or something else, changes nothing", () => {
    const browser = translator("en")("devices.speakerFixed");
    expect(browser).toMatch(/browser/);
    withHost(undefined);
    expect(host().messages("en")).toEqual({});
    withHost({ messages: () => "loud" });
    expect(translator("en")("devices.speakerFixed")).toBe(browser);
    withHost({ messages: () => { throw new Error("no"); } });
    expect(translator("en")("devices.speakerFixed")).toBe(browser);
    withHost({ messages: () => ({ "devices.speakerFixed": "", "devices.mic": 3 }) });
    expect(translator("en")("devices.speakerFixed")).toBe(browser);
    expect(translator("en")("devices.mic")).toBe("Microphone");
    withHost({ get messages() { throw new Error("no"); } });
    expect(translator("en")("devices.speakerFixed")).toBe(browser);
    expect(host().messages("en")).toEqual({});
  });
});

describe("the screen kept on", () => {
  const held = { supported: true, acquire: async () => "held", release: () => {}, onReleased: () => () => {} };
  test("an app that holds the screen itself is the one the page asks", async () => {
    withHost({ presence: { media: "app", screenAwake: held } });
    const awake = host().presence.screenAwake!;
    expect(awake.supported).toBe(true);
    expect(await awake.acquire()).toBe("held");
  });
  test("an app without one, or with half of one, has none: the browser's lock does not hold in its web view", () => {
    for (const presence of [{ media: "app" }, { media: "page" }, { media: "app", screenAwake: { acquire: held.acquire } }, { media: "app", screenAwake: "yes" }]) {
      withHost({ presence });
      expect(host().presence.screenAwake).toBeNull();
    }
    withHost({});
    expect(host().presence.screenAwake).toBeNull();
  });
  test("a browser has its own", () => {
    withHost(undefined);
    expect(host().presence.screenAwake).not.toBeNull();
  });
});

test("a member the app offers late is watched for a while, told once it is there, and never in a browser", () => {
  vi.useFakeTimers();
  try {
    // A browser: nothing to watch.
    Reflect.deleteProperty(window, "__sidevoiceHost");
    const timers = vi.getTimerCount();
    const none = vi.fn();
    watchHostMember("cue", none)();
    expect(vi.getTimerCount()).toBe(timers);
    // An app whose cue comes after a reply: told once it is there, and no more looking after.
    let cue: object | null = null;
    Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { get cue() { return cue; } } } });
    const arrived = vi.fn();
    watchHostMember("cue", arrived);
    vi.advanceTimersByTime(1000);
    expect(arrived).not.toHaveBeenCalled();
    cue = {};
    vi.advanceTimersByTime(250);
    expect(arrived).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(arrived).toHaveBeenCalledTimes(1);
    // One that never comes is given up on after half a minute.
    cue = null;
    const never = vi.fn();
    watchHostMember("cue", never);
    vi.advanceTimersByTime(30_000);
    expect(vi.getTimerCount()).toBe(timers);
    expect(never).not.toHaveBeenCalled();
    // Already there when the watch begins (it came between the caller's look and its subscription): told at once, and
    // nothing left to look for.
    cue = {};
    const there = vi.fn();
    watchHostMember("cue", there);
    expect(there).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(timers);
  } finally {
    vi.useRealTimers();
    Reflect.deleteProperty(window, "__sidevoiceHost");
  }
});

describe("the call link", () => {
  test("is the page's own socket outside an app, and the app's where it holds the link", () => {
    withHost(undefined);
    expect(host().callLink.runs).toBe("page");
    expect(nativeHost().callLink).toBeNull();
    const socket = { readyState: 0 };
    const open = vi.fn(() => socket);
    withHost({ callLink: { open } });
    const link = host().callLink;
    expect(link.runs).toBe("app");
    expect(link.open("wss://core.example/api/presentation/ws", ["sidevoice", "sidevoice.token.t"], "fp-mac")).toBe(socket);
    expect(open).toHaveBeenCalledWith("wss://core.example/api/presentation/ws", ["sidevoice", "sidevoice.token.t"], "fp-mac");
  });

  test("an app's member without `open` is no link: the page keeps its own", () => {
    withHost({ callLink: {} });
    expect(host().callLink.runs).toBe("page");
  });
});

describe("the way to a machine", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const URL_ = "https://192.168.1.20:10829/api/device/devices";

  test("is the browser's own fetch outside an app", async () => {
    const page = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", page);
    withHost(undefined);
    await host().machines.fetch("fp-mac")(URL_, { method: "DELETE" });
    expect(page).toHaveBeenCalledWith(URL_, { method: "DELETE" });
  });

  test("in an app is the app's, with the machine's fingerprint, and answers as a fetch does; only this computer is asked by the page", async () => {
    const page = vi.fn(async () => new Response("here"));
    vi.stubGlobal("fetch", page);
    let answer = { status: 401, headers: [["x-kind", "a"]], body: '{"error":"device.removed"}' };
    const request = vi.fn(async () => answer);
    withHost({ machines: { request } });
    const ask = host().machines.fetch("fp-mac");
    const refused = await ask(URL_, { method: "PATCH", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: "{}" });
    expect(request).toHaveBeenCalledWith({ url: URL_, machine: "fp-mac", method: "PATCH", body: "{}", timeout: 60_000,
      headers: [["authorization", "Bearer t"], ["content-type", "application/json"]] }, undefined);
    expect([refused.status, refused.headers.get("x-kind"), await refused.json()]).toEqual([401, "a", { error: "device.removed" }]);
    answer = { status: 204, headers: [], body: "" };
    expect((await ask(URL_)).status).toBe(204);
    // A redirect is not an answer.
    answer = { status: 307, headers: [["location", "https://elsewhere.example"]], body: "" };
    await expect(ask(URL_)).rejects.toThrow(TypeError);
    expect(page).not.toHaveBeenCalled();
    // An http address of another computer is the app's to refuse: never the page's to send.
    for (const url of ["http://192.168.1.20:10829/a", "http://127.0.0.1.attacker.net/a", "http://localhost.attacker.net/a"]) await ask(url).catch(() => {});
    expect(page).not.toHaveBeenCalled();
    for (const url of ["http://127.0.0.1:43127/api/host/status", "http://localhost:10829/a", "http://[::1]:10829/a"]) expect(await (await ask(url)).text()).toBe("here");
  });

  test("a failure carries the app's key for it, and a request given up is an abort", async () => {
    const request = vi.fn((_asked: unknown, signal?: AbortSignal) => new Promise((_, reject) => {
      if (signal) signal.addEventListener("abort", () => reject({ key: "machine_cancelled" })); else reject({ key: "machine_untrusted" });
    }));
    withHost({ machines: { request } });
    const ask = host().machines.fetch("fp-mac");
    await expect(ask(URL_)).rejects.toMatchObject({ name: "TypeError", code: "machine_untrusted" });
    const giveUp = new AbortController(), asked = ask(URL_, { signal: giveUp.signal });
    giveUp.abort();
    await expect(asked).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("the camera for the pairing code", () => {
  test("is the app's when it has what the page calls (its permission() is not), and nothing in a browser", () => {
    withHost(undefined);
    expect(host().codeScanner).toBeNull();
    const codeScanner = { permission: async () => "granted", request: async () => "granted", scan: async () => ({ status: "cancelled" }), cancel: async () => {}, openSettings: async () => {} };
    withHost({ codeScanner });
    expect(host().codeScanner).toBe(codeScanner);
    withHost({ codeScanner: { scan: codeScanner.scan } });
    expect(host().codeScanner).toBeNull();
    const { permission: _unused, ...withoutPermission } = codeScanner;
    withHost({ codeScanner: withoutPermission });
    expect(host().codeScanner).toBe(withoutPermission);
  });
});
