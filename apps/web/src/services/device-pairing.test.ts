import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  base64ToBytes, bytesToBase64url, machineAddress, candidateBases, decodePairingCode, fingerprintOf, firstProven,
  pairingSummary, proveIdentity, projectPairings, redeemPairingCode, revokedPairing, secureBase, verifyHostBoundSignature, hostMismatchOf, type IdentityProof,
  withPairing, withoutPairing, withLastUrl, NO_WEBCRYPTO, type Pairing,
  listeningPort, privateHost, previewPairingCode, proveNewAddress, withAddressList, withoutAddress, editableAddresses,
  ADDRESS_DUPLICATE, ADDRESS_FULL, ADDRESS_LAST, ADDRESS_LOOPBACK, ADDRESS_NOT_THIS_MACHINE, ADDRESS_TOO_LONG, withRestoredAddress, publicName, withoutPlainAddresses, reachableRevokes,
} from "./device-pairing.js";
import { PAIRINGS_KEY, pagePairings } from "../host/browser-storage";

// jsdom's window has no WebCrypto of its own; node's is what the tests run on, handed in where it is used.
const subtle = globalThis.crypto.subtle;
const NOW = 1_790_000_000_000;

/** A node as far as pairing can tell: a P-256 key, the answers to identity and pair, and what it was asked. */
async function fakeNode(host = "macbook") {
  const keys = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const spki = new Uint8Array(await subtle.exportKey("spki", keys.publicKey));
  const public_key = Buffer.from(spki).toString("base64");
  const fp = Buffer.from(await subtle.digest("SHA-256", spki)).toString("base64url");
  // What the core used to send, the signature over the bare nonce: no longer a proof, kept to show it is not one.
  const signBare = async (nonce: string) => Buffer.from(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey,
    new TextEncoder().encode("sidevoice-node-identity:" + nonce))).toString("base64url");
  // What a node signs: the name it saw for the request, and the nonce.
  const signHost = async (signedHost: string, nonce: string) => Buffer.from(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey,
    new TextEncoder().encode("sidevoice-node-identity-v2\n" + signedHost + "\n" + nonce))).toString("base64url");
  return { host, public_key, fp, signBare, signHost, secrets: [] as unknown[], pair: 200 as number,
    /** The name this node says it saw for a request, where it is not the honest one: the host of the URL (a proxy that rewrites the Host). */
    sees: null as null | ((url: string) => string) };
}
/** The name an honest node saw for a request: the host of its URL (a relative one is the page's, here core.example.com), as the core
 *  writes it: lowercase, without port, brackets or a trailing dot. */
const seenAs = (url: string) => new URL(url, "https://core.example.com").hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
type Node = Awaited<ReturnType<typeof fakeNode>>;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
/** A network: each base answers as its node, anything else does not answer at all. */
function network(bases: Record<string, Node>, asked: string[] = []) {
  return (async (url: string, init?: RequestInit) => {
    asked.push((init?.method || "GET") + " " + url);
    const base = Object.keys(bases).find((prefix) => url.startsWith(prefix + "/api/"));
    if (base == null) throw new TypeError("Failed to fetch");
    const node = bases[base], path = url.slice(base.length);
    if (path.startsWith("/api/device/identity?nonce=")) {
      const nonce = decodeURIComponent(path.split("nonce=")[1]);
      const signedHost = (node.sees ?? seenAs)(url);
      return json(200, { fingerprint: node.fp, public_key: node.public_key, signed_host: signedHost, host_signature: await node.signHost(signedHost, nonce) });
    }
    if (path === "/api/device/pair") {
      node.secrets.push(JSON.parse(String(init?.body)));
      return node.pair === 403 ? json(403, { detail: "Unknown, used or expired pairing code." })
        : json(200, { device_id: "dev-1", token: "tok-1", node: { fingerprint: node.fp, public_key: node.public_key, host: node.host } });
    }
    return json(404, { detail: "no" });
  }) as unknown as typeof fetch;
}
function codeFor(payload: Record<string, unknown>) {
  return "SV1." + Buffer.from(JSON.stringify(payload)).toString("base64url");
}
const payload = (node: { fp: string }, extra: Record<string, unknown> = {}) => ({
  v: 1, fp: node.fp, host: "macbook", urls: ["http://127.0.0.1:8768"],
  secret: "c2VjcmV0LXNlY3JldC0xNg", exp: NOW / 1000 + 600, ...extra,
});

// ----- the code -----
test("a code decodes to what the node put in it, however it was pasted", () => {
  const fp = "A".repeat(43), text = codeFor(payload({ fp }));
  const decoded = decodePairingCode(text, NOW);
  expect(decoded).toEqual({ v: 1, fp, host: "macbook", urls: ["http://127.0.0.1:8768"],
    secret: "c2VjcmV0LXNlY3JldC0xNg", exp: NOW / 1000 + 600 });
  // Wrapped over lines by a terminal, or inside the sentence it was sent in.
  expect(decodePairingCode(text.slice(0, 20) + "\n  " + text.slice(20), NOW)).toEqual(decoded);
  expect(decodePairingCode("Tu código: " + text + " (caduca en 10 min)", NOW)).toEqual(decoded);
  // Reachable at a public URL too.
  expect(decodePairingCode(codeFor(payload({ fp }, { host: null, urls: ["http://127.0.0.1:8768", "https://mac.example/"] })), NOW))
    .toMatchObject({ host: null, urls: ["http://127.0.0.1:8768", "https://mac.example"] });
});

test("a code that cannot be used says why: its code, which the pairing screen says in the person's words, and an English line for the log", () => {
  const fp = "A".repeat(43);
  const messages: string[] = [];
  const why = (code: string) => {
    try { decodePairingCode(code, NOW); return ""; } catch (error) { messages.push((error as Error).message); return (error as { code: string }).code; }
  };
  expect(why("   ")).toBe("code-empty");
  expect(why("123-456")).toBe("code-invalid");
  expect(why("SV1.!!!")).toBe("code-invalid");
  expect(why("SV1.bm90IGpzb24")).toBe("code-damaged");                  // "not json"
  expect(why(codeFor(payload({ fp }, { v: 2 })))).toBe("code-version");
  expect(why(codeFor({ v: 1, fp, urls: [], exp: NOW / 1000 + 60 }))).toBe("code-damaged");  // keys missing
  expect(why(codeFor(payload({ fp: "short" })))).toBe("code-damaged");
  expect(why(codeFor(payload({ fp }, { secret: 42 })))).toBe("code-damaged");
  expect(why(codeFor(payload({ fp }, { exp: "soon" })))).toBe("code-damaged");
  expect(why(codeFor(payload({ fp }, { urls: [] })))).toBe("code-no-address");
  expect(why(codeFor(payload({ fp }, { exp: NOW / 1000 })))).toBe("code-expired");
  // Not the person's words (those are the catalogues'): English, for whoever reads the log or Details.
  expect(messages.filter((message) => !/^[\x20-\x7E]+$/.test(message))).toEqual([]);
});

// ----- a code from another version of the node (sidevoice-core#112) -----
test("a code from a newer node is read: fields this version does not know are ignored, optional ones may be missing", () => {
  const fp = "A".repeat(43);
  const decode = (code: Record<string, unknown>) => decodePairingCode(codeFor(code), NOW);
  const newer = { ...payload({ fp }), caps: ["relay-v2"], issued_by: { kind: "node", build: "9.9.9" } };
  expect(decode(newer)).toEqual({ v: 1, fp, host: "macbook", urls: ["http://127.0.0.1:8768"],
    secret: "c2VjcmV0LXNlY3JldC0xNg", exp: NOW / 1000 + 600 });
  // No name is none, not a damaged code; no addresses is a code that says nowhere to go.
  const { host: _host, ...noName } = payload({ fp });
  expect(decode(noName)).toMatchObject({ host: null, urls: ["http://127.0.0.1:8768"] });
  const { urls: _urls, ...noUrls } = payload({ fp });
  expect(() => decode(noUrls)).toThrow(/no address for the machine/);
  // A name of a shape this version does not know is no name.
  expect(decode(payload({ fp }, { host: { short: "mac" } })).host).toBeNull();
});

test("an address in a code that cannot be used is left out, and the code keeps the ones that can", () => {
  const fp = "A".repeat(43);
  const decode = (extra: Record<string, unknown>) => decodePairingCode(codeFor(payload({ fp }, extra)), NOW);
  // Not http(s), not a URL, not a string: skipped, the usable address kept in its place in the list.
  expect(decode({ urls: ["ftp://mac", "https://mac.example/", 42, null, { url: "https://x" }, "nonsense"] }).urls).toEqual(["https://mac.example"]);
  // More addresses than a node writes: the first ones are probed, not the code refused.
  const many = Array.from({ length: 12 }, (_, i) => `https://m${i}.example`);
  expect(decode({ urls: Array.from({ length: 20 }, (_, i) => `https://m${i}.example`) }).urls).toHaveLength(16);
  expect(decode({ urls: many }).urls).toEqual(many);
  // Counted among the usable ones: the public plain-http addresses left out do not use up the list.
  expect(decode({ urls: [...Array.from({ length: 20 }, (_, i) => `http://203.0.113.${i + 1}:8768`), "https://mac.example"] }).urls).toEqual(["https://mac.example"]);
  // Previewed the same way.
  expect(previewPairingCode(codeFor(payload({ fp }, { urls: ["ftp://mac", "https://mac.example"] })), NOW))
    .toMatchObject({ reachable: true });
  expect(previewPairingCode(codeFor(payload({ fp }, { urls: many })), NOW)).toMatchObject({ reachable: true });
});

test("a code none of whose addresses can be used says it does not say where the machine is", () => {
  const fp = "A".repeat(43);
  const why = (extra: Record<string, unknown>) => { try { decodePairingCode(codeFor(payload({ fp }, extra)), NOW); return ""; } catch (error) { return (error as Error & { code: string }).code; } };
  for (const extra of [{ urls: ["ftp://mac", "nonsense", 42] }, { urls: "https://mac.example" }])
    expect(why(extra), JSON.stringify(extra)).toBe("code-no-address");
  // As before: a typed address is where it is.
  expect(decodePairingCode(codeFor(payload({ fp }, { urls: ["ftp://mac"] })), NOW, { address: "https://mac.example" })).toMatchObject({ urls: [] });
});

