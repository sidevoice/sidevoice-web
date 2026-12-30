import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* The paired machine the e2e specs talk to, answered at the page's own origin: its identity proved with a real P-256
 * key, and its Agents API faked (salvaged from #48). `onboarding` is the setup's record the page starts with. */

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const spki = publicKey.export({ type: "spki", format: "der" });
const hostFingerprint = createHash("sha256").update(spki).digest("base64url");
const pairing = {
  fp: hostFingerprint,
  public_key: spki.toString("base64"),
  host: "E2E Host",
  urls: ["http://127.0.0.1:4173"],
  rv: null,
  device_id: "device-e2e",
  token: "e2e-device-token",
  paired_at: 1_790_000_000,
};

/* Where the paired machine is for a page that runs as the app does (its host injected): an app keeps no plain address of
 * another machine, so not the page's own origin but a name of its own, over https. */
const APP_MACHINE = "https://first.e2e.example";

/* A second paired machine, elsewhere on the network (https), with its own key and token: the device is connected to
 * both at once. */
const second = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const secondSpki = second.publicKey.export({ type: "spki", format: "der" });
export const SECOND_HOST = "second.e2e.example";
const secondPairing = {
  fp: createHash("sha256").update(secondSpki).digest("base64url"),
  public_key: secondSpki.toString("base64"),
  host: "Second Host",
  urls: ["https://" + SECOND_HOST],
  rv: null,
  device_id: "device-e2e-2",
  token: "e2e-second-token",
  paired_at: 1_790_000_100,
};

// As the connector reports them: what it can do itself (`can`), and the steps by hand (`manual`) for each.
const foreignCodex = {
  id: "codex", label: "Codex", present: true, version: "1.0", registration: "foreign", connect: "manual", actionable: false,
  can: { connect: true, update: true, disconnect: true },
  manual: { replace: [{ command: "codex mcp remove sidevoice" }, { command: "codex mcp add sidevoice -- /opt/sidevoice/bin/connector mcp --stdio" }] },
};
const claude = (connected = false, actionable = true) => ({
  id: "claude", label: "Claude Code", present: true, version: "1.0", registration: connected ? "connected" : "not-connected",
  connect: "auto", actionable, can: { connect: true, update: true, disconnect: true },
  manual: { connect: [{ command: "claude mcp add sidevoice" }], disconnect: [{ command: "claude mcp remove sidevoice" }] },
});
export const listing = ({ connected = false, actionable = true } = {}) => ({
  agents: [foreignCodex, claude(connected, actionable)], scanned_at: "2026-10-02T12:00:00Z",
});

export async function respond(route, value, status = 200) {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(value) });
}

