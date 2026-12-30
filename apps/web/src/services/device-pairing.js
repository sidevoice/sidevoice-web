/* This device's half of pairing with a node (the node's half: sidevoice-core `server/devices.py`).
 *
 * A node accepts this page only with a device token it minted when the person paired it: the node issues a
 * one-time code, the person pastes it here, the page redeems it and keeps the token. Before a token goes
 * anywhere the address has to prove it is the node that was paired — a signature with the key pinned at pairing over the
 * name the node was asked under, which must be the address's own — so that an address which is not the node, and cannot
 * reach it or only relays it, never gets the token.
 *
 * A secret or a token goes only over https, or over http to this same computer. What the other end of an https address must
 * prove first is the host's to check (`host().machines`): the machine's own key at an address of its own.
 *
 * No DOM and no clock of its own: storage, fetch, WebCrypto and the time are handed in, so each step can be
 * tested alone. Only `export function|async function|const`: the controller's node tests inline this file. */
import { patiently } from './rendezvous.js';
import { clampDeviceName } from './device-name-rules.js';
import { host } from '../host/index.ts';
export const PAIRING_CODE_PREFIX = 'SV1.';
/** What a node signs to prove itself, bound to the name it was asked under: this, the `signed_host` it saw, a newline, the nonce. */
export const IDENTITY_V2_PREFIX = 'sidevoice-node-identity-v2\n';
/** The most of a node's `signed_host` kept for saying it (a DNS name is at most 253 characters). */
const SIGNED_HOST_DISPLAY_MAX = 253;
/** How long an address that proved itself is trusted without asking again. */
export const VERIFIED_FOR_MS = 5 * 60 * 1000;
/** How long one address may take to prove itself before the next one is preferred. */
export const IDENTITY_TIMEOUT_MS = 4000;
/** Once one address has proven itself, how long a better-ranked one (a LAN address over the others) may still take to do the same. */
export const RACE_GRACE_MS = 300;
/* The sentences below are for the log and for Details, in English: the pairing screen says each failure by its `code`, in
 * the person's language, from the catalogues. */
export const NO_WEBCRYPTO = 'WebCrypto is unavailable here, so the machine\'s identity cannot be checked: the page needs https (or this same computer).';
const DAMAGED = 'The pairing code is incomplete or damaged.';
/** A machine's addresses a pairing keeps, and those of a code that get probed, up to this many: the most the apps' native
 *  stores accept in one pairing (desktop `data/pairings.rs`). */
export const MAX_PAIRING_URLS = 16;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// ----- bytes and text -----
/** base64url without padding, the form every identifier and signature of the contract travels in. */
export function bytesToBase64url(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const table = ALPHABET + '-_';
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
        out += table[(n >> 18) & 63] + table[(n >> 12) & 63];
        if (i + 1 < bytes.length) out += table[(n >> 6) & 63];
        if (i + 2 < bytes.length) out += table[n & 63];
    }
    return out;
}
/** Either base64 (a public key: standard, padded) or base64url (everything else). Throws on anything else. */
export function base64ToBytes(text) {
    const clean = String(text ?? '').replace(/=+$/, '');
    if (!/^[A-Za-z0-9+/_-]*$/.test(clean) || clean.length % 4 === 1) throw Error('not base64');
    const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4));
    let bits = 0, value = 0, at = 0;
    for (const char of clean) {
        const index = char === '-' || char === '+' ? 62 : char === '_' || char === '/' ? 63 : ALPHABET.indexOf(char);
        value = ((value << 6) | index) & 0xffffff; bits += 6;
        if (bits >= 8) { bits -= 8; bytes[at++] = (value >> bits) & 255; }
    }
    return bytes;
}
export function utf8(text) { return new TextEncoder().encode(text); }
function webCrypto(subtle) {
    const found = subtle ?? globalThis.crypto?.subtle;
    if (!found) throw Object.assign(Error(NO_WEBCRYPTO), { code: 'no-webcrypto' });
    return found;
}
/** Why a code was not redeemed: its stable `code` (what the pairing screen says it by) and a sentence for the log. */
export function pairingError(message, code = message) { const error = Error(message); error.pairing = true; error.code = code; return error; }
function httpUrl(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin + url.pathname.replace(/\/+$/, '') : null;
    } catch { return null; }
}
/** Loopback, as a URL hostname spells it: 127.0.0.0/8, 0.0.0.0, ::1, ::ffff:127.x (the URL parser writes it in hex), localhost, `localhost.` and *.localhost. */
function isLoopbackHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host === 'localhost.' || host.endsWith('.localhost') || host.endsWith('.localhost.')) return true;
    if (host === '::1' || host === '0.0.0.0') return true;
    const v4 = host.match(/^(\d{1,3})\.\d{1,3}\.\d{1,3}\.\d{1,3}$/);
    if (v4) return Number(v4[1]) === 127;
    const mapped = host.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mapped) return parseInt(mapped[1], 16) >> 8 === 127 || (parseInt(mapped[1], 16) === 0 && parseInt(mapped[2], 16) === 0);
    const dotted = host.match(/^::ffff:(\d{1,3})\.\d{1,3}\.\d{1,3}\.\d{1,3}$/);
    return !!dotted && Number(dotted[1]) === 127;
}
/** Whether a pairing secret or a device token may be sent to `base`, an address of another machine: https anywhere. In a browser
 *  plain http to loopback too, for a page on the machine itself; not in an app, where the `http://127.0.0.1` every core lists
 *  is that machine's own view of itself and here would be this computer (whose own core the app reaches by itself, `local`).
 *  A relative base is on `origin`, the page's own, and is judged by it. */