test("a code of another version is still refused: `v` is the one deliberate breaking change", () => {
  const fp = "A".repeat(43);
  const why = (code: Record<string, unknown>) => { try { decodePairingCode(codeFor(code), NOW); return ""; } catch (error) { return (error as Error & { code: string }).code; } };
  for (const v of [2, 0, "1", null, 1.5]) expect(why(payload({ fp }, { v })), String(v)).toBe("code-version");
  const { v: _v, ...unversioned } = payload({ fp });
  expect(why(unversioned)).toBe("code-version");
  // Whatever else it carries, a newer field included.
  expect(why(payload({ fp }, { v: 2, caps: ["relay-v2"] }))).toBe("code-version");
  expect(() => previewPairingCode(codeFor(payload({ fp }, { v: 2 })), NOW)).toThrow(/another version/);
});

test("a code with one unusable address and one usable pairs through the usable one, and nothing goes to the other", async () => {
  const node = await fakeNode(), asked: string[] = [];
  const get = network({ "https://mac.example": node }, asked);
  const code = codeFor(payload(node, { urls: ["ftp://mac.example", "https://mac.example", "mailto:x@y"], caps: ["relay-v2"] }));
  const { pairing, base } = await redeemPairingCode(code, { get, subtle, now: NOW });
  expect(base).toMatchObject({ base: "https://mac.example", via: "direct" });
  expect(pairing).toMatchObject({ fp: node.fp, urls: ["https://mac.example"], token: "tok-1" });
  expect(node.secrets).toHaveLength(1);
  expect(asked.every((url) => / https:\/\/mac\.example\/api\//.test(url))).toBe(true);
});

test("a code's plain-http addresses of other computers are left out, and a code left with none is refused", () => {
  const fp = "A".repeat(43);
  const decode = (extra: Record<string, unknown>) => decodePairingCode(codeFor(payload({ fp }, extra)), NOW);
  for (const url of ["http://mac.lan", "http://node.voice.svc.cluster:8768", "http://203.0.113.5:8768", "http://192.168.1.20:10829", "http://mac.local:10829"])
    expect(decode({ urls: ["http://127.0.0.1:8768", url, "https://mac.example"] }).urls, url).toEqual(["http://127.0.0.1:8768", "https://mac.example"]);
  expect(() => decode({ urls: ["http://192.168.1.20:10829", "http://mac.lan:8768"] })).toThrow(/only over unencrypted http/);
  // Loopback is this same machine: plain http stays.
  for (const url of ["http://127.0.0.1:8768", "http://localhost:8768", "http://[::1]:8768"]) expect(decode({ urls: [url] }).urls, url).toEqual([url]);
});

test("as it is pasted, a code says whose it is, until when, and whether it says where its machine is from here", () => {
  const fp = "A".repeat(43);
  const preview = (extra: Record<string, unknown>) => previewPairingCode(codeFor(payload({ fp }, extra)), NOW);
  expect(preview({ urls: ["http://127.0.0.1:8768", "https://mac.example:8768"] }))
    .toEqual({ host: "macbook", exp: NOW / 1000 + 600, reachable: true });
  expect(preview({ urls: ["http://127.0.0.1:8768"], host: null })).toMatchObject({ host: null, reachable: false });
  // An address nothing is sent to says nothing of where it is.
  expect(preview({ urls: ["http://127.0.0.1:8768", "http://192.168.1.20:8768"] })).toMatchObject({ reachable: false });
  // What cannot be used anywhere is said as when it is redeemed.
  const why = (code: string) => { try { previewPairingCode(code, NOW); return ""; } catch (error) { return (error as { code: string }).code; } };
  expect(why("   ")).toBe("code-empty");
  expect(why("123-456")).toBe("code-invalid");
  expect(why(codeFor(payload({ fp }, { v: 2 })))).toBe("code-version");
  expect(why(codeFor(payload({ fp }, { exp: NOW / 1000 })))).toBe("code-expired");
  expect(why(codeFor(payload({ fp }, { urls: [] })))).toBe("");
});

test("a secret or a token goes over https, or plain http to loopback only", () => {
  for (const base of ["https://room.example/nodes/c-1", "http://127.0.0.1:8768", "http://localhost:1", "http://[::1]:8768"])
    expect(secureBase(base), base).toBe(true);
  for (const base of ["http://10.0.0.5:8768", "http://127.0.0.1.attacker.net", "ws://room.example", "ftp://x", "", "nonsense"])
    expect(secureBase(base), base).toBe(false);
  // A relative base is on the page's origin.
  expect(secureBase("/nodes/c-1", "https://room.example")).toBe(true);
  expect(secureBase("", "http://localhost:5173")).toBe(true);
  expect(secureBase("/nodes/c-1", "http://room.example")).toBe(false);
  expect(secureBase("/nodes/c-1")).toBe(false);
});

// ----- bytes, fingerprint, signature -----
test("base64url round-trips any bytes, and standard base64 (a public key) reads too", () => {
  for (const length of [0, 1, 2, 3, 31, 32, 33, 91]) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    expect(bytesToBase64url(bytes)).toBe(Buffer.from(bytes).toString("base64url"));
    expect([...base64ToBytes(bytesToBase64url(bytes))]).toEqual([...bytes]);
    expect([...base64ToBytes(Buffer.from(bytes).toString("base64"))]).toEqual([...bytes]);
  }
  expect(() => base64ToBytes("a")).toThrow();
  expect(() => base64ToBytes("ab$c")).toThrow();
});

test("a fingerprint is base64url, unpadded, of the SHA-256 of the key's DER", async () => {
  expect(await fingerprintOf(new TextEncoder().encode("abc"), subtle)).toBe("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
  const node = await fakeNode();
  expect(await fingerprintOf(base64ToBytes(node.public_key), subtle)).toBe(node.fp);
  expect(node.fp).toHaveLength(43);
});

test("a page without WebCrypto (not https) cannot check anything, and says so rather than trusting", async () => {
  vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes });
  try {
    await expect(fingerprintOf(new Uint8Array(1))).rejects.toThrow(NO_WEBCRYPTO);
    await expect(verifyHostBoundSignature({ publicKey: "k", nonce: "n", signedHost: "h", signature: "s" })).rejects.toThrow(NO_WEBCRYPTO);
    await expect(firstProven([{ base: "http://a", via: "direct" }], { fp: "f", public_key: "k" }, { get: network({}) })).rejects.toThrow(NO_WEBCRYPTO);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("an address proves it is the pinned node, or it is not used", async () => {
  const node = await fakeNode(), squatter = await fakeNode("squatter");
  const get = network({ "http://127.0.0.1:8768": node, "https://room.example/nodes/c-1": squatter });
  const pinned = { fp: node.fp, public_key: node.public_key };
  expect(await proveIdentity("http://127.0.0.1:8768", pinned, { get, subtle })).toMatchObject({ ok: true });
  expect(await proveIdentity("https://room.example/nodes/c-1", pinned, { get, subtle })).toEqual({ ok: false, reason: "impostor", why: "bad_signature" });
  expect(await proveIdentity("http://gone:1", pinned, { get, subtle })).toMatchObject({ ok: false, reason: "unreachable", why: "fetch_failed" });
  // With only a code's fingerprint, the key offered must hash to it before its signature counts.
  expect(await proveIdentity("http://127.0.0.1:8768", { fp: node.fp }, { get, subtle })).toEqual({ ok: true, publicKey: node.public_key });
  expect(await proveIdentity("https://room.example/nodes/c-1", { fp: node.fp }, { get, subtle })).toEqual({ ok: false, reason: "impostor", why: "fingerprint_mismatch" });
  // An address that never answers costs its timeout, not the page.
  const hangs = (() => new Promise(() => {})) as unknown as typeof fetch;
  expect(await proveIdentity("http://slow:1", pinned, { get: hangs, subtle, timeoutMs: 5 })).toEqual({ ok: false, reason: "unreachable", why: "timeout" });
});

// ----- the name the node was asked under (sidevoice-core#272) -----
const nonceOf = (url: string) => decodeURIComponent(url.split("nonce=")[1]);
/** A node answering the identity question with whatever `build` makes of the nonce: for the shapes a real one never sends. */
const answeringWith = (build: (nonce: string) => Promise<unknown> | unknown) =>
  (async (url: string) => json(200, await build(nonceOf(url)))) as unknown as typeof fetch;

test("a host-bound signature verifies over the name the node saw and the nonce, and over nothing else", async () => {
  const node = await fakeNode(), other = await fakeNode();
  const signature = await node.signHost("core.example.com", "nonce-1");
  const verify = (extra: object) => verifyHostBoundSignature({ publicKey: node.public_key, nonce: "nonce-1", signedHost: "core.example.com", signature, ...extra }, subtle);
  expect(await verify({})).toBe(true);
  expect(await verify({ signedHost: "core.example.org" })).toBe(false);
  expect(await verify({ nonce: "nonce-2" })).toBe(false);
  expect(await verify({ publicKey: other.public_key })).toBe(false);
  expect(await verify({ signature: "AAAA" })).toBe(false);
  // The bare-nonce signature the core used to send is not this proof: the two payloads do not stand for each other.
  expect(await verify({ signature: await node.signBare("nonce-1") })).toBe(false);
});

test("a node that signs the name it saw is proven where that is the name asked: case, a trailing dot, brackets and the port do not count", async () => {
  const node = await fakeNode();
  const pinned = { fp: node.fp, public_key: node.public_key };
  const proves = async (base: string, signedHost: string) => {
    const get = answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, signed_host: signedHost, host_signature: await node.signHost(signedHost, nonce) }));
    return proveIdentity(base, pinned, { get, subtle });
  };
  for (const [base, signedHost] of [
    ["https://core.example.com", "core.example.com"],
    ["https://core.example.com:8443", "core.example.com"],                 // the port is not part of the name
    ["https://core.example.com/nodes/c-1", "core.example.com"],            // nor is the path
    ["https://Core.Example.COM", "CORE.example.com"],                      // case, on either side
    ["https://core.example.com", "core.example.com."],                     // a trailing dot, signed
    ["https://core.example.com.", "core.example.com"],                     // or asked
    ["http://127.0.0.1:8768", "127.0.0.1"],
    ["http://[::1]:8768", "::1"],                                          // an IPv6 literal, without its brackets
    ["http://[::1]:8768", "[::1]"],                                        // or with them, signed
    ["http://[fd00::1]", "FD00::1"],
  ]) expect(await proves(base, signedHost), base + " / " + signedHost).toEqual({ ok: true, publicKey: node.public_key });
  // With only a code's fingerprint, the key offered is checked first, as for an older node.
  const get = answeringWith(async (nonce) => ({ public_key: node.public_key, signed_host: "core.example.com", host_signature: await node.signHost("core.example.com", nonce) }));
  expect(await proveIdentity("https://core.example.com", { fp: node.fp }, { get, subtle })).toEqual({ ok: true, publicKey: node.public_key });
  expect(await proveIdentity("https://core.example.com", { fp: "f".repeat(43) }, { get, subtle })).toEqual({ ok: false, reason: "impostor", why: "fingerprint_mismatch" });
});

