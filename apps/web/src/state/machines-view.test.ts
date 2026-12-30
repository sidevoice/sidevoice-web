import { expect, test } from "vitest";
import { createRoomSessionStore, reachMismatch, reachNote, unreached, type SessionFacts } from "./room-session-state.js";

const remote = {
  fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"],
  device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false,
};

test("an unavailable native host keeps a stable row without a pairing, beside a remote that says its own link", () => {
  const store = createRoomSessionStore({
    pairings: [remote], machineLinks: { "fp-nuc": { reach: "ok", via: "node" } }, localHostAvailable: true,
    localHostStatus: { state: "backoff", reachable: false, attempts: 4, limit: 8 },
  });

  const [local, nuc] = store.getState().machines;
  expect(local).toMatchObject({ id: "local-host", pairingId: undefined, host: "", local: true, state: "offline" });
  expect(nuc).toMatchObject({ id: "fp-nuc", local: false, state: "connected", reach: "direct" });
  expect(local).not.toHaveProperty("inUse");
  expect(JSON.stringify(local)).not.toMatch(/token|url|fingerprint/i);
});

test("native reachability, rather than service state, makes the local machine connected", () => {
  const store = createRoomSessionStore({
    pairings: [{ ...remote, fp: "fp-local", host: "MacBook", local: true, urls: ["http://127.0.0.1:43127"] }],
    localHostAvailable: true, localHostStatus: { state: "service-failed", reachable: true, installed: true, service: "launchd" },
  });

  expect(store.getState().machines[0]).toMatchObject({ id: "local-host", pairingId: "fp-local", host: "MacBook", state: "connected", reach: "direct" });
});

test("every remote machine's row says its own link: none of them is the one in use", () => {
  const pairings = ["fp-a", "fp-b", "fp-c", "fp-d"].map((fp) => ({ ...remote, fp, host: fp }));
  const store = createRoomSessionStore({ pairings, machineLinks: {
    "fp-a": { reach: "ok", via: "node" }, "fp-b": { reach: "ok", via: "node" }, "fp-c": { reach: "away", via: "" },
  } });

  expect(store.getState().machines.map((m) => [m.id, m.state, m.reach])).toEqual([
    ["fp-a", "connected", "direct"], ["fp-b", "connected", "direct"], ["fp-c", "offline", "offline"], ["fp-d", "checking", "checking"]]);
  expect(store.getState().machines.some((m) => "inUse" in m || "selectable" in m)).toBe(false);
});

test("the no-machine state stays empty when the desktop bridge says no local host exists", () => {
  const store = createRoomSessionStore({ localHostAvailable: true, localHostStatus: { state: "absent" } });
  expect(store.getState().machines).toEqual([]);
});

// Two machines can each have a conversation the room calls "t1": the page tells them apart by machine.
const nuc = { ...remote, fp: "fp-nuc", host: "NUC" }, ws = { ...remote, fp: "fp-ws", host: "Workstation", alias: true };
const row = (node: string, title: string) => ({ thread_id: "t1", node, title, available: true, reach: { state: "listening" }, machine: { host: node, id: "c-" + node } });

test("two machines' conversations with the same thread are two rows, each keyed and named by its machine", () => {
  const store = createRoomSessionStore({ pairings: [nuc, ws], callNode: "fp-ws", roomBinding: { thread_id: "t1", title: "web" },
    machineLinks: { "fp-nuc": { reach: "ok", via: "node" }, "fp-ws": { reach: "ok", via: "node" } }, people: [row("fp-nuc", "api"), row("fp-ws", "web")] });

  expect(store.getState().participants.map((p) => [p.threadId, p.title, p.machine, p.machineId, p.selected])).toEqual([
    ["fp-nuc|t1", "api", "NUC", "fp-nuc", false], ["fp-ws|t1", "web", "Workstation", "fp-ws", true]]);
});