export function secureBase(base, origin = '') {
    try {
        const url = new URL(base, origin || undefined);
        if (host().inApp && /^http:/i.test(base)) return false;
        return url.protocol === 'https:' || (url.protocol === 'http:' && isLoopbackHost(url.hostname));
    } catch { return false; }
}
/** Endings no public certificate authority vouches for: a name under one is on somebody's own network. */
const PRIVATE_ENDINGS = ['local', 'localhost', 'lan', 'home', 'internal', 'localdomain', 'home.arpa'];
/** Whether an address is a public name: a server in front of the machine, a proxy of the person's own, which reads what passes.
 *  Any other (an IP address, a name without a dot or under a private ending) is the machine itself, on Core's port and by its
 *  own key. The apps decide the trust by the same rule (sidevoice-desktop docs/BRIDGE.md, "The machine requests"). */
export function publicName(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
    if (/[:[\]]/.test(host) || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || !host.includes('.')) return false;
    return !PRIVATE_ENDINGS.some(end => host.endsWith('.' + end));
}
/** A host only a private network reaches: 10/8, 172.16/12, 192.168/16, 100.64/10 (carrier-grade NAT, Tailscale),
 *  loopback, IPv6 unique-local (fc00::/7), link-local (fe80::/10) and loopback, and *.local names. Anything else is public. */
export function privateHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (isLoopbackHost(host)) return true;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.local\.?$/.test(host)) return true;
    const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (v4) {
        const [a, b] = [Number(v4[1]), Number(v4[2])];
        if (v4.slice(1).some(part => Number(part) > 255)) return false;
        return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
    }
    return host.includes(':') && /^(f[cd][0-9a-f]{0,2}|fe[89ab][0-9a-f]?):/.test(host);
}
export const ADDRESS_INVALID = 'address-invalid';
/** Plain http written to another computer's address: nothing is sent without encryption but to this same one. */
export const ADDRESS_INSECURE = 'address-insecure';
export const DEFAULT_CORE_PORT = '10829';
/** The port the machine's Core listens on, as its pairing advertises it: from Core's own addresses (loopback, or https at an
 *  address of the machine's; a public name is a proxy's, not Core's). URL drops a scheme's own port. Null when none is
 *  advertised or the addresses disagree. */
export function listeningPort(urls) {
    const ports = new Set();
    for (const text of urls || []) {
        try {
            const url = new URL(text);
            if (isLoopbackHost(url.hostname) || url.protocol === 'https:' && !publicName(url.hostname)) ports.add(url.port || (url.protocol === 'https:' ? '443' : '80'));
        } catch { /* Not an address. */ }
    }
    return ports.size === 1 ? Number([...ports][0]) : null;
}
/** The address a person typed for a machine (`192.168.1.20`, `https://mac.example`, `nuc.local:8080`) as the one base it
 *  stands for, or null for none (the code's own addresses are used). A scheme or a port written is meant. Without them it is
 *  https, at Core's port when the address is the machine's own (`urls`: what its code or its pairing lists, which may say another
 *  one) and at 443 when it is a public name. http is this same computer's alone (ADDRESS_INSECURE). */