test("a node that signed another name than the one asked is host-mismatch, saying the name it signed", async () => {
  const node = await fakeNode();
  const pinned = { fp: node.fp, public_key: node.public_key };
  const answer = (signedHost: string) => answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, signed_host: signedHost, host_signature: await node.signHost(signedHost, nonce) }));
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer("internal.lan"), subtle }))
    .toEqual({ ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost: "internal.lan" });
  // The name as the node sent it, not as it is compared; another host with the same ending or beginning is another.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer("Core.Internal."), subtle })).toMatchObject({ reason: "host-mismatch", signedHost: "Core.Internal." });
  for (const signedHost of ["example.com", "core.example.com.evil.example", "xcore.example.com", "127.0.0.1", "::1", ""])
    expect(await proveIdentity("https://core.example.com", pinned, { get: answer(signedHost), subtle }), signedHost).toMatchObject({ ok: false, reason: "host-mismatch" });
  expect(await proveIdentity("http://[::1]:8768", pinned, { get: answer("127.0.0.1"), subtle })).toMatchObject({ ok: false, reason: "host-mismatch" });
  // Only as much of the name as can be shown.
  const long = await proveIdentity("https://core.example.com", pinned, { get: answer("a".repeat(300)), subtle });
  expect(long).toMatchObject({ ok: false, reason: "host-mismatch", signedHost: "a".repeat(253) });
});

test("the name is judged only once the signature holds: a name that does not match under a signature that does not is an impostor, not a mismatch", async () => {
  const node = await fakeNode(), other = await fakeNode("other");
  const pinned = { fp: node.fp, public_key: node.public_key };
  const answer = (build: (nonce: string) => Promise<Record<string, unknown>>) => answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, ...await build(nonce) }));
  const impostor = { ok: false, reason: "impostor", why: "bad_signature" };
  // Signed by another key, for another name than the one asked.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "internal.lan", host_signature: await other.signHost("internal.lan", nonce) })), subtle })).toEqual(impostor);
  // The name changed after signing; the nonce of another question.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "internal.lan", host_signature: await node.signHost("core.example.com", nonce) })), subtle })).toEqual(impostor);
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async () => ({ signed_host: "core.example.com", host_signature: await node.signHost("core.example.com", "an-older-nonce") })), subtle })).toEqual(impostor);
  // Garbage in place of a signature is no signature.
  for (const host_signature of ["", "AAAA", "not base64 !"])
    expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async () => ({ signed_host: "core.example.com", host_signature })), subtle }), host_signature).toEqual(impostor);
});

test("an answer that says the name it saw is never proven by the legacy signature, valid or not", async () => {
  const node = await fakeNode(), other = await fakeNode("other");
  const pinned = { fp: node.fp, public_key: node.public_key };
  const answer = (build: (nonce: string) => Promise<Record<string, unknown>>) => answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, ...await build(nonce) }));
  const impostor = { ok: false, reason: "impostor", why: "bad_signature" };
  // The legacy proof is valid and the name is the one asked, but the proof bound to the name is not: a relay of an older answer.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "core.example.com", host_signature: await other.signHost("core.example.com", nonce), signature: await node.signBare(nonce) })), subtle })).toEqual(impostor);
  // The legacy signature offered as the proof bound to the name.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "core.example.com", host_signature: await node.signBare(nonce) })), subtle })).toEqual(impostor);
  // And where the host proof is right, the legacy one being wrong changes nothing.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "core.example.com", host_signature: await node.signHost("core.example.com", nonce), signature: "AAAA" })), subtle }))
    .toEqual({ ok: true, publicKey: node.public_key });
  // Nor does a valid legacy signature turn a mismatch into a proof.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answer(async (nonce) => ({ signed_host: "internal.lan", host_signature: await node.signHost("internal.lan", nonce), signature: await node.signBare(nonce) })), subtle }))
    .toMatchObject({ ok: false, reason: "host-mismatch" });
});

test("a name without its signature is an answer that is not one of ours, however valid the legacy signature beside it", async () => {
  const node = await fakeNode();
  const pinned = { fp: node.fp, public_key: node.public_key };
  const missing = { ok: false, reason: "unreachable", why: "missing_fields" };
  for (const extra of [{}, { host_signature: 42 }, { host_signature: null }, { host_signature: { r: 1 } }, { host_signature: ["x"] }]) {
    const get = answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, signed_host: "core.example.com", signature: await node.signBare(nonce), ...extra }));
    expect(await proveIdentity("https://core.example.com", pinned, { get, subtle }), JSON.stringify(extra)).toEqual(missing);
  }
  // No key either.
  expect(await proveIdentity("https://core.example.com", pinned, { get: answeringWith(() => ({ signed_host: "core.example.com", host_signature: "AAAA" })), subtle })).toEqual(missing);
});

test("a legacy answer, signed over the bare nonce only, is not a proof at any address; whatever shape an answer has, nothing throws", async () => {
  const node = await fakeNode(), other = await fakeNode("other");
  const pinned = { fp: node.fp, public_key: node.public_key };
  const missing = { ok: false, reason: "unreachable", why: "missing_fields" };
  const legacy = async (nonce: string) => ({ fingerprint: node.fp, public_key: node.public_key, signature: await node.signBare(nonce) });
  // What an older node, or a relay stripping the name off a newer one's answer, sends: valid, and refused, for every address:
  // a public name, a LAN address, loopback, the page's own.
  for (const base of ["https://core.example.com", "http://192.168.1.20:8768", "http://127.0.0.1:8768", "http://localhost:8768", "http://[::1]:8768"])
    expect(await proveIdentity(base, pinned, { get: answeringWith(legacy), subtle }), base).toEqual(missing);
  expect(await proveIdentity("", pinned, { get: answeringWith(legacy), subtle, origin: "https://core.example.com" })).toEqual(missing);
  expect(await proveIdentity("https://core.example.com", { fp: node.fp }, { get: answeringWith(legacy), subtle })).toEqual(missing);
  // Not made one by a name that is not a string (a newer field of a kind this version does not know), nor by half of the pair.
  for (const signed_host of [null, 42, { host: "core.example.com" }, ["core.example.com"], false])
    for (const host_signature of ["AAAA", undefined])
      expect(await proveIdentity("https://core.example.com", pinned, { get: answeringWith(async (nonce) => ({ ...await legacy(nonce), signed_host, host_signature })), subtle }), JSON.stringify([signed_host, host_signature])).toEqual(missing);
  expect(await proveIdentity("https://core.example.com", pinned, { get: answeringWith(async (nonce) => ({ ...await legacy(nonce), host_signature: await node.signHost("core.example.com", nonce) })), subtle })).toEqual(missing);
  expect(await proveIdentity("https://core.example.com", pinned, { get: answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, signature: await other.signBare(nonce) })), subtle })).toEqual(missing);
  for (const body of [null, 0, "", "text", 42, true, [], [1, 2], {}, { signed_host: "x" }, { public_key: 7, signed_host: "x", host_signature: "y" }])
    expect(await proveIdentity("https://core.example.com", pinned, { get: answeringWith(() => body), subtle }), JSON.stringify(body)).toEqual(missing);
  // Where it is signed over the name, with no legacy signature at all, the node proves itself, loopback included.
  for (const [base, signedHost] of [["https://core.example.com", "core.example.com"], ["http://127.0.0.1:8768", "127.0.0.1"], ["http://localhost:8768", "localhost"]])
    expect(await proveIdentity(base, pinned, { get: answeringWith(async (nonce) => ({ fingerprint: node.fp, public_key: node.public_key, signed_host: signedHost, host_signature: await node.signHost(signedHost, nonce) })), subtle }), base)
      .toEqual({ ok: true, publicKey: node.public_key });
});

test("a relative base is asked under the page's own name: resolved against the origin, and never proven where that cannot be told", async () => {
  const node = await fakeNode();
  const pinned = { fp: node.fp, public_key: node.public_key };
  const urls: string[] = [];
  const own = (signedHost: string) => (async (url: string) => {
    urls.push(url);
    return json(200, { fingerprint: node.fp, public_key: node.public_key, signed_host: signedHost, host_signature: await node.signHost(signedHost, nonceOf(url)) });
  }) as unknown as typeof fetch;
  expect(await proveIdentity("", pinned, { get: own("core.example.com"), subtle, origin: "https://core.example.com" })).toEqual({ ok: true, publicKey: node.public_key });
  expect(urls[0]).toMatch(/^\/api\/device\/identity\?nonce=/);
  // The page's port and case are not its name either; a path prefix does not move it.
  expect(await proveIdentity("/nodes/c-1", pinned, { get: own("core.example.com"), subtle, origin: "https://Core.example.com:8443" })).toEqual({ ok: true, publicKey: node.public_key });
  expect(await proveIdentity("", pinned, { get: own("core.example.org"), subtle, origin: "https://core.example.com" }))
    .toEqual({ ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost: "core.example.org" });
  // No origin to resolve it against: fail closed, signature or no signature, whatever name was signed.
  for (const signedHost of ["core.example.com", "localhost", ""])
    expect(await proveIdentity("", pinned, { get: own(signedHost), subtle, origin: "" }), signedHost).toMatchObject({ ok: false, reason: "host-mismatch", signedHost });
  expect(await proveIdentity("", pinned, { get: own("core.example.com"), subtle, origin: "not an origin" })).toMatchObject({ ok: false, reason: "host-mismatch" });
  // An absolute base needs none: it names itself.
  expect(await proveIdentity("https://core.example.com", pinned, { get: own("core.example.com"), subtle, origin: "" })).toEqual({ ok: true, publicKey: node.public_key });
  // By default, the page's own origin.
  vi.stubGlobal("location", { origin: "https://core.example.com" });
  try {
    expect(await proveIdentity("", pinned, { get: own("core.example.com"), subtle })).toEqual({ ok: true, publicKey: node.public_key });
    expect(await proveIdentity("", pinned, { get: own("other.example.com"), subtle })).toMatchObject({ ok: false, reason: "host-mismatch" });
  } finally {
    vi.unstubAllGlobals();
  }
});