test("a machine whose link is down lists its conversations as offline; the other machine's stay as they say", () => {
  const store = createRoomSessionStore({ pairings: [nuc, ws],
    machineLinks: { "fp-nuc": { reach: "offline", via: "" }, "fp-ws": { reach: "ok", via: "node" } }, people: [row("fp-nuc", "api"), row("fp-ws", "web")] });

  expect(store.getState().participants.map((p) => [p.threadId, p.available, p.reach])).toEqual([
    ["fp-nuc|t1", false, "offline"], ["fp-ws|t1", true, "listening"]]);
});

test("out of a call, the reach note speaks of the machine of the conversation being looked at", () => {
  const facts: Partial<SessionFacts> = { pairings: [nuc, ws], machinesReady: true, viewedThread: "fp-nuc|t1",
    machineLinks: { "fp-nuc": { reach: "offline", via: "" }, "fp-ws": { reach: "ok", via: "node" } } };

  expect(reachNote(createRoomSessionStore(facts).getState().facts)).toBe("“NUC” is not connected right now. Check that it is on.");
  expect(reachNote(createRoomSessionStore({ ...facts, viewedThread: "fp-ws|t1" }).getState().facts)).toBe("");
  // None looked at, one still answering: nothing to say yet; every one away: no machine at all.
  expect(reachNote(createRoomSessionStore({ ...facts, viewedThread: null }).getState().facts)).toBe("");
  expect(reachNote(createRoomSessionStore({ ...facts, viewedThread: null,
    machineLinks: { "fp-nuc": { reach: "offline", via: "" }, "fp-ws": { reach: "away", via: "" } } }).getState().facts)).toMatch(/^No machine available/);
});

