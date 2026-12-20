import { expect, test, vi } from "vitest";
import { proveIdentity } from "./device-pairing.js";
import { createReachLog, hostOf, reachOutcome, REACH_WHY } from "./reach-log.js";

const subtle = globalThis.crypto.subtle;
const answering = (response: () => Response | Promise<Response>) => (async () => response()) as unknown as typeof fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const pinned = { fp: "f", public_key: "k" };
const why = async (get: typeof fetch) => (await proveIdentity("https://m.example", pinned, { get, subtle, timeoutMs: 5 }) as { why?: string; status?: number; errorName?: string });

test("a failed identity question says why, as a closed reason", async () => {
  expect(await why(answering(() => { throw new TypeError("Load failed"); }))).toMatchObject({ why: "fetch_failed", errorName: "TypeError" });
  expect(await why((() => new Promise(() => {})) as unknown as typeof fetch)).toMatchObject({ why: "timeout" });
  expect(await why(answering(() => json({}, 503)))).toMatchObject({ why: "http_status", status: 503 });
  expect(await why(answering(() => new Response("<html>", { status: 200 })))).toMatchObject({ why: "bad_json" });
  expect(await why(answering(() => json({ public_key: "k" })))).toMatchObject({ why: "missing_fields" });
  // The bare-nonce signature alone is an answer that is not one of ours; the name's signature is the one that can be bad.
  expect(await why(answering(() => json({ public_key: "k", signature: "s" })))).toMatchObject({ why: "missing_fields" });
  expect(await why(answering(() => json({ public_key: "k", signed_host: "m.example", host_signature: "s" })))).toMatchObject({ why: "bad_signature" });
  const unpinned = await proveIdentity("https://m.example", { fp: "f" }, { get: answering(() => json({ public_key: "AAAA", signed_host: "m.example", host_signature: "s" })), subtle });
  expect(unpinned).toMatchObject({ ok: false, reason: "impostor", why: "fingerprint_mismatch" });
});

test("an outcome keeps the host of the address and nothing else of it", () => {
  expect(hostOf("https://mac.example:8443/nodes/c-1?nonce=secret")).toBe("mac.example:8443");
  expect(hostOf("/nodes/c-1")).toBe("same-origin");
  const outcome = reachOutcome({ base: "https://mac.example/nodes/c-1" }, { ok: false, reason: "unreachable", why: "http_status", status: 502 });
  expect(outcome).toEqual({ host: "mac.example", kind: "public", why: "http_status", status: 502 });
  expect(reachOutcome({ base: "http://a" }, { ok: false, reason: "unreachable", why: "free text from nowhere" })).toMatchObject({ why: "unknown" });
  expect(reachOutcome({ base: "http://a" }, { ok: false, reason: "error" })).toMatchObject({ why: "error" });
  expect(REACH_WHY).toContain("fingerprint_mismatch");
  // A machine that answered under another name than the address used: its own reason, and never the name itself.
  const misnamed = reachOutcome({ base: "https://core.example.com" }, { ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost: "internal.lan" });
  expect(misnamed).toEqual({ host: "core.example.com", kind: "public", why: "host_mismatch" });
});

test("a machine that answers under another name is told in the log by its reason, and a failed pairing by its code", () => {
  const warn = vi.fn();
  const log = createReachLog(warn);
  log.located("fp1", [reachOutcome({ base: "https://core.example.com" }, { ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost: "internal.lan" })]);
  expect(warn).toHaveBeenCalledWith("A machine could not be located.", { code: "app.reach.locate_failed", step: "locate", routes: [{ kind: "public", why: "host_mismatch" }] });
  log.pairing([{ host: "core.example.com", why: "host_mismatch" }], Object.assign(new Error("The machine answered, but under the name \"internal.lan\"."), { code: "host-mismatch" }));
  expect(warn).toHaveBeenLastCalledWith("A pairing attempt failed.", { code: "app.pairing.failed.host_mismatch", step: "pairing", routes: [{ kind: "public", why: "host_mismatch" }] });
  // Neither carries the name the machine signed.
  expect(JSON.stringify(warn.mock.calls)).not.toContain("internal.lan");
});