test("the page's origin reaches the proof through the race: the page's own base is proven under its name, and nowhere else's", async () => {
  const node = await fakeNode();
  const get = network({ "": node });
  const candidates = candidateBases({ fp: node.fp, urls: [] }, { target: "", about: { kind: "node", fingerprint: node.fp }, origin: "https://core.example.com" });
  expect(candidates).toEqual([{ base: "", via: "direct", own: true }]);
  expect(await firstProven(candidates, node, { get, subtle, origin: "https://core.example.com" })).toMatchObject({ base: "", own: true, publicKey: node.public_key });
  // A page that is not the name the node was asked under is not proven; told so, as each answers.
  const told: unknown[] = [];
  node.sees = () => "internal.lan";
  expect(await firstProven(candidates, node, { get, subtle, origin: "https://core.example.com", observe: (candidate, proof) => { told.push([candidate.base, proof]); } })).toBeNull();
  expect(told).toEqual([["", { ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost: "internal.lan" }]]);
});

test("a race that proved no address names the first one in the candidates' order that answered under another name, as the page compares names", () => {
  const candidates = [{ base: "https://dead.example.com", via: "direct" as const }, { base: "https://Core.Example.COM:8443/nodes/c-1", via: "direct" as const },
    { base: "http://[::1]:8768", via: "direct" as const }, { base: "", via: "direct" as const, own: true as const }];
  const mismatch = (signedHost: string): IdentityProof => ({ ok: false, reason: "host-mismatch", why: "host_mismatch", signedHost });
  const proofs = new Map<string, IdentityProof>([
    ["https://dead.example.com", { ok: false, reason: "unreachable", why: "fetch_failed" }],
    ["http://[::1]:8768", mismatch("internal.lan")], ["https://Core.Example.COM:8443/nodes/c-1", mismatch("proxy.lan")], ["", mismatch("page.lan")]]);
  // The order of the candidates decides, not the order the answers came in; the host asked is written as it was compared.
  expect(hostMismatchOf(candidates, proofs, "https://page.example")).toEqual({ signedHost: "proxy.lan", usedHost: "core.example.com" });
  expect(hostMismatchOf(candidates.slice(2), proofs, "https://page.example")).toEqual({ signedHost: "internal.lan", usedHost: "::1" });
  // A relative base is the page's own name.
  expect(hostMismatchOf(candidates.slice(3), proofs, "https://Page.example:8443")).toEqual({ signedHost: "page.lan", usedHost: "page.example" });
  // Nothing misnamed, nothing said.
  expect(hostMismatchOf(candidates.slice(0, 1), proofs)).toBeNull();
  expect(hostMismatchOf(candidates, new Map(), "https://page.example")).toBeNull();
  expect(hostMismatchOf([], proofs)).toBeNull();
  expect(hostMismatchOf(candidates, new Map([["https://dead.example.com", { ok: false, reason: "impostor", why: "bad_signature" }]]), "https://page.example")).toBeNull();
});

// ----- where a pairing is reached -----
test("candidate addresses follow the contract's order: the target if it is that node, then each URL", () => {
  const pairing = { fp: "fp-1", urls: ["http://127.0.0.1:8768", "https://mac.example"] };
  expect(candidateBases(pairing)).toEqual([
    { base: "http://127.0.0.1:8768", via: "direct" }, { base: "https://mac.example", via: "direct" }]);
  // The target is that node: first.
  expect(candidateBases(pairing, { target: "https://node.example:8768", about: { kind: "node", fingerprint: "fp-1" } })[0]).toEqual({ base: "https://node.example:8768", via: "direct" });
  // Another node is not a candidate at all.
  expect(candidateBases(pairing, { target: "https://node.example:8768", about: { kind: "node", fingerprint: "fp-2" } })).toHaveLength(2);
  // A server of a kind this version does not know (core#112) that says it is this node: first too, to prove itself;
  // one that says nothing of a fingerprint, or another's, is not a candidate.
  expect(candidateBases(pairing, { target: "https://node.example:8768", about: { kind: "unknown", fingerprint: "fp-1" } })[0]).toEqual({ base: "https://node.example:8768", via: "direct" });
  for (const fingerprint of [null, "fp-2"])
    expect(candidateBases(pairing, { target: "https://node.example:8768", about: { kind: "unknown", fingerprint } })).toHaveLength(2);
  // Plain http off this machine is no candidate, whoever names it: the target, the pairing, the page's own origin.
  expect(candidateBases(pairing, { target: "http://10.0.0.5:8768", about: { kind: "node", fingerprint: "fp-1" } })).toHaveLength(2);
  expect(candidateBases({ ...pairing, urls: ["http://mac.lan:8768", ...pairing.urls] }).map((c) => c.base))
    .toEqual(["http://127.0.0.1:8768", "https://mac.example"]);
});

test("the first candidate in order that proves itself wins, all of them asked at once", async () => {
  const node = await fakeNode();
  const asked: string[] = [];
  const get = network({ "http://127.0.0.1:8768": node, "https://mac.example": node }, asked);
  const candidates = [{ base: "https://gone:1", via: "direct" as const }, { base: "http://127.0.0.1:8768", via: "direct" as const }, { base: "https://mac.example", via: "direct" as const }];
  expect(await firstProven(candidates, node, { get, subtle })).toMatchObject({ base: "http://127.0.0.1:8768", via: "direct" });
  expect(asked.filter((line) => line.includes("/identity")).length).toBe(3);
  expect(await firstProven([candidates[0]], node, { get, subtle })).toBeNull();
  // Order decides, not speed: a first address slower than the second still wins when it proves itself.
  const slow = (async (url: string, init?: RequestInit) => {
    if (url.startsWith("http://127.0.0.1:8768")) await new Promise((resolve) => setTimeout(resolve, 20));
    return get(url, init);
  }) as unknown as typeof fetch;
  expect(await firstProven(candidates.slice(1), node, { get: slow, subtle })).toMatchObject({ via: "direct" });
});

// ----- redeeming -----
test("redeeming: the secret goes only where the code's node proved itself, and the token is kept only for that key", async () => {
  const node = await fakeNode(), squatter = await fakeNode("squatter");
  // The loopback URL is somebody else's; the node is at its other address.
  const get = network({ "http://127.0.0.1:8768": squatter, "https://mac.example": node });
  const { pairing, base } = await redeemPairingCode(codeFor(payload(node, { urls: ["http://127.0.0.1:8768", "https://mac.example"] })), { name: "Mi portátil", get, subtle, now: NOW });
  expect(squatter.secrets).toEqual([]);
  expect(node.secrets).toEqual([{ secret: "c2VjcmV0LXNlY3JldC0xNg", name: "Mi portátil" }]);
  expect(base).toMatchObject({ base: "https://mac.example", via: "direct" });
  expect(pairing).toEqual({ fp: node.fp, public_key: node.public_key, host: "macbook", urls: ["http://127.0.0.1:8768", "https://mac.example"],
    device_id: "dev-1", token: "tok-1", paired_at: NOW / 1000, last_url: "https://mac.example" });
});

test("a typed address is https at the machine's own port, as written where a scheme or a port is, and http only of this computer", () => {
  const why = (text: string, urls?: string[]) => { try { return machineAddress(text, { urls }); } catch (error) { return (error as Error).message; } };
  expect(why("")).toBeNull();
  // The machine's own address: Core's port, or the one its code or its pairing lists.
  for (const [text, base] of [["192.168.1.20", "https://192.168.1.20:10829"], ["203.0.113.5", "https://203.0.113.5:10829"], ["nuc", "https://nuc:10829"], ["nuc.local", "https://nuc.local:10829"],
    ["mac.lan", "https://mac.lan:10829"], ["fd00::1", "https://[fd00::1]:10829"], ["[fd00::1]", "https://[fd00::1]:10829"]]) expect(why(text), text).toBe(base);
  expect(why("192.168.1.20", ["http://127.0.0.1:45678", "https://proxy.example"])).toBe("https://192.168.1.20:45678");
  // A port or a scheme written is meant, https's own port included.
  expect(why(" 192.168.1.20:8768 ")).toBe("https://192.168.1.20:8768");
  expect(why("192.168.1.20:443")).toBe("https://192.168.1.20");
  expect(why("[fd00::1]:9000")).toBe("https://[fd00::1]:9000");
  expect(why("https://192.168.1.20")).toBe("https://192.168.1.20");
  // A public name is a server in front of the machine: https's own port.
  expect(why("mac.example")).toBe("https://mac.example");
  expect(why("https://mac.example/")).toBe("https://mac.example");
  // http is this computer's alone, whatever network the other one is on: refused, and never turned into https.
  expect(why("http://127.0.0.1:8768")).toBe("http://127.0.0.1:8768");
  for (const text of ["http://192.168.1.20:8768", "http://10.0.0.5:8768", "http://nuc.local:8768", "http://203.0.113.5:8768", "http://mac.example", "http://nuc:8768"])
    expect(why(text), text).toBe("address-insecure");
  expect(why("not an address at all")).toBe("address-invalid");
  expect(why("::::")).toBe("address-invalid");
});

test("redeeming at a typed address: proven there first, the secret goes there, and the pairing keeps it", async () => {
  const node = await fakeNode();
  const get = network({ "https://192.168.1.20:8768": node });
  // A code that only names this computer's loopback: from another device, only the typed address reaches the node.
  const { pairing, base } = await redeemPairingCode(codeFor(payload(node)), { address: "192.168.1.20:8768", get, subtle, now: NOW });
  expect(base).toMatchObject({ base: "https://192.168.1.20:8768", via: "direct" });
  expect(node.secrets).toHaveLength(1);
  expect(pairing.urls).toEqual(["https://192.168.1.20:8768", "http://127.0.0.1:8768"]);
});

test("redeeming follows no redirect: neither the proof nor the secret goes anywhere a redirect points", async () => {
  const node = await fakeNode(), seen: { url: string; redirect?: RequestRedirect }[] = [];
  const base = network({ "http://127.0.0.1:8768": node });
  const get = (async (url: string, init?: RequestInit) => { seen.push({ url, redirect: init?.redirect }); return base(url, init); }) as unknown as typeof fetch;
  await redeemPairingCode(codeFor(payload(node)), { get, subtle, now: NOW });
  expect(seen.map((request) => request.url.split("?")[0])).toEqual(["http://127.0.0.1:8768/api/device/identity", "http://127.0.0.1:8768/api/device/pair"]);
  expect(seen.map((request) => request.redirect)).toEqual(["error", "error"]);
});

test("redeeming fails saying why: used code, wrong machine, nobody there", async () => {
  const node = await fakeNode();
  node.pair = 403;
  const used = redeemPairingCode(codeFor(payload(node)), { get: network({ "http://127.0.0.1:8768": node }), subtle, now: NOW });
  await expect(used).rejects.toThrow("Unknown, used or expired pairing code.");
  // Nothing answers anywhere the code names.
  await expect(redeemPairingCode(codeFor(payload(node)), { get: network({}), subtle, now: NOW })).rejects.toThrow(/Could not reach "macbook"/);
  // An expired code never leaves the page.
  const asked: string[] = [];
  await expect(redeemPairingCode(codeFor(payload(node, { exp: NOW / 1000 - 1 })), { get: network({ "http://127.0.0.1:8768": node }, asked), subtle, now: NOW })).rejects.toThrow(/has expired/);
  expect(asked).toEqual([]);
});