export function machineAddress(text, { urls = [] } = {}) {
    const raw = String(text ?? '').trim();
    if (!raw) return null;
    const scheme = raw.match(/^([a-z][a-z0-9+.-]*):\/\//i)?.[1]?.toLowerCase() ?? null;
    // A bare IPv6 address (`fd00::1`) has no brackets to write: it is wrapped in them (and cannot carry a port then).
    const bareV6 = !scheme && /^[0-9a-f:.]*:[0-9a-f:.]*:[0-9a-f:.]*$/i.test(raw);
    const written = scheme ? raw : 'https://' + (bareV6 ? '[' + raw + ']' : raw);
    const base = httpUrl(written);
    if (!base) throw pairingError(ADDRESS_INVALID);
    if (!secureBase(base)) throw pairingError(ADDRESS_INSECURE);
    const url = new URL(base);
    // URL drops :443 from https, so whether a port was written is read from the text.
    const portWritten = /^[^/?#]*:\d+$/.test(written.slice(written.indexOf('://') + 3).split(/[/?#]/, 1)[0].replace(/^\[[^\]]*\]/, ''));
    if (scheme || portWritten || publicName(url.hostname)) return base;
    url.port = String(listeningPort(urls) ?? DEFAULT_CORE_PORT);
    return httpUrl(url.href);
}
const PLAINTEXT = 'The pairing code reaches the machine only over unencrypted http, and pairing travels only over https (or within this same computer).';

// ----- the code -----
/** A pasted code's payload, checked for its shape only: whether the addresses it names can be used from here, and
 *  whether it is still valid, are for its readers to judge. The code may arrive wrapped over lines or inside the
 *  sentence it was sent in: the `SV1.` token is found either way.
 *
 *  Read as every reader of the protocol is (sidevoice-core#112): a field this version does not know is ignored, and
 *  an address it cannot use — one that is not http(s), or an entry of a shape it does not know — is left out rather than making the whole code unusable; what is left is for `decodePairingCode` to
 *  judge, through its own "no address" sentence when nothing is. `v` stays the one deliberate gate: a code of another
 *  version is a breaking change, said as such. What the code cannot be redeemed without (`fp`, `secret`, `exp`) still
 *  has to be there, in its shape: the fingerprint is what the machine is checked against. */
function readPairingCode(code) {
    const raw = String(code ?? ''), compact = raw.replace(/\s+/g, '');
    if (!compact) throw pairingError('No pairing code was given.', 'code-empty');
    const text = /^SV1\.[A-Za-z0-9_-]+$/.test(compact) ? compact : raw.match(/SV1\.[A-Za-z0-9_-]+/)?.[0];
    if (!text) throw pairingError('Not a Sidevoice pairing code: no SV1. code was found in it.', 'code-invalid');
    let payload;
    try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(base64ToBytes(text.slice(PAIRING_CODE_PREFIX.length)))); }
    catch { throw pairingError(DAMAGED, 'code-damaged'); }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw pairingError(DAMAGED, 'code-damaged');
    if (payload.v !== 1) throw pairingError('The pairing code is of another version of the pairing protocol.', 'code-version');
    const { fp, host, urls, secret, exp } = payload;
    if (typeof fp !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(fp) ||
        typeof secret !== 'string' || !/^[A-Za-z0-9_-]+$/.test(secret) || typeof exp !== 'number' || !Number.isFinite(exp))
        throw pairingError(DAMAGED, 'code-damaged');
    const urlList = (Array.isArray(urls) ? urls : []).map(httpUrl).filter(url => url !== null);
    return { fp, host: typeof host === 'string' ? host : null, urls: urlList, secret, exp };
}
const EXPIRED = 'The pairing code has expired (codes last 10 minutes).';
/** What a pasted code says, or why it cannot be used (a pairingError: its `code`, which the screen says, and a line for the log). */
export function decodePairingCode(code, now = Date.now(), { address = null } = {}) {
    const { fp, host, urls: urlList, secret, exp } = readPairingCode(code);
    if (!urlList.length && !address) throw pairingError('The pairing code gives no address for the machine.', 'code-no-address');
    // An address the secret may never travel to (`secureBase`) is left out. A code left with none cannot be used: one that
    // named only its machine's loopback gives no address. Every address kept is probed, up to MAX_PAIRING_URLS.
    const usableUrls = urlList.filter(url => secureBase(url)).slice(0, MAX_PAIRING_URLS);
    if (!usableUrls.length && !address) throw editableAddresses(urlList).length ? pairingError(PLAINTEXT, 'code-plaintext') : pairingError('The pairing code gives no address for the machine but its own loopback.', 'code-no-address');
    if (exp * 1000 <= now) throw pairingError(EXPIRED, 'code-expired');
    return { v: 1, fp, host: host || null, urls: usableUrls, secret, exp };
}
/** What a code says as it is pasted, before anything is sent anywhere: whose it is (`host`), until when (`exp`, in
 *  seconds), and whether it tells another device where its machine is (`reachable`: an https address other than loopback). Throws as `decodePairingCode` does for a code that
 *  cannot be used wherever its machine is. */
export function previewPairingCode(code, now = Date.now()) {
    const { host, urls, exp } = readPairingCode(code);
    if (exp * 1000 <= now) throw pairingError(EXPIRED, 'code-expired');
    return { host: host || null, exp, reachable: urls.map(url => new URL(url)).some(url => url.protocol === 'https:' && !isLoopbackHost(url.hostname)) };
}

// ----- the node's identity -----
/** The fingerprint of a SubjectPublicKeyInfo: base64url of its SHA-256, 43 characters. */
export async function fingerprintOf(spki, subtle) {
    return bytesToBase64url(new Uint8Array(await webCrypto(subtle).digest('SHA-256', spki)));
}
/** A nonce for one identity question: 32 random bytes, base64url. */
export function newNonce(random = bytes => globalThis.crypto.getRandomValues(bytes)) {
    return bytesToBase64url(random(new Uint8Array(32)));
}
/** Whether `signature` (P1363, base64url) is `publicKey`'s (SPKI, base64) over the name the node saw (`signedHost`, exactly as it
 *  sent it) and the nonce. Anything malformed is simply not a proof; a browser without WebCrypto is an error, because
 *  nothing can be. */
