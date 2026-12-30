/** What a pairing code says, once decoded and checked. */
export interface PairingCodePayload {
  v: 1;
  fp: string;
  host: string | null;
  urls: string[];
  secret: string;
  exp: number;
}
/** One pairing as this device keeps it once its code is redeemed (sidevoice-core `server/devices.py`). */
export interface Pairing {
  fp: string;
  public_key: string;
  host: string | null;
  /** All of the machine's addresses, at most MAX_PAIRING_URLS. */
  urls: string[];
  /** The address that answered last: a reconnection asks it first. */
  last_url?: string;
  device_id: string;
  token: string;
  /** Seconds since the epoch. */
  paired_at: number;
  /** The node said the token is no longer one of its devices. */
  revoked?: boolean;
  /** Projected from the desktop bridge; the credential is app-owned and must never be persisted in page storage. */
  local?: true;
}
/** A pairing as the interface may see it: no token. */
export type PairingSummary = Omit<Pairing, "token" | "public_key" | "paired_at" | "revoked"> & { paired_at: number | null; revoked: boolean; local?: boolean;
  /** Renamed on this device: `host` is the person's name for it, `machine_host` the machine's own. */
  alias?: boolean; machine_host?: string | null;
  /** A remote machine's addresses as the person edits them (no plain loopback) and the one that answered last. */
  addresses?: string[]; last_url?: string;
  /** How many addresses are stored (loopback included): what the cap counts. */
  address_count?: number };
export interface Pairings {
  list: Pairing[];
}
export interface CandidateBase {
  base: string;
  via: "direct";
  /** The page's own origin: preferred over every other address. */
  own?: true;
  /** The address that worked last: wins as soon as it proves itself. */
  last?: true;
}
/** What the target's `GET /api/rendezvous` said it is. */
export interface TargetAbout {
  /** `unknown`: a kind this version does not know yet (rendezvous.js `describeTarget`). */
  kind: "node" | "unknown";
  fingerprint?: string | null;
}
export interface IdentityDeps {
  /** What asks; the host's own way to the machine (`host().machines`) by default. */
  get?: typeof fetch;
  subtle?: SubtleCrypto;
  nonce?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** The page's own origin, which a relative base (the page's own address) is resolved against to know the host name asked;
   *  the page's by default. Without one a relative base cannot be told, and a node that signs the name it saw is `host-mismatch`. */
  origin?: string;
  /** `false`: do not abort the requests that lost (a caller sharing them with another `firstProven`). */
  abort?: boolean;
  /** How long a better-ranked address may still prove itself after the first one did (RACE_GRACE_MS). */
  graceMs?: number;
  /** Told each candidate's outcome, in order, as `firstProven` reaches it (for the log; changes nothing). */
  observe?: (candidate: CandidateBase, proof: IdentityProof) => void;
}
export type IdentityWhy = "fetch_failed" | "timeout" | "http_status" | "bad_json" | "missing_fields" | "fingerprint_mismatch" | "bad_signature" | "host_mismatch" | "untrusted" | "uncertified" | "unencrypted";
export type IdentityProof = { ok: true; publicKey: string }
  | { ok: false; reason: "unreachable" | "impostor" | "uncertified" | "unencrypted" | "error"; why?: IdentityWhy; status?: number; errorName?: string }
  /** The node proved itself, but signed another host name than the one the request went to (a proxy that does not pass the
   *  original Host on, or an address that relays it): `signedHost` is the name it saw, cut to a length fit to show. */
  | { ok: false; reason: "host-mismatch"; why: "host_mismatch"; signedHost: string };

export const PAIRING_CODE_PREFIX: string;
export const IDENTITY_V2_PREFIX: string;
export const VERIFIED_FOR_MS: number;
export const IDENTITY_TIMEOUT_MS: number;
export const RACE_GRACE_MS: number;
export const MAX_PAIRING_URLS: number;
export const DEFAULT_CORE_PORT: string;
export const NO_WEBCRYPTO: string;

/** Whether a pairing secret or a device token may be sent to `base`: https anywhere, plain http only to loopback. */
export function secureBase(base: string, origin?: string): boolean;
/** Whether `hostname` is a public name: a server in front of the machine, which reads what passes. */
export function publicName(hostname: string): boolean;
export function privateHost(hostname: string): boolean;
export function listeningPort(urls: string[] | undefined): number | null;
export function bytesToBase64url(input: Uint8Array | ArrayBuffer): string;
export function base64ToBytes(text: string): Uint8Array;
export function utf8(text: string): Uint8Array;
export function pairingError(message: string, code?: string): Error & { pairing: true; code: string };
/** What a `host-mismatch` pairing error carries (`redeemPairingCode`): the name the machine signed, and the host name of the address used. */
export type HostMismatchError = Error & { pairing: true; code: "host-mismatch"; signedHost: string; usedHost: string };
export const ADDRESS_INVALID: "address-invalid";
export const ADDRESS_INSECURE: "address-insecure";
/** A typed address as a base (device-pairing.js): https, at the machine's port when the address is its own. `urls`: what its code or pairing lists. */
export function machineAddress(text: string, options?: { urls?: string[] }): string | null;
export function decodePairingCode(code: string, now?: number, options?: { address?: string | null }): PairingCodePayload;
/** What a code says as it is pasted (device-pairing.js): whose, until when, and whether another device can tell where its
 *  machine is. */