test("redeeming at an address that answers under another name is told as such: nothing is sent there", async () => {
  const node = await fakeNode();
  node.sees = () => "internal.lan";
  const asked: string[] = [];
  const get = network({ "https://core.example.com": node }, asked);
  const error = await redeemPairingCode(codeFor(payload(node, { urls: ["https://core.example.com"] })), { get, subtle, now: NOW }).catch((reason) => reason);
  expect(error).toMatchObject({ pairing: true, code: "host-mismatch", signedHost: "internal.lan", usedHost: "core.example.com" });
  expect(error.message).toMatch(/internal\.lan.*core\.example\.com.*Host/);
  expect(node.secrets).toEqual([]);
  expect(asked).toEqual([expect.stringMatching(/^GET https:\/\/core\.example\.com\/api\/device\/identity\?nonce=/)]);
  // The address typed is the one named, with no port or brackets.
  const typed = await redeemPairingCode(codeFor(payload(node, { urls: ["https://core.example.com"] })), { address: "https://proxy.example.net:8443", get: network({ "https://proxy.example.net:8443": node }), subtle, now: NOW }).catch((reason) => reason);
  expect(typed).toMatchObject({ code: "host-mismatch", signedHost: "internal.lan", usedHost: "proxy.example.net" });
});

test("redeeming with one address misnamed and another proven pairs through the proven one; with the others dead, it is the mismatch that is said", async () => {
  const node = await fakeNode(), proxied = await fakeNode("proxied");
  // The same machine at two addresses: behind a proxy that rewrites the Host, and straight.
  const behind = Object.assign({}, node, { sees: () => "internal.lan" });
  const asked: string[] = [];
  const { base } = await redeemPairingCode(codeFor(payload(node, { urls: ["https://proxy.example.net", "https://direct.example.com"] })),
    { get: network({ "https://proxy.example.net": behind, "https://direct.example.com": node }, asked), subtle, now: NOW });
  expect(base).toMatchObject({ base: "https://direct.example.com" });
  // The secret went where the machine proved itself under the name asked, and nowhere else.
  expect(asked.filter((line) => line.startsWith("POST"))).toEqual(["POST https://direct.example.com/api/device/pair"]);
  // Misnamed, another address dead and a third not the machine: the most specific diagnosis wins.
  const squatter = await fakeNode("squatter");
  proxied.sees = () => "internal.lan";
  const observed: string[] = [];
  const error = await redeemPairingCode(codeFor(payload(proxied, { urls: ["https://dead.example.com", "https://squatter.example.com", "https://core.example.com"] })),
    { get: network({ "https://squatter.example.com": squatter, "https://core.example.com": proxied }), subtle, now: NOW,
      observe: (candidate, proof) => { observed.push(candidate.base + " " + (proof.ok ? "ok" : proof.reason)); } }).catch((reason) => reason);
  expect(error).toMatchObject({ code: "host-mismatch", signedHost: "internal.lan", usedHost: "core.example.com" });
  // The caller's own observer still hears every address, the misnamed one included.
  expect(observed.sort()).toEqual(["https://core.example.com host-mismatch", "https://dead.example.com unreachable", "https://squatter.example.com impostor"]);
  expect(proxied.secrets).toEqual([]);
  // Nothing misnamed: as before.
  await expect(redeemPairingCode(codeFor(payload(proxied, { urls: ["https://dead.example.com"] })), { get: network({}), subtle, now: NOW })).rejects.toMatchObject({ code: "unreachable" });
});

test("redeeming at a node that answers only the bare-nonce signature pairs nothing: the secret goes nowhere", async () => {
  const node = await fakeNode();
  const asked: string[] = [];
  const base = network({ "https://core.example.com": node }, asked);
  const older = (async (url: string, init?: RequestInit) => url.includes("/api/device/identity?")
    ? json(200, { fingerprint: node.fp, public_key: node.public_key, signature: await node.signBare(decodeURIComponent(url.split("nonce=")[1])) }) : base(url, init)) as unknown as typeof fetch;
  await expect(redeemPairingCode(codeFor(payload(node, { urls: ["https://core.example.com"] })), { get: older, subtle, now: NOW })).rejects.toMatchObject({ code: "unreachable" });
  expect(node.secrets).toEqual([]);
  expect(asked.filter((line) => line.startsWith("POST"))).toEqual([]);
});