/** The paired machine, answering at the page's own origin (`inApp`: at APP_MACHINE); what it was asked, and how it answers next. */
export async function installHarness(page, { onboarding = { version: 1, choice: "remote", agents_done: false, completed_at: 1, trials: {}, baseline_release: 2 }, secondMachine = false, participants = {}, agents = null, microphone = "granted", voiceReady = true, bareIdentity = false, inApp = false } = {}) {
  // `presentation`: every presentation request, with the machine it went to and the token it carried.
  // `renames`: every rename the room was asked for (`/api/presentation/rename`), the thread and the title as sent; `renameMode`: "normal" takes
  // it (the machine's next list has the name), "refuse" says the room could not save it.
  const fake = { scans: 0, hostMode: "normal", connectMode: "success", authorization: [], presentation: [], renames: [], renameMode: "normal" };
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const machine = url.host === SECOND_HOST ? "second" : "first";
    if (machine === "second" && !secondMachine) return route.abort();
    if (pathname === "/api/rendezvous") return respond(route, { kind: "node", fingerprint: hostFingerprint });
    if (pathname === "/api/device/identity") {
      const nonce = url.searchParams.get("nonce") || "";
      const key = machine === "second" ? second.privateKey : privateKey;
      // As the core answers: the name it was asked under (the request's host, without port or brackets), signed with the nonce.
      const signedHost = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
      const host_signature = sign("sha256", Buffer.from(`sidevoice-node-identity-v2\n${signedHost}\n${nonce}`), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
      const answer = { public_key: machine === "second" ? secondPairing.public_key : pairing.public_key, signed_host: signedHost, host_signature };
      // `bareIdentity` adds the bare-nonce proof the core keeps for its local channel only, for a build of the page
      // older than the host-bound one (the perf job's base build): over TCP the core no longer sends it.
      if (bareIdentity) answer.signature = sign("sha256", Buffer.from(`sidevoice-node-identity:${nonce}`), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
      return respond(route, answer);
    }
    if (pathname.startsWith("/api/presentation")) fake.presentation.push({ machine, pathname, authorization: request.headers().authorization || "" });
    if (pathname === "/api/presentation") return respond(route, { binding: null, call: null, room: { web_build: null } });
    if (pathname === "/api/presentation/participants") return respond(route, { participants: participants[machine] ?? [] });
    if (pathname === "/api/presentation/history") return respond(route, { messages: [] });
    if (pathname === "/api/presentation/rename") {
      const body = request.postDataJSON();
      fake.renames.push({ machine, ...body });
      const row = (participants[machine] ?? []).find((person) => person.thread_id === body.thread_id);
      if (!row) return respond(route, { detail: { key: "room.thread_unknown", message: "That conversation was not found." } }, 404);
      if (fake.renameMode === "refuse") return respond(route, { detail: { key: "room.state_save_failed", message: "The state could not be saved." } }, 500);
      // The room keeps it trimmed and its whitespace collapsed (sidevoice-core room/titles.rs).
      row.title = String(body.title).split(/\s+/).filter(Boolean).join(" ");
      return respond(route, { status: "renamed", title: row.title });
    }
    if (pathname === "/api/host/agents") {
      fake.authorization.push(request.headers().authorization || "");
      if (fake.hostMode === "plain401") return respond(route, { detail: "not paired" }, 401);
      if (fake.hostMode === "revoked") return respond(route, { detail: "pairing revoked", error: "device.removed" }, 401);
      fake.scans++;
      return respond(route, agents ?? listing({ actionable: fake.scans >= 2 }));
    }
    if (pathname === "/api/host/agents/claude/connect") {
      fake.authorization.push(request.headers().authorization || "");
      if (fake.connectMode === "fail") return respond(route, { error: { key: "no-connector" } }, 503);
      return respond(route, listing({ connected: true }));
    }
    if (pathname.startsWith("/api/host/agents/")) return respond(route, listing());
    if (pathname === "/api/device/devices") return respond(route, { devices: [{ id: "device-e2e", name: "This browser", current: true }, { id: "device-phone", name: "Phone" }] });
    if (pathname.startsWith("/api/")) return respond(route, {});
    return route.continue();
  });
  // This device paired with that machine, its first setup finished (so the room shows, not the setup), and the page
  // pointed at the machine: the static site's own origin.
  // The microphone's permission as the browser reads it (the setup's microphone step, web#129): allowed unless a test
  // says otherwise, so a setup walked to a later step is not stopped at it. Only the read: nothing here opens a microphone.
  // The setup no longer takes the permission's word (web#188): an allowed microphone is one a stream opened, which only
  // the person's click does. So an allowed harness has nothing to ask (no getUserMedia: the setup's "none"), as a
  // browser without the API is.
  // Set on the prototypes: WebKit can hand the page a new MediaDevices object after this script ran, which an own property
  // set on the first one would miss (the setup then asked for the microphone, about one load in ten).
  await page.addInitScript((state) => {
    const permissions = navigator.permissions;
    if (!permissions) return;
    const status = Object.assign(new EventTarget(), { name: "microphone", state, onchange: null });
    const asked = Object.getPrototypeOf(permissions);
    const query = asked.query;
    asked.query = function (descriptor) { return descriptor?.name === "microphone" ? Promise.resolve(status) : query.call(this, descriptor); };
    // A computer with a microphone plugged in: the setup reads an allowed permission with no input device as "none found",
    // and a headless browser lists none.
    const devices = navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices);
    if (devices && state === "granted") Object.defineProperty(devices, "getUserMedia", { value: undefined, configurable: true });
    if (devices) devices.enumerateDevices = async () => [{ kind: "audioinput", deviceId: "default", groupId: "e2e", label: "", toJSON() { return this; } }];
  }, microphone);
  // A finished setup is a room whose voice works (the default flow shows the Voice setup card, not the stage, while the
  // models are not ready): the installed local transcription and voice the device's own settings choose, once the room
  // has read them. A spec that wants them missing passes `voiceReady: false`.
  if (voiceReady) await page.addInitScript(() => {
    const model = (id, capability) => ({ id, family: "e2e", capabilities: [capability], languages: ["en"], voices: [], installed: true,
      builds: [{ id: id + "/e2e", backend: "e2e", precision: "e2e", accelerator: "cpu", available: true, installed: true, reasons: [] }] });
    // Whenever the room reads the catalogue (it does again after a download, a change of settings, a retry), what it reads
    // is these models, installed: the harness has no engine to install them in.
    let seeded = null;
    const timer = setInterval(() => {
      const store = window.sidevoiceUI?.store;
      if (!store?.subscribe) return;
      clearInterval(timer);
      const seed = (state) => {
        const { voiceSettings, voiceCatalogue } = state.facts;
        if (!voiceSettings || !["ready", "failed"].includes(voiceCatalogue.state) || voiceCatalogue.catalogs === seeded) return;
        seeded = [{ id: "local", name: null, status: { stale: false }, models: [model(voiceSettings.stt.model, "stt"), model(voiceSettings.tts.model, "tts")] }];
        store.patch({ voiceCatalogue: { state: "ready", error: "", catalogs: seeded } });
      };
      store.subscribe(seed);
      seed(store.getState());
    }, 20);
  });
  await page.addInitScript(({ hostPairing, otherPairing, onboarding }) => {
    localStorage.setItem("sidevoice.pairings", JSON.stringify({ pairings: [hostPairing, ...(otherPairing ? [otherPairing] : [])] }));
    localStorage.setItem("sidevoice.onboarding", JSON.stringify(onboarding));
    // Machines in the list layout (VARIANTS machines B): these follow a machine from its row to its page and back.
    localStorage.setItem("sidevoice.variants", JSON.stringify({ machines: "b" }));
    window.__SIDEVOICE_TARGET__ = window.location.origin;
  }, { hostPairing: inApp ? { ...pairing, urls: [APP_MACHINE] } : pairing, otherPairing: secondMachine ? secondPairing : null, onboarding });
  return fake;
}