export interface PairingCodePreview {
  host: string | null;
  /** Seconds since the epoch. */
  exp: number;
  reachable: boolean;
}
export function previewPairingCode(code: string, now?: number): PairingCodePreview;
export function fingerprintOf(spki: Uint8Array | ArrayBuffer, subtle?: SubtleCrypto): Promise<string>;
export function newNonce(random?: (bytes: Uint8Array) => Uint8Array): string;
/** Whether `signature` is the node's over "sidevoice-node-identity-v2\n" + signedHost + "\n" + nonce (`signedHost` exactly as the node sent it). */
export function verifyHostBoundSignature(proof: { publicKey: string; nonce: string; signedHost: string; signature: string }, subtle?: SubtleCrypto): Promise<boolean>;
export function proveIdentity(base: string, expected: { fp: string; public_key?: string | null }, deps?: IdentityDeps):
  Promise<IdentityProof>;
/** The names of the first address (in `candidates`' order) whose proof was `host-mismatch`: what the node signed and the host name of the
 *  address asked; null when none was. `proofs` maps each candidate's base to its proof (as `observe` hears them). */
export function hostMismatchOf(candidates: CandidateBase[], proofs: Map<string, IdentityProof>, origin?: string): { signedHost: string; usedHost: string } | null;
/** What answered instead of the node in a race that proved no address, or null. */
export function answeredInstead(proofs: Map<string, IdentityProof>): "untrusted" | "uncertified" | "unencrypted" | null;
export function candidateBases(pairing: { fp: string; urls: string[]; last_url?: string },
  context?: { target?: string; about?: TargetAbout | null; origin?: string }): CandidateBase[];
export function firstProven(candidates: CandidateBase[], expected: { fp: string; public_key?: string | null }, deps?: IdentityDeps,
  started?: Map<string, Promise<unknown>>): Promise<(CandidateBase & { publicKey: string }) | null>;
export function redeemPairingCode(code: string, options?: { name?: string; address?: string; target?: string; about?: TargetAbout | null; origin?: string;
  get?: typeof fetch; subtle?: SubtleCrypto; now?: number; observe?: IdentityDeps["observe"] }): Promise<{ pairing: Pairing; base: CandidateBase & { publicKey: string } }>;
export function projectPairings(stored: Pairings, localPairing: Pairing | null): Pairings;
export function withPairing(pairings: Pairings, pairing: Pairing): Pairings;
export function withoutPairing(pairings: Pairings, fp: string): Pairings;
export function withLastUrl(pairings: Pairings, fp: string, url: string): Pairings;
export function revokedPairing(pairings: Pairings, fp: string): Pairings;
/** What was kept, without the addresses nothing is sent to any more (plain http to another computer). */
export function withoutPlainAddresses<T extends { urls?: string[]; last_url?: string }>(list: T[] | undefined): T[];
export function reachableRevokes<T extends { urls?: string[]; last_url?: string }>(list: T[] | undefined): T[];
export function pairingSummary(pairing: Pairing): PairingSummary;
export const ADDRESS_DUPLICATE: string;
export const ADDRESS_FULL: string;
export const ADDRESS_LAST: string;
export const ADDRESS_NOT_THIS_MACHINE: string;
export const ADDRESS_LOOPBACK: string;
export const ADDRESS_TOO_LONG: string;
export const MAX_URL_LENGTH: number;
export function editableAddresses(urls: string[] | undefined): string[];
/** The address that proved itself: the one to keep. Rejects with a pairing error when none did (`host-mismatch`, a HostMismatchError, or ADDRESS_NOT_THIS_MACHINE). */
export function proveNewAddress(pairing: Pairing, text: string, options?: { origin?: string; replacing?: string | null;
  get?: typeof fetch; subtle?: SubtleCrypto }): Promise<{ url: string }>;
export function withAddressList(pairings: Pairings, fp: string, change: { urls: string[] }): Pairings;
export function withoutAddress(pairings: Pairings, fp: string, url: string): Pairings;
/** An address put back as a removal left it (`index` in the stored list; `last`: it answered last). */
export function withRestoredAddress(pairings: Pairings, fp: string, entry: { url: string; index?: number; last?: boolean }): Pairings;