test("a pair answer whose key is not the code's is not kept", async () => {
  const node = await fakeNode(), other = await fakeNode();
  const base = network({ "http://127.0.0.1:8768": node });
  // The identity is right, the pairing answer hands back another key (a relay rewriting it, say).
  const get = (async (url: string, init?: RequestInit) => url.endsWith("/api/device/pair")
    ? json(200, { device_id: "dev-1", token: "tok-1", node: { public_key: other.public_key, host: "macbook" } }) : base(url, init)) as unknown as typeof fetch;
  await expect(redeemPairingCode(codeFor(payload(node)), { get, subtle, now: NOW })).rejects.toThrow(/is not the code's/);
});

// ----- the pairing book: what is done to the machines this device is paired with -----
// Kept, in a browser, by host/browser-storage.ts under the same key and in the same format.
const pairingsIn = (storage: object | null) => pagePairings(() => storage as never);
const readPairings = (storage: object | null) => projectPairings(pairingsIn(storage).readState(), null);
const pairing = (fp: string, extra: Partial<Pairing> = {}): Pairing => ({ fp, public_key: "pk-" + fp, host: fp + "-host", urls: [],
  device_id: "d-" + fp, token: "t-" + fp, paired_at: 1, ...extra });

test("several pairings, all of them kept across reloads, newest first", () => {
  const saved: Record<string, string> = {};
  const storage = { getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => { saved[key] = value; } };
  expect(readPairings(storage)).toEqual({ list: [] });
  let book = withPairing(readPairings(storage), pairing("a"));
  book = withPairing(book, pairing("b"));
  expect(book.list.map((p) => p.fp)).toEqual(["b", "a"]);
  // Pairing the same machine again replaces it, and a revoked one comes back to life that way.
  book = revokedPairing(book, "a");
  expect(book.list.find((p) => p.fp === "a")?.revoked).toBe(true);
  book = withPairing(book, pairing("a", { token: "t-new" }));
  expect(book.list.map((p) => [p.fp, p.token, !!p.revoked])).toEqual([["a", "t-new", false], ["b", "t-b", false]]);
  pairingsIn(storage).write(book);
  expect(readPairings(storage)).toEqual(book);
  // No machine is "the one in use": nothing of the kind is stored.
  expect(JSON.parse(saved[PAIRINGS_KEY])).not.toHaveProperty("in_use");
  book = withoutPairing(book, "b");
  expect(book.list.map((p) => p.fp)).toEqual(["a"]);
  expect(withoutPairing(book, "a")).toEqual({ list: [] });
  // What storage cannot give back is no pairing, and the interface never sees a token.
  saved[PAIRINGS_KEY] = JSON.stringify({ pairings: [{ fp: "x" }, pairing("y")] });
  expect(readPairings(storage)).toEqual({ list: [pairing("y")] });
  saved[PAIRINGS_KEY] = "{not json";
  expect(readPairings(storage)).toEqual({ list: [] });
  expect(readPairings(null)).toEqual({ list: [] });
  expect(JSON.stringify(pairingSummary(pairing("z")))).not.toMatch(/t-z|pk-z/);
});

test("the local host is projected first and its proxy credential never reaches page storage", () => {
  const saved: Record<string, string> = {
    [PAIRINGS_KEY]: JSON.stringify({ pairings: [pairing("remote-fp")] }),
  };
  const storage = { getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => { saved[key] = value; } };
  const local = pairing("local-fp", { local: true, host: "Mac", token: "session-secret", urls: ["http://127.0.0.1:40000"] });
  const stored = pairingsIn(storage).readState();
  expect(stored.list.map((item) => item.fp)).toEqual(["remote-fp"]);
  const projected = projectPairings(stored, local);
  expect(projected.list.map((item) => item.fp)).toEqual(["local-fp", "remote-fp"]);
  pairingsIn(storage).write(projected);
  const persisted = JSON.parse(saved[PAIRINGS_KEY]);
  expect(persisted.pairings.map((item: Pairing) => item.fp)).toEqual(["remote-fp"]);
  expect(JSON.stringify(persisted)).not.toContain("session-secret");
});

test("a bridge-owned local host wins over a duplicate stored code pairing", () => {
  const duplicate = pairing("same-fp", { device_id: "old-code-device", token: "old-token" });
  const local = pairing("same-fp", { local: true, device_id: "native-local-device", token: "native-proxy-secret" });
  const projected = projectPairings({ list: [duplicate, pairing("remote-fp")] }, local);
  expect(projected.list.map((item) => item.device_id)).toEqual(["native-local-device", "d-remote-fp"]);
});

// ----- which address is what, and nothing without encryption -----
test("private-network hosts are told from public ones", () => {
  for (const host of ["10.0.0.5", "10.255.255.255", "172.16.0.1", "172.31.255.254", "192.168.1.20", "100.64.0.1", "100.127.255.255",
    "127.0.0.1", "localhost", "::1", "[::1]", "fd12:3456::1", "fc00::1", "fe80::1", "fd7a:115c:a1e0::1", "mac-mini.local", "nuc.local."])
    expect(privateHost(host), host).toBe(true);
  for (const host of ["8.8.8.8", "172.15.0.1", "172.32.0.1", "192.169.1.1", "100.63.0.1", "100.128.0.1", "11.0.0.1", "300.1.1.1",
    "example.com", "local", "evil.local.example.com", "2001:db8::1", ""])
    expect(privateHost(host), host).toBe(false);
});

test("a public name is told from the machine's own address, by the rule the apps trust it by", () => {
  for (const host of ["mac.example", "core.example.com", "nuc.tail3c2a.ts.net", "127.0.0.1.attacker.net", "local.example.com", "mac.example."]) expect(publicName(host), host).toBe(true);
  for (const host of ["192.168.1.20", "203.0.113.5", "[fd00::1]", "[2001:db8::1]", "nuc", "nuc.local", "nuc.local.", "mac.lan", "nas.home.arpa", "db.internal", "localhost", ""]) expect(publicName(host), host).toBe(false);
});

test("plain http goes to this computer and nowhere else", () => {
  for (const base of ["http://192.168.1.20:8768", "http://203.0.113.5:8768", "http://nuc.local:8768", "http://mac.example"]) expect(secureBase(base), base).toBe(false);
  for (const base of ["http://127.0.0.1:8768", "http://localhost:8768", "http://[::1]:8768", "https://192.168.1.20:10829"]) expect(secureBase(base), base).toBe(true);
  expect(candidateBases({ fp: "x", urls: ["http://192.168.1.20:8768", "https://nuc.example"], last_url: "http://192.168.1.20:8768" }).map((c) => c.base)).toEqual(["https://nuc.example"]);
});

test("what was kept with an http address of another computer loses it, and is to be paired again when it has no other", () => {
  const kept = (urls: string[], extra: Record<string, unknown> = {}) => ({ fp: urls.join(), urls, device_id: "d", token: "t", ...extra });
  expect(withoutPlainAddresses([
    kept(["http://192.168.1.20:10829"], { insecure: true }),
    kept(["http://127.0.0.1:10829", "http://192.168.1.20:10829", "https://mac.example"], { insecure: true, last_url: "http://192.168.1.20:10829" }),
    kept(["https://mac.example"], { last_url: "https://mac.example" }),
  ])).toEqual([
    { ...kept(["http://192.168.1.20:10829"]), urls: [], revoked: true },
    { ...kept(["http://127.0.0.1:10829", "http://192.168.1.20:10829", "https://mac.example"]), urls: ["http://127.0.0.1:10829", "https://mac.example"] },
    kept(["https://mac.example"], { last_url: "https://mac.example" }),
  ]);
  expect(withoutPlainAddresses(undefined)).toEqual([]);
  // There is nobody to tell a removal to at an address nothing goes to.
  expect(reachableRevokes([kept(["http://192.168.1.20:10829"]), kept(["https://mac.example"])]).map((p) => p.urls)).toEqual([["https://mac.example"]]);
});

describe("in an app, another machine's loopback address is not this computer", () => {
  beforeEach(() => { (window as { __sidevoiceHost?: unknown }).__sidevoiceHost = { host: {} }; });
  afterEach(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
  // As a core lists them: its loopback first, then its own addresses.
  const LOOPBACK = "http://127.0.0.1:10829", LAN = "https://192.168.1.20:10829";

  test("a code is redeemed at the machine's other addresses, whoever answers at this computer's, and keeps those alone", async () => {
    const node = await fakeNode("nuc"), asked: string[] = [];
    const get = network({ [LOOPBACK]: node, [LAN]: node }, asked);
    const { pairing } = await redeemPairingCode(codeFor(payload(node, { urls: [LOOPBACK, LAN] })), { get, subtle, now: NOW });
    expect(pairing).toMatchObject({ urls: [LAN], last_url: LAN });
    expect(asked.filter((line) => line.includes(LOOPBACK))).toEqual([]);
  });

  test("a code with that address alone gives none; one typed is reached at the port it lists", async () => {
    const node = await fakeNode("nuc"), code = codeFor(payload(node, { urls: ["http://127.0.0.1:45678"] })), asked: string[] = [];
    await expect(redeemPairingCode(code, { get: network({}, asked), subtle, now: NOW })).rejects.toMatchObject({ code: "code-no-address" });
    await expect(redeemPairingCode(code, { address: LOOPBACK, get: network({}, asked), subtle, now: NOW })).rejects.toMatchObject({ code: "address-insecure" });
    expect(asked).toEqual([]);
    const { pairing } = await redeemPairingCode(code, { address: "192.168.1.20", get: network({ "https://192.168.1.20:45678": node }), subtle, now: NOW });
    expect(pairing.urls).toEqual(["https://192.168.1.20:45678"]);
  });

  test("a machine that is off is not said to be answered for by this computer's own core", async () => {
    const [nuc, desk] = [await fakeNode("nuc"), await fakeNode("desk")];
    const redeem = redeemPairingCode(codeFor(payload(nuc, { urls: [LOOPBACK, LAN] })), { get: network({ [LOOPBACK]: desk }), subtle, now: NOW });
    await expect(redeem).rejects.toMatchObject({ code: "unreachable" });
  });

  test("what was kept loses it, and with no other address is to be paired again", () => {
    const kept = (urls: string[]) => ({ fp: "x", urls, last_url: LOOPBACK });
    expect(withoutPlainAddresses([kept([LOOPBACK, LAN]), kept([LOOPBACK, "http://192.168.1.20:10829"])])).toEqual([{ fp: "x", urls: [LAN] }, { fp: "x", urls: [], revoked: true }]);
    expect(candidateBases(kept([LOOPBACK, LAN])).map((c) => c.base)).toEqual([LAN]);
  });
});

/** An app's way to a machine: an address answers as `bases` says, or fails with the app's code for it. */
const appNetwork = (bases: Record<string, Node | "machine_untrusted" | "machine_uncertified" | "machine_unencrypted">, asked: string[] = []) => {
  const answers = network(Object.fromEntries(Object.entries(bases).filter((entry): entry is [string, Node] => typeof entry[1] !== "string")), asked);
  return (async (url: string, init?: RequestInit) => {
    const code = Object.entries(bases).find(([base, answer]) => typeof answer === "string" && url.startsWith(base + "/"))?.[1];
    if (code) { asked.push((init?.method || "GET") + " " + url); throw Object.assign(new TypeError("no"), { code }); }
    return answers(url, init);
  }) as unknown as typeof fetch;
};

// A release is blocked by these.
test("whoever answers in the clear in a machine's place gets nothing: not the secret, not a question, whatever the person typed", async () => {
  const node = await fakeNode("nuc"), asked: string[] = [];
  // The real machine's own identity proof, passed along: it does answer correctly over http, at every address there is.
  const middle = network({ "http://192.168.1.20:10829": node, "http://192.168.1.20:8080": node, "http://nuc.local:10829": node }, asked);
  for (const urls of [["https://192.168.1.20:10829"], ["http://192.168.1.20:10829"], ["http://127.0.0.1:10829", "http://192.168.1.20:10829"], []])
    for (const address of ["", "192.168.1.20", "nuc.local", "192.168.1.20:8080", "http://192.168.1.20:10829"])
      await expect(redeemPairingCode(codeFor(payload(node, { urls })), { address, get: middle, subtle, now: NOW, origin: "http://localhost:5173" }), urls + " " + address).rejects.toMatchObject({ pairing: true });
  expect(node.secrets).toEqual([]);
  expect(asked.filter((line) => / http:/.test(line) && !/ http:\/\/127\.0\.0\.1:/.test(line))).toEqual([]);
});

test("what answered instead of the machine is said, and there is no way on from it", async () => {
  const node = await fakeNode("nuc"), code = codeFor(payload(node, { urls: ["https://192.168.1.20:10829", "https://10.0.0.5:10829"] })), asked: string[] = [];
  const redeem = (bases: Parameters<typeof appNetwork>[0]) => redeemPairingCode(code, { get: appNetwork(bases, asked), subtle, now: NOW });
  await expect(redeem({ "https://192.168.1.20:10829": "machine_unencrypted" })).rejects.toMatchObject({ code: "machine-unencrypted" });
  await expect(redeem({ "https://192.168.1.20:10829": "machine_untrusted", "https://10.0.0.5:10829": "machine_unencrypted" })).rejects.toMatchObject({ code: "machine-untrusted" });
  // A public name in front of the machine whose certificate nobody vouches for is not somebody else answering.
  await expect(redeemPairingCode(codeFor(payload(node, { urls: ["https://mac.example"] })), { get: appNetwork({ "https://mac.example": "machine_uncertified" }, asked), subtle, now: NOW })).rejects.toMatchObject({ code: "machine-uncertified" });
  // Another Sidevoice machine at the address: it proves itself, and it is not this one.
  await expect(redeem({ "https://192.168.1.20:10829": await fakeNode("other") })).rejects.toMatchObject({ code: "machine-untrusted" });
  expect(asked.filter((line) => line.startsWith("POST"))).toEqual([]);
  // The machine at one address is enough, whatever answers at another.
  await expect(redeem({ "https://192.168.1.20:10829": "machine_untrusted", "https://10.0.0.5:10829": node })).resolves.toMatchObject({ base: { base: "https://10.0.0.5:10829" } });
});

test("a code somebody used already is told from one that expired", async () => {
  const node = await fakeNode("nuc"), answers = network({ "http://127.0.0.1:8768": node });
  const get = (async (url: string, init?: RequestInit) => url.endsWith("/pair") ? json(403, { detail: "Used.", error: "device.secret_used" }) : answers(url, init)) as unknown as typeof fetch;
  await expect(redeemPairingCode(codeFor(payload(node)), { get, subtle, now: NOW })).rejects.toMatchObject({ code: "code-used" });
  node.pair = 403;
  await expect(redeemPairingCode(codeFor(payload(node)), { get: answers, subtle, now: NOW })).rejects.toMatchObject({ code: "code-spent" });
});

test("a bare address is asked at the Core port the code lists, and an address with a scheme or a port as written", async () => {
  const node = await fakeNode("nuc");
  const code = codeFor(payload(node, { urls: ["http://127.0.0.1:45678"] }));
  for (const [address, base] of [["192.168.1.20", "https://192.168.1.20:45678"], ["192.168.1.20:9000", "https://192.168.1.20:9000"], ["https://192.168.1.20", "https://192.168.1.20"]]) {
    const { pairing } = await redeemPairingCode(code, { address, get: network({ [base]: node }), subtle, now: NOW });
    expect(pairing).toMatchObject({ urls: [base, "http://127.0.0.1:45678"], last_url: base });
  }
});

test("the Core port is the one Core's own addresses advertise, not a proxy's, and none when they disagree", () => {
  // A proxy's https port is not Core's; the loopback and LAN addresses are.
  expect(listeningPort(["https://proxy.example:8443", "http://127.0.0.1:10829"])).toBe(10829);
  expect(listeningPort(["http://127.0.0.1:10829", "https://192.168.1.20:10829"])).toBe(10829);
  expect(listeningPort(["http://127.0.0.1:10829", "https://192.168.1.20:9000"])).toBeNull();
  expect(listeningPort(["https://proxy.example:8443"])).toBeNull();
  expect(listeningPort([])).toBeNull();
  expect(listeningPort(undefined)).toBeNull();
});

test("a scheme's own port is a port: URL drops it, and it is said all the same", () => {
  expect(listeningPort(["http://127.0.0.1:80"])).toBe(80);
  expect(listeningPort(["https://192.168.1.20:443"])).toBe(443);
});

// ----- every address of a machine: typed scheme, ports, the race, what is kept -----
const HERE = "http://localhost:5173";
/** Three addresses of one machine: Tailscale, LAN and a public https one; `live` says which of them answer. */
const MACHINE = ["https://100.64.0.9:10829", "https://192.168.1.20:10829", "https://mac.example"];
const lan = (node: Node, extra: Record<string, unknown> = {}) => codeFor(payload(node, { urls: ["http://127.0.0.1:10829", ...MACHINE], ...extra }));

test("pairing races every address of the code, the private ones included; only the one that proves itself gets the secret", async () => {
  const node = await fakeNode(), squatter = await fakeNode("squatter"), asked: string[] = [];
  // Tailscale is dead, the LAN address is somebody else's, the machine is on the public https one.
  const get = network({ "https://192.168.1.20:10829": squatter, "https://mac.example": node }, asked);
  const { pairing, base } = await redeemPairingCode(lan(node), { get, subtle, now: NOW, origin: HERE });
  expect(base.base).toBe("https://mac.example");
  expect(node.secrets).toHaveLength(1);
  expect(squatter.secrets).toEqual([]);
  expect(asked.filter((line) => line.startsWith("POST"))).toEqual(["POST https://mac.example/api/device/pair"]);
  // Every private address was asked as well (all of them, not just the first).
  for (const url of ["https://100.64.0.9:10829", "https://192.168.1.20:10829"]) expect(asked.some((line) => line.includes(url + "/api/device/identity"))).toBe(true);
  expect(pairing.last_url).toBe("https://mac.example");
});

test("a LAN address that proves itself within the grace beats a faster public one; a dead one costs the others nothing", async () => {
  const node = await fakeNode();
  const base = network({ "https://192.168.1.20:10829": node, "https://mac.example": node, "https://100.64.0.9:10829": node });
  const delayed = (ms: Record<string, number>) => (async (url: string, init?: RequestInit) => {
    const wait = Object.entries(ms).find(([prefix]) => url.startsWith(prefix))?.[1] ?? 0;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    return base(url, init);
  }) as unknown as typeof fetch;
  const candidates = MACHINE.map((url) => ({ base: url, via: "direct" as const }));
  // The public address answers at once, the LAN one 100 ms later, Tailscale never: the LAN wins.
  const start = Date.now();
  const won = await firstProven(candidates, node, { get: delayed({ "https://192.168.1.20": 100, "https://100.64": 3000 }), subtle, graceMs: 300 });
  expect(won?.base).toBe("https://192.168.1.20:10829");
  expect(Date.now() - start).toBeLessThan(2000);
  // Past the grace, the one that proved itself is used: the LAN one is not waited for.
  const late = await firstProven(candidates, node, { get: delayed({ "https://192.168.1.20": 400, "https://100.64": 3000 }), subtle, graceMs: 50 });
  expect(late?.base).toBe("https://mac.example");
  // A dead address ahead of the list costs nothing: Tailscale first and silent, the public one wins in the grace, not after 4 s.
  const quick = Date.now();
  const rest = await firstProven([candidates[0], candidates[2]], node, { get: delayed({ "https://100.64": 3000 }), subtle, graceMs: 50 });
  expect(rest?.base).toBe("https://mac.example");
  expect(Date.now() - quick).toBeLessThan(1500);
});

test("a typed address is stored with all the code's addresses", async () => {
  const node = await fakeNode("nuc");
  const { pairing } = await redeemPairingCode(lan(node), { address: "192.168.1.30", get: network({ "https://192.168.1.30:10829": node }), subtle, now: NOW, origin: HERE });
  expect(pairing.urls).toEqual(["https://192.168.1.30:10829", "http://127.0.0.1:10829", ...MACHINE]);
  expect(pairing.last_url).toBe("https://192.168.1.30:10829");
  // Never more than the apps' stores take.
  const many = Array.from({ length: 20 }, (_, i) => `https://m${i}.example`);
  const wide = await redeemPairingCode(codeFor(payload(node, { urls: many })), { get: network({ "https://m3.example": node }), subtle, now: NOW });
  expect(wide.pairing.urls).toHaveLength(16);
});

test("reconnecting asks the address that worked last first, then races the rest", async () => {
  const pairing = { fp: "x", urls: ["http://127.0.0.1:10829", ...MACHINE], last_url: "https://mac.example" };
  expect(candidateBases(pairing).map((c) => c.base)).toEqual(["https://mac.example", "http://127.0.0.1:10829", "https://100.64.0.9:10829", "https://192.168.1.20:10829"]);
  // The book keeps it per pairing, and only for a real address.
  const book = { list: [{ fp: "x", urls: ["https://a.example"] }, { fp: "y", urls: [] }] } as unknown as { list: Pairing[] };
  expect(withLastUrl(book, "x", "https://a.example").list.map((p) => p.last_url)).toEqual(["https://a.example", undefined]);
  expect(withLastUrl(book, "x", "")).toBe(book);
  const kept = withLastUrl(book, "x", "https://a.example");
  expect(withLastUrl(kept, "x", "https://a.example")).toBe(kept);
});

// ----- who wins the race -----
const delayedNet = (base: ReturnType<typeof network>, ms: Record<string, number>, started: string[] = []) => (async (url: string, init?: RequestInit) => {
  started.push(url);
  const wait = Object.entries(ms).find(([prefix]) => url.startsWith(prefix))?.[1] ?? 0;
  if (wait) await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, wait);
    init?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("aborted", "AbortError")); });
  });
  return base(url, init);
}) as unknown as typeof fetch;