test("a machine that cannot be located is told once per change, and again after it answered", () => {
  const warn = vi.fn();
  const log = createReachLog(warn);
  const down = [reachOutcome({ base: "https://mac.example" }, { ok: false, reason: "unreachable", why: "fetch_failed", errorName: "TypeError" })];
  log.located("fp1", down);
  log.located("fp1", down);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledWith("A machine could not be located.", { code: "app.reach.locate_failed", step: "locate", routes: [{ kind: "public", why: "fetch_failed" }] });
  log.located("fp1", [reachOutcome({ base: "https://mac.example" }, { ok: false, reason: "unreachable", why: "http_status", status: 404 })]);
  expect(warn).toHaveBeenCalledTimes(2);
  log.recovered("fp1");
  log.located("fp1", down);
  expect(warn).toHaveBeenCalledTimes(3);
  log.located("fp2", []);
  expect(warn.mock.calls[3][1]).toEqual({ code: "app.reach.no_candidates", step: "locate", routes: [] });
  const code = /^app\.[a-z0-9_]{1,32}(\.[a-z0-9_]{1,32}){0,3}$/;
  for (const call of warn.mock.calls) expect(call[1].code).toMatch(code);
});

test("a failed pairing is one line with the failure's code, and a log that throws is silent", () => {
  const warn = vi.fn();
  createReachLog(warn).pairing([{ host: "mac.example", kind: "public", why: "timeout" }], Object.assign(new Error("No se pudo"), { code: "identity-mismatch" }));
  expect(warn).toHaveBeenCalledWith("A pairing attempt failed.", { code: "app.pairing.failed.identity_mismatch", step: "pairing", routes: [{ kind: "public", why: "timeout" }] });
  createReachLog(warn).pairing([], Object.assign(new Error("x"), { code: "Free text, with spaces" }));
  expect(warn.mock.calls[1][1]).toEqual({ code: "app.pairing.failed.other", step: "pairing", routes: [] });
  expect(() => createReachLog(() => { throw new Error("x"); }).located("fp", [])).not.toThrow();
});

test("a route is told by its kind, and only a loopback or LAN address is written, as an IP with its port", () => {
  const kind = (base: string) => reachOutcome({ base }, { ok: false, reason: "unreachable", why: "timeout" });
  expect(kind("http://127.0.0.1:18779/nodes/c-1")).toMatchObject({ kind: "loopback", addr: "127.0.0.1:18779" });
  expect(kind("http://localhost:8080")).toMatchObject({ kind: "loopback", addr: "localhost:8080" });
  expect(kind("http://[::1]:8080")).toMatchObject({ kind: "loopback", addr: "[::1]:8080" });
  expect(kind("http://192.168.1.20:8443")).toMatchObject({ kind: "lan", addr: "192.168.1.20:8443" });
  expect(kind("http://10.0.0.7")).toMatchObject({ kind: "lan", addr: "10.0.0.7" });
  expect(kind("http://172.20.1.1:1")).toMatchObject({ kind: "lan" });
  expect(kind("http://ana-macbook.local:8443")).toEqual({ host: "ana-macbook.local:8443", kind: "lan", why: "timeout" });
  expect(kind("https://sidevoice.example.com")).toEqual({ host: "sidevoice.example.com", kind: "public", why: "timeout" });
  expect(kind("http://172.32.0.1")).toMatchObject({ kind: "public" });
  expect(kind("/nodes/c-1")).toMatchObject({ kind: "same_origin" });
});

test("a call that ends on a machine whose locate failed says the step, the short fingerprint and the routes, and nothing that names the machine", () => {
  const warn = vi.fn();
  const log = createReachLog(warn);
  const fp = "0a1b2c3d4e5f60718293a4b5c6d7e8f9";
  log.located(fp, [
    reachOutcome({ base: "http://127.0.0.1:18779" }, { ok: false, reason: "unreachable", why: "timeout" }),
    reachOutcome({ base: "https://sidevoice.example.com" }, { ok: false, reason: "unreachable", why: "http_status", status: 502 }),
  ]);
  const detail = log.detail(fp);
  expect(detail).toEqual({
    step: "locate",
    fp: "0a1b2c3d",
    routes: [{ kind: "loopback", why: "timeout", addr: "127.0.0.1:18779" }, { kind: "public", why: "http_status", status: 502 }],
  });
  expect(JSON.stringify(detail)).not.toContain("example");
  expect(JSON.stringify(detail)).not.toContain(fp);
  // Said once: the next end of a call on that machine does not repeat it.
  expect(log.detail(fp)).toEqual({ fp: "0a1b2c3d" });
  // A join that got past the locate fails at its own step, with no routes.
  log.located(fp, [reachOutcome({ base: "http://127.0.0.1:18779" }, { ok: false, reason: "unreachable", why: "timeout" })]);
  log.recovered(fp);
  log.stage(fp, "admission");
  expect(log.detail(fp)).toEqual({ step: "admission", fp: "0a1b2c3d" });
  // A fingerprint that is not hex says nothing of the machine.
  expect(log.detail("fp1")).toEqual({});
});