test("something else answering in a machine's place is said, and the machine is offline, not gone", () => {
  for (const [reach, words] of [["untrusted", /^Something else answered in place of “.+”/], ["uncertified", /^This machine's public name has no valid certificate/], ["unencrypted", /^“.+” answered without encryption.*Update Sidevoice/]] as const) {
    const store = createRoomSessionStore({ pairings: [remote], callNode: remote.fp, machinesReady: true, machineLinks: { [remote.fp]: { reach, via: "" } } });
    expect(store.getState().machines[0].state, reach).toBe("offline");
    expect(reachNote(store.getState().facts), reach).toMatch(words);
  }
  // A machine that gave no name starts its sentence as any sentence does.
  const nameless = createRoomSessionStore({ pairings: [{ ...remote, host: null }], callNode: remote.fp, machinesReady: true, machineLinks: { [remote.fp]: { reach: "unencrypted", via: "" } } });
  expect(reachNote(nameless.getState().facts)).toMatch(/^The machine answered without encryption/);
});

test("a request to a machine that is away says so of that machine, never that no machine is available (web#362)", () => {
  // The call is on another machine that answers, nothing is being looked at: the call's reach is fine, the target's is not.
  const facts: Partial<SessionFacts> = { pairings: [nuc, ws], machinesReady: true, callNode: "fp-ws", viewedThread: null,
    machineLinks: { "fp-nuc": { reach: "away", via: "" }, "fp-ws": { reach: "ok", via: "node" } } };
  const note = (over: Partial<SessionFacts> = {}) => unreached(createRoomSessionStore({ ...facts, ...over }).getState().facts, "fp-nuc");

  expect(note()).toBe("“NUC” cannot be reached by any route. Check that it is on.");
  // Every machine away, none chosen: still the named machine, not "No machine available".
  expect(note({ callNode: null, machineLinks: { "fp-nuc": { reach: "away", via: "" }, "fp-ws": { reach: "away", via: "" } } })).not.toMatch(/^No machine available/);
  // A link not yet resolved is no reason to say there is no machine either.
  expect(note({ machineLinks: {} })).toMatch(/NUC/);
  // A machine that answered by refusing this device's token is not "away", whatever its stored reach still says.
  expect(unreached(createRoomSessionStore(facts).getState().facts, "fp-ws", true)).toMatch(/Workstation.*no longer recognises this device/);
});

test("a machine that answered under another name says so, with both names, instead of that it cannot be reached; revoked and ok come first", () => {
  const mismatch = { signedHost: "internal.lan", usedHost: "core.example.com" };
  const facts = (link: object, extra: Partial<SessionFacts> = {}) => createRoomSessionStore({ pairings: [nuc], machinesReady: true, callNode: "fp-nuc",
    machineLinks: { "fp-nuc": link as never }, ...extra }).getState();
  const note = reachNote(facts({ reach: "mismatch", via: "", mismatch }).facts);
  expect(note).toBe("The machine answered, but for a different name: internal.lan, not core.example.com. Most likely a reverse proxy that doesn't pass on the original Host.");
  expect(note).not.toMatch(/cannot be reached|Check that it is on/);
  // Said of that machine too when a request goes to it, not "no machine available".
  expect(unreached(facts({ reach: "mismatch", via: "", mismatch }).facts, "fp-nuc")).toBe(note);
  expect(reachMismatch(facts({ reach: "mismatch", via: "", mismatch }).facts)).toEqual(mismatch);
  // Its row is offline like any machine that does not answer.
  expect(facts({ reach: "mismatch", via: "", mismatch }).machines[0]).toMatchObject({ id: "fp-nuc", state: "offline", reach: "offline" });
  // One machine among several: the call's, the conversation's, the only one paired; none chosen with every one down is none available.
  const both = (extra: Partial<SessionFacts>) => createRoomSessionStore({ pairings: [nuc, ws], machinesReady: true, callNode: null, viewedThread: null,
    machineLinks: { "fp-nuc": { reach: "mismatch", via: "", mismatch } as never, "fp-ws": { reach: "away", via: "" } }, ...extra }).getState().facts;
  expect(reachNote(both({ callNode: "fp-nuc" }))).toBe(note);
  expect(reachNote(both({ callNode: "fp-ws" }))).toMatch(/Workstation.*cannot be reached/);
  expect(reachNote(both({}))).toMatch(/^No machine available/);
  expect(reachMismatch(both({ callNode: "fp-ws" }))).toBeNull();
  // An address that proves is the machine reached; the pairing revoked is revoked, whatever was last found.
  expect(reachNote(facts({ reach: "ok", via: "node" }).facts)).toBe("");
  expect(reachMismatch(facts({ reach: "ok", via: "node" }).facts)).toBeNull();
  const revoked = facts({ reach: "mismatch", via: "", mismatch }, { pairings: [{ ...nuc, revoked: true }] });
  expect(reachNote(revoked.facts)).toMatch(/NUC.*no longer recognises this device/);
  expect(reachMismatch(revoked.facts)).toBeNull();
  // A mismatch with no names (never sent by the controller) is no more than a machine that cannot be reached.
  expect(reachNote(facts({ reach: "mismatch", via: "" }).facts)).toBe("“NUC” cannot be reached by any route. Check that it is on.");
});

test("the join line is drawn with the fix only where its text is the host-mismatch", () => {
  const mismatch = { signedHost: "internal.lan", usedHost: "core.example.com" };
  const state = (extra: Partial<SessionFacts> = {}) => createRoomSessionStore({ pairings: [nuc], machinesReady: true, callNode: "fp-nuc", joinStep: null,
    machineLinks: { "fp-nuc": { reach: "mismatch", via: "", mismatch } as never }, ...extra }).getState();
  // Standing before any tap, and as the failure of a join that went to that machine.
  expect(state().join).toMatchObject({ step: "no-machine", note: true, failed: false, mismatch: true, text: expect.stringContaining("internal.lan") });
  const text = reachNote(state().facts);
  expect(state({ joinFailure: text }).join).toMatchObject({ step: "failed", failed: true, mismatch: true, text });
  // Any other failure, and any other reach, is plain.
  expect(state({ joinFailure: "The microphone is blocked for this page." }).join).not.toHaveProperty("mismatch");
  expect(state({ machineLinks: { "fp-nuc": { reach: "away", via: "" } } }).join).not.toHaveProperty("mismatch");
  expect(state({ machineLinks: { "fp-nuc": { reach: "ok", via: "node" } } }).join).toBeNull();
});