test("the last good address wins the moment it proves itself, without waiting for a LAN address ahead of it", async () => {
  const node = await fakeNode();
  const net = network({ "https://mac.example": node, "https://192.168.1.20:10829": node });
  const pairing = { fp: node.fp, urls: ["https://192.168.1.20:10829", "https://mac.example"], last_url: "https://mac.example" };
  const candidates = candidateBases(pairing as unknown as Pairing);
  const start = Date.now();
  // The LAN address would prove itself within the grace, a dead one never: the last good one still wins at once.
  const won = await firstProven(candidates, node, { get: delayedNet(net, { "https://192.168.1.20": 200 }), subtle, graceMs: 1000 });
  expect(won?.base).toBe("https://mac.example");
  expect(Date.now() - start).toBeLessThan(150);
  const dead = await firstProven(candidates, node, { get: delayedNet(network({ "https://mac.example": node }), { "https://192.168.1.20": 3000 }), subtle, graceMs: 1000 });
  expect(dead?.base).toBe("https://mac.example");
  // A last good address that is gone costs the rest only the grace.
  const gone = await firstProven(candidates, node, { get: delayedNet(network({ "https://192.168.1.20:10829": node }), { "https://mac.example": 3000 }), subtle, graceMs: 50 });
  expect(gone?.base).toBe("https://192.168.1.20:10829");
});

test("the page's own origin beats the last good address, a LAN address and loopback", async () => {
  const node = await fakeNode();
  const others = network({ "http://127.0.0.1:10829": node, "https://192.168.1.20:10829": node, "https://mac.example": node });
  const pairing = { fp: node.fp, urls: ["http://127.0.0.1:10829", "https://192.168.1.20:10829"], last_url: "https://mac.example" };
  const candidates = candidateBases(pairing as unknown as Pairing, { target: "", about: { kind: "node", fingerprint: node.fp }, origin: HERE });
  expect(candidates[0]).toMatchObject({ base: "", own: true });
  // The own origin (a relative base) answers last, 100 ms after the others: it still wins.
  const get = (async (url: string, init?: RequestInit) => {
    if (!url.startsWith("/api/")) return others(url, init);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const nonce = decodeURIComponent(url.split("nonce=")[1]);
    return json(200, { fingerprint: node.fp, public_key: node.public_key, signed_host: "localhost", host_signature: await node.signHost("localhost", nonce) });
  }) as unknown as typeof fetch;
  expect((await firstProven(candidates, node, { get, subtle, graceMs: 1000, origin: HERE }))?.base).toBe("");
});

test("the requests that lost are aborted once the winner proved", async () => {
  const node = await fakeNode("nuc");
  let aborted = false;
  const slow = (async (url: string, init?: RequestInit) => {
    if (url.startsWith("https://slow")) await new Promise((_, reject) => init?.signal?.addEventListener("abort", () => { aborted = true; reject(new DOMException("aborted", "AbortError")); }));
    return network({ "https://fast.example": node })(url, init);
  }) as unknown as typeof fetch;
  const won = await firstProven([{ base: "https://slow.example", via: "direct" }, { base: "https://fast.example", via: "direct" }], node, { get: slow, subtle, graceMs: 20 });
  expect(won?.base).toBe("https://fast.example");
  expect(aborted).toBe(true);
});

// ----- a machine's addresses, edited by the person (web#592) -----
const stored = (node: Node, extra: Partial<Pairing> = {}): Pairing => ({ fp: node.fp, public_key: node.public_key, host: "macbook", urls: ["https://mac.example", "http://127.0.0.1:10829"],
  device_id: "dev-1", token: "tok-1", paired_at: 1, ...extra });
const tokenSeen = (asked: string[]) => asked.some((entry) => entry.startsWith("POST ") || entry.includes("tok-1"));

test("a new address is read as the add-machine form reads it, and kept only once the machine proves itself there", async () => {
  const node = await fakeNode(), asked: string[] = [];
  const get = network({ "https://nas.example": node, "https://192.168.1.30:10829": node }, asked);
  // A bare public host: https, 443; proof of identity is the whole check.
  await expect(proveNewAddress(stored(node), "nas.example", { get, subtle, origin: HERE })).resolves.toEqual({ url: "https://nas.example" });
  // The machine's own address: its port.
  await expect(proveNewAddress(stored(node), "192.168.1.30", { get, subtle, origin: HERE })).resolves.toEqual({ url: "https://192.168.1.30:10829" });
  // Nothing was ever sent but nonces: no token, no secret.
  expect(asked.every((entry) => entry.startsWith("GET ") && entry.includes("/api/device/identity?nonce="))).toBe(true);
  expect(tokenSeen(asked)).toBe(false);
});

test("an address where something else answers, or nothing, is refused: nothing is kept unproven", async () => {
  const node = await fakeNode(), squatter = await fakeNode("squatter");
  const get = network({ "https://proxy.example": squatter }, []);
  await expect(proveNewAddress(stored(node), "proxy.example", { get, subtle, origin: HERE })).rejects.toMatchObject({ code: "machine-untrusted" });
  await expect(proveNewAddress(stored(node), "https://gone.example", { get, subtle, origin: HERE })).rejects.toMatchObject({ code: ADDRESS_NOT_THIS_MACHINE });
  await expect(proveNewAddress(stored(node), "192.168.1.9", { get: appNetwork({ "https://192.168.1.9:10829": "machine_unencrypted" }), subtle })).rejects.toMatchObject({ code: "machine-unencrypted" });
});