export async function verifyHostBoundSignature({ publicKey, nonce, signedHost, signature }, subtle) {
    const crypto = webCrypto(subtle);
    try {
        const key = await crypto.importKey('spki', base64ToBytes(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
        return await crypto.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, base64ToBytes(signature), utf8(IDENTITY_V2_PREFIX + signedHost + '\n' + nonce));
    } catch { return false; }
}
/** A host name as two of them are compared: lowercase, without the brackets of an IPv6 literal or one trailing dot. The port is no part of it. */
function normalizedHost(hostname) {
    return String(hostname ?? '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}
/** The host name `base` is asked under: a relative base (the page's own origin) is resolved against `origin`. Null when it cannot be. */
function requestedHost(base, origin) {
    try { return new URL(base + '/api/device/identity', origin || undefined).hostname; } catch { return null; }
}
/** Ask `base` to prove it is the node `expected` names. A pairing pins its `public_key`; a code only knows the
 *  fingerprint, so the key the answer offers must hash to it first. `{ok, publicKey}` or `{ok: false, reason}`:
 *  `unreachable` (no answer, or not one of ours), `impostor` (it answered, and is not that node: it did not prove the key, or the
 *  signature), `uncertified` (a public name whose certificate the system does not trust), `unencrypted` (it answered without
 *  encryption; nothing was asked of either) or `host-mismatch` (it is
 *  that node, but it signed another name than the one it was asked under: a proxy in between, or an address that relays it).
 *
 *  A node proves itself by its signature (`host_signature`) over the name it saw (`signed_host`) and the nonce, and by nothing
 *  else: an answer without both is not one of ours, whatever else it carries and at whatever address. The name it signed must
 *  be the one this request went to (`origin` resolves a relative `base`; the page's own by default), else it is
 *  `host-mismatch`, checked only once the signature holds. */
export async function proveIdentity(base, expected, { get = host().machines.fetch(expected.fp), subtle, nonce = newNonce(), timeoutMs = IDENTITY_TIMEOUT_MS, signal, origin = globalThis.location?.origin } = {}) {
    const crypto = webCrypto(subtle);
    let answer;
    // `why` says what went wrong, for the log alone (reach-log.js): nothing decides on it, and none of it carries a secret.
    try {
        const response = await patiently(get(base + '/api/device/identity?nonce=' + encodeURIComponent(nonce), { headers: { accept: 'application/json' }, cache: 'no-store', redirect: 'error', ...(signal ? { signal } : {}) }), timeoutMs);
        if (!response.ok) return { ok: false, reason: 'unreachable', why: 'http_status', status: response.status };
        try { answer = await response.json(); } catch { return { ok: false, reason: 'unreachable', why: 'bad_json' }; }
    } catch (error) {
        if (error?.code === 'machine_untrusted') return { ok: false, reason: 'impostor', why: 'untrusted' };
        if (error?.code === 'machine_uncertified') return { ok: false, reason: 'uncertified', why: 'uncertified' };
        if (error?.code === 'machine_unencrypted') return { ok: false, reason: 'unencrypted', why: 'unencrypted' };
        return { ok: false, reason: 'unreachable', ...(error?.message === 'timeout' ? { why: 'timeout' } : { why: 'fetch_failed', errorName: typeof error?.name === 'string' ? error.name : 'Error' }) };
    }
    if (!answer || typeof answer.public_key !== 'string' || typeof answer.signed_host !== 'string' || typeof answer.host_signature !== 'string') return { ok: false, reason: 'unreachable', why: 'missing_fields' };
    const signedHost = answer.signed_host;
    let publicKey = expected.public_key || null;
    if (!publicKey) {
        try { if (await fingerprintOf(base64ToBytes(answer.public_key), crypto) === expected.fp) publicKey = answer.public_key; }
        catch { /* not a key */ }
        if (!publicKey) return { ok: false, reason: 'impostor', why: 'fingerprint_mismatch' };
    }
    if (!await verifyHostBoundSignature({ publicKey, nonce, signedHost, signature: answer.host_signature }, crypto)) return { ok: false, reason: 'impostor', why: 'bad_signature' };
    // The node is who it says; whether it was asked under the name this request used is the last thing, and unknown is no.
    const asked = normalizedHost(requestedHost(base, origin));
    if (asked && normalizedHost(signedHost) === asked) return { ok: true, publicKey };
    return { ok: false, reason: 'host-mismatch', why: 'host_mismatch', signedHost: signedHost.slice(0, SIGNED_HOST_DISPLAY_MAX) };
}
/** Which name a race that proved no address found its node under: the first of `candidates` (in their order) whose proof is
 *  `host-mismatch` — a correctly signed answer under another name than the one asked, the most specific diagnosis there is —
 *  as `{signedHost, usedHost}` (what the node signed, and the host of the address asked, as `proveIdentity` compares them), else
 *  null. `proofs` maps each candidate's base to its proof, as `firstProven`'s `observe` hears them. */
export function hostMismatchOf(candidates, proofs, origin) {
    const candidate = candidates.find(each => proofs.get(each.base)?.reason === 'host-mismatch');
    if (!candidate) return null;
    return { signedHost: proofs.get(candidate.base).signedHost, usedHost: normalizedHost(requestedHost(candidate.base, origin)) || candidate.base };
}
/** What a race that proved no address met instead of the node, when something did answer: `untrusted` (it could not prove it is
 *  the node) or, failing that, `uncertified` (a public name without a valid certificate, the machine itself perhaps), or
 *  `unencrypted` (it answers only without encryption); null when nothing did. `proofs` as
 *  `hostMismatchOf` reads them. */
export function answeredInstead(proofs) {
    const met = new Set([...proofs.values()].map(proof => proof?.reason));
    return met.has('impostor') ? 'untrusted' : ['uncertified', 'unencrypted'].find(reason => met.has(reason)) ?? null;
}
/** Where a pairing (or a code) can be reached, in the contract's order: the target this page was pointed at when
 *  it is that node, the address that worked last (`last_url`), then each of its addresses. Each says how: `direct`. The page's own
 *  origin (a relative target) is marked `own` and the last good address `last`: `firstProven` prefers them over any other. `about` is the target's own `/api/rendezvous` answer, `null` if it gave none.
 *  An address a secret or a token may not go to (`secureBase`) is no candidate, wherever it came from. */
export function candidateBases(pairing, { target = '', about = null, origin = '' } = {}) {
    const list = [], seen = new Set();
    const add = (base, via, mark = {}) => {
        if (typeof base !== 'string') return;
        const key = /^https?:\/\//.test(base) ? base : origin + base;
        if (seen.has(key) || !secureBase(base, origin)) return;
        seen.add(key); list.push({ base, via, ...mark });
    };
    // A server of a kind this version does not know is that node when it says its fingerprint: it proves it all the same.
    if ((about?.kind === 'node' || about?.kind === 'unknown') && about.fingerprint && about.fingerprint === pairing.fp) add(target, 'direct', target === '' || (origin && target === origin) ? { own: true } : {});
    add(pairing.last_url, 'direct', { last: true });
    for (const url of pairing.urls || []) add(url, 'direct');
    return list;
}
/** 0 for an address on the machine's own network (loopback, a LAN, a .local name), 1 for any other: Tailscale's (100.64/10,
 *  fd7a:115c:a1e0::/48), a public one. */
function rankOf(candidate) {
    try {
        const hostname = new URL(candidate.base).hostname.replace(/^\[|\]$/g, '');
        const cgnat = /^100\.(\d{1,3})\./.exec(hostname);
        const tailscale = (cgnat && Number(cgnat[1]) >= 64 && Number(cgnat[1]) <= 127) || /^fd7a:115c:a1e0:/i.test(hostname);
        return privateHost(hostname) && !tailscale ? 0 : 1;
    } catch { return 1; }
}
/** The page's own origin first, then the last good address, then the rest by network rank and list order. */
function leadOf(candidate) { return candidate.own ? 0 : candidate.last ? 1 : 2; }
/** The address to use out of those that prove they are the node. All are asked at once, so a dead address costs nothing
 *  to a live one: the first to prove itself wins, unless a better one proves itself too within RACE_GRACE_MS of it. Better
 *  is: the page's own origin (`own`), the last good address (`last`, which wins the moment it proves, own origin aside),
 *  then a LAN address over the others, then the list's order. The requests that lost are aborted (unless `deps.abort` is false: a caller sharing
 *  `started` with another). `started` lets a caller begin some of them before the list is complete; `deps.aborts` is shared the same way, so that the
 *  last race aborts the losers of the early one too. */
export function firstProven(candidates, expected, deps = {}, started = new Map()) {
    const aborts = deps.aborts ?? new Map();
    const ask = candidate => {
        if (!started.has(candidate.base)) {
            const controller = typeof AbortController === 'function' ? new AbortController() : null;
            aborts.set(candidate.base, controller);
            started.set(candidate.base, proveIdentity(candidate.base, expected, { ...deps, signal: controller?.signal }).catch(error => ({ ok: false, reason: 'error', error })));
        }
        return started.get(candidate.base);
    };
    const entries = candidates.map((candidate, index) => ({ candidate, index, lead: leadOf(candidate), rank: rankOf(candidate), proof: null }));
    const before = (a, b) => a.lead - b.lead || a.rank - b.rank || a.index - b.index;
    return new Promise(resolve => {
        let timer = null, finished = false;
        const finish = value => {
            finished = true; clearTimeout(timer);
            if (deps.abort !== false) for (const entry of entries) if (!entry.proof) aborts.get(entry.candidate.base)?.abort();
            resolve(value);
        };
        const winners = () => entries.filter(entry => entry.proof?.ok).sort(before);
        const decide = () => {
            if (finished) return;
            const best = winners()[0];
            if (best) {
                // The last good address is not made to wait for anything but the page's own origin.
                const waiting = entries.some(entry => !entry.proof && before(entry, best) < 0 && (best.lead !== 1 || entry.lead === 0));
                if (!waiting) return finish({ ...best.candidate, publicKey: best.proof.publicKey });
                timer ??= setTimeout(() => finish(pick()), deps.graceMs ?? RACE_GRACE_MS);
                return;
            }
            if (entries.every(entry => entry.proof)) {
                // A browser that cannot check a signature at all says so, instead of blaming the machine.
                const failure = entries.map(entry => entry.proof.error).find(error => error) || null;
                finish(failure?.code === 'no-webcrypto' ? Promise.reject(failure) : null);
            }
        };
        const pick = () => {
            const best = winners()[0];
            return { ...best.candidate, publicKey: best.proof.publicKey };
        };
        if (!entries.length) return finish(null);
        for (const entry of entries) ask(entry.candidate).then(proof => {
            entry.proof = proof;
            if (finished) return;
            // A caller that wants to say why an address failed is told, as each answers (`observe`): it changes nothing.
            try { deps.observe?.(entry.candidate, proof); } catch { /* a log never decides */ }
            decide();
        });
    });
}

// ----- redeeming a code -----
/** Pair this device with the node a code names, at the address the person typed if any: find an address that proves it is that node, hand it the
 *  one-time secret there and nowhere else, and keep the token only if the key it returns is the code's. */
export async function redeemPairingCode(code, { name = '', address = '', target = '', about = null, origin = '', get, subtle, now = Date.now(), observe } = {}) {
    // The address the person typed (`machineAddress`) is trusted no more than the code's own: the machine there proves it is the
    // code's before the secret goes. Every address the code lists is raced with it.
    const typed = machineAddress(address, { urls: address ? readPairingCode(code).urls : [] });
    const decoded = decodePairingCode(code, now, { address: typed });
    const urls = [...new Set([...(typed ? [typed] : []), ...decoded.urls])].slice(0, MAX_PAIRING_URLS);
    const payload = { ...decoded, urls };
    get ??= host().machines.fetch(payload.fp);
    const crypto = webCrypto(subtle);
    // Besides the caller's own `observe`, each address's proof is kept, to say by itself when no address proved what was met instead.
    const proofs = new Map();
    const watch = (candidate, proof) => {
        proofs.set(candidate.base, proof);
        observe?.(candidate, proof);
    };
    const candidates = candidateBases(payload, { target, about, origin });
    const place = await firstProven(candidates, { fp: payload.fp }, { get, subtle: crypto, observe: watch, origin });
    const called = payload.host ? '"' + payload.host + '"' : 'the machine';
    if (!place) {
        // A correctly signed answer under the wrong name is the most specific diagnosis there is, whatever the other addresses did.
        const mismatch = hostMismatchOf(candidates, proofs, origin);
        if (mismatch) throw hostMismatchError(mismatch);
        const instead = answeredInstead(proofs);
        if (instead) throw insteadError(instead);
        throw pairingError('Could not reach ' + called + ' at any of its addresses.', 'unreachable');
    }
    let response, answer = null;
    try {
        // Never redirected: a 307 would hand the secret, in the body, to wherever it pointed.
        response = await get(place.base + '/api/device/pair', { method: 'POST', headers: { 'Content-Type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ secret: payload.secret, name: clampDeviceName(name || '') || clampDeviceName(host().identity.deviceName()) }), cache: 'no-store', redirect: 'error' });
    } catch { throw pairingError('Could not reach ' + called + ' to redeem the code.', 'unreachable'); }
    try { answer = await response.json(); } catch { /* no body */ }
    if (response.status === 403 && answer?.error === 'device.secret_used') throw pairingError(answer.detail || 'The code was already used.', 'code-used');
    if (response.status === 403) throw pairingError(answer?.detail || 'The machine refused the code: it was used, or it expired.', 'code-spent');
    const node = answer?.node;
    if (!response.ok || typeof answer?.token !== 'string' || typeof answer?.device_id !== 'string' || typeof node?.public_key !== 'string')
        throw pairingError(answer?.detail || 'The machine did not accept the pairing.', 'pair-refused');
    let fp = null;
    try { fp = await fingerprintOf(base64ToBytes(node.public_key), crypto); } catch { /* not a key */ }
    if (fp !== payload.fp) throw pairingError('The machine that answered is not the code\'s: nothing was kept.', 'identity-mismatch');
    // What is kept is all of the machine's addresses: the one typed, then the code's.
    return {
        pairing: { fp, public_key: node.public_key, host: node.host || payload.host, urls, ...(/^https?:\/\//.test(place.base) ? { last_url: place.base } : {}),
            device_id: answer.device_id, token: answer.token, paired_at: Math.floor(now / 1000) },
        base: place,
    };
}
// ----- the pairing book: what is done to the machines this device is paired with (where they are kept: host/browser-storage.ts, or the app) -----
/** The desktop's verified local pairing wins over a stale code pairing with the same fingerprint, and comes first. */
export function projectPairings(stored, localPairing) {
    const fp = localPairing?.local ? localPairing.fp : null;
    const remote = (stored?.list || []).filter(p => !p.local && p.fp !== fp);
    return { list: localPairing?.local ? [localPairing, ...remote] : remote };
}
/** A new pairing replaces any older one with the same node. */
export function withPairing(pairings, pairing) {
    return { list: [pairing, ...pairings.list.filter(p => p.fp !== pairing.fp)] };
}
export function withoutPairing(pairings, fp) {
    return { list: pairings.list.filter(p => p.fp !== fp) };
}
/** The node said this token is no longer one of its devices: kept, saying so, until the person pairs again or forgets it. */
export function revokedPairing(pairings, fp) {
    return { ...pairings, list: pairings.list.map(p => p.fp === fp ? { ...p, revoked: true } : p) };
}
/** What this device kept, without the addresses nothing is sent to any more (`secureBase`). A pairing left with none is one to
 *  make again, and says so as a removed one does (the machine removed the devices paired that way); see `reachableRevokes`. */
export function withoutPlainAddresses(list) {
    return (list || []).map(p => {
        const urls = (p.urls || []).filter(url => secureBase(url));
        const { last_url, insecure: _, ...rest } = p;
        return { ...rest, urls, ...(last_url && urls.includes(last_url) ? { last_url } : {}), ...(!urls.length && p.urls?.length ? { revoked: true } : {}) };
    });
}
/** The pending removals there is still an address to tell the machine at. */
export function reachableRevokes(list) {
    return withoutPlainAddresses(list).filter(p => p.urls.length);
}
/** A pairing as the interface may see it: everything but the token. */
export function pairingSummary(p) {
    return { fp: p.fp, host: p.host || null, urls: p.urls || [], device_id: p.device_id,
        paired_at: typeof p.paired_at === 'number' ? p.paired_at : null, revoked: !!p.revoked, local: !!p.local,
        ...(p.local ? {} : { address_count: new Set(p.urls || []).size }),
        // What the person edits (the machine's page): every stored address but a plain loopback one, and the one that answered last.
        ...(p.local ? {} : { addresses: editableAddresses(p.urls), ...(p.last_url ? { last_url: p.last_url } : {}) }) };
}
/** The address that answered last, kept on the pairing so a reconnection asks it first. The book itself when nothing changes. */
export function withLastUrl(pairings, fp, url) {
    if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return pairings;
    const target = pairings.list.find(p => p.fp === fp);
    if (!target || target.local || target.last_url === url) return pairings;
    // An address no longer listed (removed while it was being located) is not remembered.
    if (!(target.urls || []).includes(url)) return pairings;
    return { ...pairings, list: pairings.list.map(p => p === target ? { ...p, last_url: url } : p) };
}

// ----- a machine's addresses, edited by the person (web#592): this app owns the list, nothing is asked of the machine -----
/** The address is already in the machine's list. */
export const ADDRESS_DUPLICATE = 'address-duplicate';
/** The list is at MAX_PAIRING_URLS: what the desktop and mobile stores accept. */
export const ADDRESS_FULL = 'address-full';
/** It is the last address the person can see: without one the machine could not be reached. */
export const ADDRESS_LAST = 'address-last';
/** Nothing at the address answered as this machine: it is refused, and nothing is kept that did not prove itself. */
export const ADDRESS_NOT_THIS_MACHINE = 'address-not-this-machine';
/** A plain http loopback address is the machine's view of itself, not somewhere to reach it from another device. */
export const ADDRESS_LOOPBACK = 'address-loopback';
/** The address is longer than the desktop's store keeps (MAX_URL_LENGTH). */
export const ADDRESS_TOO_LONG = 'address-too-long';
/** The longest address the desktop's pairing store accepts (pairings.rs). */
export const MAX_URL_LENGTH = 2048;
/** The machine's own view of itself, as its core lists it: loopback over plain http. Over https it is an address like any other: the
 *  end of a tunnel to the machine, which proves its key there. */
function ownLoopback(url) {
    const { protocol, hostname } = new URL(url);
    return protocol === 'http:' && isLoopbackHost(hostname);
}
/** The addresses a person edits: those stored, minus the machine's own view of itself (`ownLoopback`), not one to reach it by. */
export function editableAddresses(urls) {
    return (urls || []).filter(url => { try { return !ownLoopback(url); } catch { return false; } });
}
/** The base a typed address stands for (`machineAddress`), once the machine answers there *as this pairing's machine* (identity
 *  proof: no token goes anywhere before that). `replacing` is the address this one stands in for.
 *  Throws the pairing errors of `machineAddress`, ADDRESS_DUPLICATE, ADDRESS_FULL and, when nothing proved itself, `host-mismatch`
 *  (it is the machine, behind a proxy that does not pass the name on: `signedHost` and `usedHost`, as `redeemPairingCode` says
 *  them), `machine-untrusted`, `machine-uncertified`, `machine-unencrypted` or ADDRESS_NOT_THIS_MACHINE. Nothing is ever kept unproven. */
export async function proveNewAddress(pairing, text, { origin = '', replacing = null, get, subtle } = {}) {
    if (String(text).length > MAX_URL_LENGTH) throw pairingError(ADDRESS_TOO_LONG);
    const base = machineAddress(text, { urls: pairing.urls });
    if (!base) throw pairingError(ADDRESS_INVALID);
    if (base.length > MAX_URL_LENGTH) throw pairingError(ADDRESS_TOO_LONG);
    if (ownLoopback(base)) throw pairingError(ADDRESS_LOOPBACK);
    const others = (pairing.urls || []).filter(url => url !== replacing);
    if (others.includes(base)) throw pairingError(ADDRESS_DUPLICATE);
    if (others.length + 1 > MAX_PAIRING_URLS) throw pairingError(ADDRESS_FULL);
    const proofs = new Map();
    const candidates = candidateBases({ fp: pairing.fp, urls: [base] }, { origin });
    const place = await firstProven(candidates, pairing, { ...(get ? { get } : {}), subtle: webCrypto(subtle), origin, observe: (candidate, proof) => proofs.set(candidate.base, proof) });
    if (place) return { url: place.base };
    // The most specific diagnosis there is: it is the machine, under another name than the one asked.
    const mismatch = hostMismatchOf(candidates, proofs, origin);
    if (mismatch) throw hostMismatchError(mismatch);
    const instead = answeredInstead(proofs);
    if (instead) throw insteadError(instead);
    throw pairingError('Nothing at this address answered as this machine.', ADDRESS_NOT_THIS_MACHINE);
}
/** The error of what answered instead of the machine (`answeredInstead`). */
function insteadError(instead) {
    return instead === 'untrusted' ? pairingError('What answered could not prove it is the machine: nothing was sent to it.', 'machine-untrusted')
        : instead === 'uncertified' ? pairingError('The public name has no valid certificate: nothing was sent to it.', 'machine-uncertified')
        : pairingError('What answered did so without encryption: nothing was sent to it.', 'machine-unencrypted');
}
/** The error of an address the machine answered at under another name than the one asked (`hostMismatchOf`'s names), as `redeemPairingCode` throws it. */
function hostMismatchError({ signedHost, usedHost }) {
    return Object.assign(pairingError('The machine answered, but under the name "' + signedHost + '" and not the one this address asked for ("' + usedHost +
        '"): a reverse proxy in front of it probably does not pass on the original Host header.', 'host-mismatch'), { signedHost, usedHost });
}
/** The machine's addresses replaced by `urls` (at most MAX_PAIRING_URLS). The last good address goes when it is no longer listed. */
export function withAddressList(pairings, fp, { urls }) {
    const target = pairings.list.find(p => p.fp === fp);
    if (!target || target.local || target.revoked) return pairings;
    const kept = [...new Set(urls)].slice(0, MAX_PAIRING_URLS);
    const { last_url, ...rest } = target;
    return { ...pairings, list: pairings.list.map(p => p !== target ? p : { ...rest, urls: kept, ...(last_url && kept.includes(last_url) ? { last_url } : {}) }) };
}
/** `url` taken out of the machine's list; refused (ADDRESS_LAST) when the person would be left with none. */
export function withoutAddress(pairings, fp, url) {
    const target = pairings.list.find(p => p.fp === fp);
    if (!target || target.local || target.revoked) return pairings;
    const urls = (target.urls || []).filter(each => each !== url);
    if (urls.length !== (target.urls || []).length && !editableAddresses(urls).length) throw pairingError(ADDRESS_LAST);
    return withAddressList(pairings, fp, { urls });
}
/** `url` put back where a removal took it from (Undo): the stored entry as it was — its place in the list (`index`, among the stored
 *  addresses) and, when it was the one that answered last (`last`), that mark if no other has taken it since. It is not asked of the machine
 *  again: it proved itself when it was kept. The book itself when it is listed already; ADDRESS_FULL when the list has filled meanwhile. */
export function withRestoredAddress(pairings, fp, { url, index = -1, last = false }) {
    const target = pairings.list.find(p => p.fp === fp);
    if (!target || target.local || target.revoked || (target.urls || []).includes(url)) return pairings;
    const urls = [...(target.urls || [])];
    if (urls.length + 1 > MAX_PAIRING_URLS) throw pairingError(ADDRESS_FULL);
    urls.splice(index >= 0 ? Math.min(index, urls.length) : urls.length, 0, url);
    return { ...pairings, list: pairings.list.map(p => p !== target ? p : { ...p, urls, ...(last && !p.last_url ? { last_url: url } : {}) }) };
}