/** Waits for the stage's framing to be solved, and for the frame its answer asks for to be drawn. The creature host solves
 *  it on the pixels, one trial render a frame (StageFramer): once the creature is up, and again whenever the tile, the
 *  cards or the turn change. A browser with a GPU does it in a blink; one drawing in software (the CI's) spends a second or
 *  two of ~70 ms frames, in which the page asks for frames, its timers run late and the layer's own properties are
 *  written: a spec of what a settled page does (nothing), or of something timed, waits for this first. It returns at once
 *  where the browser can draw no creature (nothing is solved there), and after `timeout` where the answer never lands; `strict`,
 *  it throws in both cases instead. A creature that moves is framed again once its reach has been measured, which a busy machine ends
 *  many seconds after the first answer: `still`, it waits until it has been (its canvas says so, `data-reach`; one held still is never
 *  measured), and then until the framing has not changed for that many ms. */
export async function stageFramed(page, timeout = 30_000, { strict = false, still = 0 } = {}) {
  const until = Date.now() + timeout;
  if (!await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"))) {
    if (strict) throw new Error("stageFramed: this browser gives no WebGL, so no creature is drawn to frame");
    return;
  }
  // The asks of a change just made are made in the frames after it: a layer marked from the answer before it is stale.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  // `strict`: the answer must land within `timeout` (the spec fails there); else a page whose answer never lands goes on as it is.
  const framed = page.locator(".stage-tile .stage-voice[data-framed]").waitFor({ state: "attached", timeout });
  if (strict) await framed; else await framed.catch(() => {});
  if (still) await page.evaluate(({ still, left }) => new Promise((done) => {
    const layer = document.querySelector(".stage-tile .stage-voice"), start = performance.now();
    let changed = start;
    const watch = new MutationObserver(() => { changed = performance.now(); });
    watch.observe(layer, { attributes: true, attributeFilter: ["style", "data-framed"] });
    // (the framing its measure asks for is asked in the same task as it is said, so it is told from here on by `data-framed`)
    const measured = () => document.documentElement.dataset.motion === "still" || !!layer.closest(".stage-tile").querySelector('.stage-agent canvas[data-reach="measured"]');
    const poll = setInterval(() => {
      const now = performance.now();
      if (!measured()) changed = now;
      if (now - start < left && !(layer.hasAttribute("data-framed") && now - changed >= still)) return;
      clearInterval(poll);
      watch.disconnect();
      done();
    }, 50);
  }), { still, left: until - Date.now() });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** Serve the installed voice package as browser modules for deterministic host/WASM contract tests. */
export async function installVoicePackageRoute(page) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../node_modules/@sidevoice/voice");
  await page.route("**/voice-contract/**", (route) => {
    const relative = new URL(route.request().url()).pathname.split("/voice-contract/")[1];
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) return route.abort();
    return route.fulfill({ body: readFileSync(file), contentType: file.endsWith(".wasm") ? "application/wasm" : "text/javascript" });
  });
}