test("the machine behind a proxy that does not pass its name on is refused as host-mismatch, with both names", async () => {
  const node = await fakeNode(), asked: string[] = [];
  node.sees = () => "internal.lan";
  const get = network({ "https://proxy.example": node }, asked);
  await expect(proveNewAddress(stored(node), "proxy.example", { get, subtle, origin: HERE })).rejects.toMatchObject({ code: "host-mismatch", signedHost: "internal.lan", usedHost: "proxy.example" });
  // Nothing but nonces went to the proxy: no token, no secret.
  expect(tokenSeen(asked)).toBe(false);
});

test("validation: same messages as the form — not an address, plain http to another computer", async () => {
  const node = await fakeNode(), asked: string[] = [], get = network({ "http://192.168.1.30:10829": node }, asked);
  const why = (text: string) => proveNewAddress(stored(node), text, { get, subtle, origin: HERE }).catch((error) => (error as { code: string }).code);
  expect(await why("not an address!!")).toBe("address-invalid");
  for (const text of ["http://203.0.113.5", "http://mac.example:8080", "http://192.168.1.30"]) expect(await why(text), text).toBe("address-insecure");
  expect(asked).toEqual([]);
});

test("an address already listed is refused, and the list is capped at 16", async () => {
  const node = await fakeNode(), get = network({ "https://nas.example": node }, []);
  expect(await proveNewAddress(stored(node), "https://mac.example", { get, subtle, origin: HERE }).catch((error) => error.code)).toBe(ADDRESS_DUPLICATE);
  const full = stored(node, { urls: Array.from({ length: 16 }, (_, index) => "https://m" + index + ".example") });
  expect(await proveNewAddress(full, "nas.example", { get, subtle, origin: HERE }).catch((error) => error.code)).toBe(ADDRESS_FULL);
  // Editing one in place keeps the count: it is allowed at the cap.
  await expect(proveNewAddress(full, "nas.example", { get, subtle, origin: HERE, replacing: "https://m3.example" })).resolves.toEqual({ url: "https://nas.example" });
});

test("add, edit and remove persist on the stored pairing, in place, with last_url kept honest", async () => {
  const node = await fakeNode();
  localStorage.clear();
  const store = pagePairings(), pairing = stored(node, { last_url: "https://mac.example" });
  let book = { list: [pairing, stored(await fakeNode("other"))] };
  // Added.
  book = withAddressList(book, pairing.fp, { urls: [...pairing.urls, "https://nas.example"] });
  expect(store.write(book)).toBe(true);
  expect(store.readState().list[0]).toMatchObject({ urls: ["https://mac.example", "http://127.0.0.1:10829", "https://nas.example"], last_url: "https://mac.example" });
  expect(pairingSummary(store.readState().list[0]).addresses).toEqual(["https://mac.example", "https://nas.example"]);
  // Edited in place (same position); the edited one was the last good: that mark goes with it.
  book = withAddressList(book, pairing.fp, { urls: book.list[0].urls.map((url) => url === "https://mac.example" ? "https://home.example" : url) });
  expect(book.list[0].urls[0]).toBe("https://home.example");
  expect(book.list[0].last_url).toBeUndefined();
  // Removed.
  book = withoutAddress(book, pairing.fp, "https://nas.example");
  expect(book.list[0].urls).toEqual(["https://home.example", "http://127.0.0.1:10829"]);
  // Other machines, the token and the device are untouched.
  expect(book.list[0]).toMatchObject({ token: "tok-1", device_id: "dev-1" });
  expect(book.list[1].urls).toEqual(["https://mac.example", "http://127.0.0.1:10829"]);
  // The desktop's store accepts at most 16 urls: a longer list is cut, never written.
  expect(withAddressList(book, pairing.fp, { urls: Array.from({ length: 20 }, (_, index) => "https://m" + index + ".example") }).list[0].urls).toHaveLength(16);
});

test("the last address a person can see is never removed; a stored loopback does not count and stays hidden", async () => {
  const node = await fakeNode(), book = { list: [stored(node)] };
  expect(editableAddresses(book.list[0].urls)).toEqual(["https://mac.example"]);
  expect(() => withoutAddress(book, node.fp, "https://mac.example")).toThrow(ADDRESS_LAST);
  const two = withAddressList(book, node.fp, { urls: [...book.list[0].urls, "https://nas.example"] });
  expect(withoutAddress(two, node.fp, "https://mac.example").list[0].urls).toEqual(["http://127.0.0.1:10829", "https://nas.example"]);
  // A local or revoked pairing is never edited.
  expect(withAddressList({ list: [{ ...book.list[0], revoked: true }] }, node.fp, { urls: ["https://x.example"] }).list[0].urls).toEqual(book.list[0].urls);
});

test("a loopback or over-long address is refused with its own message", async () => {
  const node = await fakeNode(), get = network({ "https://nas.example": node }, []);
  const why = (text: string) => proveNewAddress(stored(node), text, { get, subtle, origin: HERE }).catch((error) => (error as { code: string }).code);
  expect(await why("http://localhost:10829")).toBe(ADDRESS_LOOPBACK);
  expect(await why("http://127.0.0.1:8768")).toBe(ADDRESS_LOOPBACK);
  expect(await why("https://" + "a".repeat(2050) + ".example")).toBe(ADDRESS_TOO_LONG);
});

test("a tunnel to the machine at this computer's loopback is an address like any other over https, never over plain http", async () => {
  const tunnel = "https://localhost:8443", node = await fakeNode(), other = await fakeNode("other"), asked: string[] = [];
  const get = network({ [tunnel]: node, "http://localhost:8443": node, "https://localhost:9443": other }, asked);
  (window as { __sidevoiceHost?: unknown }).__sidevoiceHost = { host: {} };
  try {
    // Paired through it: Settings lists it, and it can be the only one.
    const { pairing } = await redeemPairingCode(codeFor(payload(node, { urls: ["http://127.0.0.1:10829"] })), { address: "localhost:8443", get, subtle, now: NOW });
    expect(pairingSummary(pairing)).toMatchObject({ addresses: [tunnel], address_count: 1 });
    const two = withAddressList({ list: [pairing] }, node.fp, { urls: [tunnel, "https://nas.example"] });
    expect(withoutAddress(two, node.fp, "https://nas.example").list[0].urls).toEqual([tunnel]);
    // Added in Settings: as typed when pairing, once the machine proves its key there.
    await expect(proveNewAddress(stored(node), "localhost:8443", { get, subtle })).resolves.toEqual({ url: tunnel });
    await expect(proveNewAddress(stored(node), "localhost:9443", { get, subtle })).rejects.toMatchObject({ code: "machine-untrusted" });
    await expect(proveNewAddress(stored(node), "http://localhost:8443", { get, subtle })).rejects.toMatchObject({ code: "address-insecure" });
  } finally { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; }
  expect(asked.filter((line) => line.includes(" http:"))).toEqual([]);
});

test("Undo puts a removed entry back as it was: its place, its last-answered mark, and nothing is asked of the machine", async () => {
  const node = await fakeNode();
  const pairing = stored(node, { urls: ["https://a.example", "http://127.0.0.1:10829", "https://b.example", "https://c.example"], last_url: "https://b.example" });
  const book = { list: [pairing] };
  const gone = withoutAddress(book, node.fp, "https://b.example");
  expect(gone.list[0]).toMatchObject({ urls: ["https://a.example", "http://127.0.0.1:10829", "https://c.example"] });
  expect(gone.list[0].last_url).toBeUndefined();
  // The stored index (the hidden loopback counts), and the mark: the entry as it was.
  const back = withRestoredAddress(gone, node.fp, { url: "https://b.example", index: 2, last: true });
  expect(back.list[0]).toEqual(pairing);
  // An address that answered last since keeps its mark; one listed already is the book itself; a place past the end is the end.
  expect(withRestoredAddress({ list: [{ ...gone.list[0], last_url: "https://c.example" }] }, node.fp, { url: "https://b.example", index: 2, last: true }).list[0].last_url).toBe("https://c.example");
  expect(withRestoredAddress(back, node.fp, { url: "https://b.example", index: 0 })).toBe(back);
  expect(withRestoredAddress(gone, node.fp, { url: "https://b.example", index: 99 }).list[0].urls.at(-1)).toBe("https://b.example");
  // The list filled meanwhile: refused, never cut.
  const full = { list: [stored(node, { urls: Array.from({ length: 16 }, (_, index) => "https://m" + index + ".example") })] };
  expect(() => withRestoredAddress(full, node.fp, { url: "https://b.example", index: 0 })).toThrow(ADDRESS_FULL);
  // A revoked or local pairing is never edited.
  const revoked = { list: [{ ...gone.list[0], revoked: true }] };
  expect(withRestoredAddress(revoked, node.fp, { url: "https://b.example", index: 2 })).toBe(revoked);
});

test("every spelling of loopback is one: 127/8, 0.0.0.0, localhost with a dot, *.localhost, ::ffff:127.x; a lookalike is not", async () => {
  for (const host of ["127.0.0.1", "127.1.2.3", "localhost", "localhost.", "app.localhost", "[::1]", "0.0.0.0", "[::ffff:127.0.0.1]", "[::ffff:7f00:1]", "[::ffff:0.0.0.0]"]) {
    const url = `http://${host}:10829`;
    await expect(proveNewAddress({ fp: "x", urls: ["https://a.example"] } as Pairing, url, { origin: HERE }), host).rejects.toMatchObject({ code: ADDRESS_LOOPBACK });
    expect(editableAddresses([url]), host).toEqual([]);
  }
  for (const host of ["127.0.0.1.attacker.net", "128.0.0.1", "notlocalhost", "localhost.example"]) expect(editableAddresses([`https://${host}`]), host).toHaveLength(1);
});

test("a located address that was removed is not remembered", () => {
  const removed = { list: [{ fp: "x", urls: ["http://127.0.0.1:10829"] }] } as unknown as { list: Pairing[] };
  expect(withLastUrl(removed, "x", "https://a.example")).toBe(removed);
});

test("the summary counts every stored address, loopback ones too, for the cap, and keeps nothing apart as unproven", () => {
  const summary = pairingSummary({ fp: "x", urls: ["https://a.example", "http://127.0.0.1:10829", "https://b.example"], last_url: "https://b.example", device_id: "d", token: "t" } as unknown as Pairing);
  expect(summary).toMatchObject({ address_count: 3, addresses: ["https://a.example", "https://b.example"], last_url: "https://b.example" });
  expect(Object.keys(summary).some((key) => key.includes("unproven"))).toBe(false);
});
