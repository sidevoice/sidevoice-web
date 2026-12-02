import { useSyncExternalStore } from "react";

/* Captions: what is said, shown on the call's stage (the balloons) and on the desktop app's floating card. On unless the
 * person turns them off, from the call's bar or the card (sidevoice-web#239); one choice for both, kept on this device.
 * The room and the card are pages of one origin, so the card hears a change through the storage event.
 *
 * With them on, whose words show (both speakers', only the agent's, only the person's own) and how large (small, medium,
 * large): kept on this device too, under their own key, both at today's (both, medium) until a person picks otherwise. Where a
 * person picks them is an open decision (lib/captions-look.ts, the captions choice: today nowhere). */

export const CAPTIONS_KEY = "sidevoice.captions";
export const CAPTIONS_OPTIONS_KEY = "sidevoice.captions-options";

export const CAPTIONS_WHO = ["both", "agent", "me"] as const;
export type CaptionsWho = (typeof CAPTIONS_WHO)[number];
export const CAPTIONS_SIZES = ["s", "m", "l"] as const;
export type CaptionsSize = (typeof CAPTIONS_SIZES)[number];

export interface CaptionsOptions { who: CaptionsWho; size: CaptionsSize }

export const DEFAULT_CAPTIONS_OPTIONS: CaptionsOptions = { who: "both", size: "m" };

/** How much each size scales the stage's caption type (StageVoice): medium is the stage's own. */
export const CAPTIONS_SIZE_SCALE: Record<CaptionsSize, number> = { s: 0.85, m: 1, l: 1.2 };

const listeners = new Set<() => void>();
const changed = () => { for (const listener of listeners) listener(); };

export function readCaptions(): boolean {
  try { return globalThis.localStorage?.getItem(CAPTIONS_KEY) !== "off"; } catch { return true; }
}

export function setCaptions(on: boolean) {
  try {
    if (on) globalThis.localStorage?.removeItem(CAPTIONS_KEY);
    else globalThis.localStorage?.setItem(CAPTIONS_KEY, "off");
  } catch { /* Kept for this page only. */ }
  changed();
}

/* The options as last read, by the stored text they were read from: the same object until that text changes, as
 * useSyncExternalStore asks. Kept for this page only when storage is blocked. */
let held: { raw: string | null; options: CaptionsOptions } = { raw: null, options: DEFAULT_CAPTIONS_OPTIONS };
let pageOnly: CaptionsOptions | null = null;

function parse(raw: string | null): CaptionsOptions {
  let stored: Partial<Record<keyof CaptionsOptions, unknown>> = {};
  try { stored = JSON.parse(raw || "{}") ?? {}; } catch { /* the defaults */ }
  return {
    who: CAPTIONS_WHO.includes(stored.who as CaptionsWho) ? stored.who as CaptionsWho : DEFAULT_CAPTIONS_OPTIONS.who,
    size: CAPTIONS_SIZES.includes(stored.size as CaptionsSize) ? stored.size as CaptionsSize : DEFAULT_CAPTIONS_OPTIONS.size,
  };
}

/** Whose words show and how large, as kept on this device (anything unknown, or nothing, is the default). */
export function readCaptionsOptions(): CaptionsOptions {
  if (pageOnly) return pageOnly;
  let raw: string | null = null;
  try { raw = globalThis.localStorage?.getItem(CAPTIONS_OPTIONS_KEY) ?? null; } catch { /* the defaults */ }
  if (raw !== held.raw) held = { raw, options: parse(raw) };
  return held.options;
}

/** Changes whose words show or their size; the defaults take the key away. */
export function setCaptionsOptions(patch: Partial<CaptionsOptions>) {
  const next = { ...readCaptionsOptions(), ...patch };
  const plain = next.who === DEFAULT_CAPTIONS_OPTIONS.who && next.size === DEFAULT_CAPTIONS_OPTIONS.size;
  try {
    if (plain) globalThis.localStorage?.removeItem(CAPTIONS_OPTIONS_KEY);
    else globalThis.localStorage?.setItem(CAPTIONS_OPTIONS_KEY, JSON.stringify(next));
    pageOnly = null;
  } catch { pageOnly = next; }
  changed();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const fromAnotherPage = (event: StorageEvent) => {
    if (event.key === null || event.key === CAPTIONS_KEY || event.key === CAPTIONS_OPTIONS_KEY) listener();
  };
  window.addEventListener("storage", fromAnotherPage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", fromAnotherPage); };
}

/** Whether captions show, following every change, here or in another page of this device. */
export function useCaptions(): boolean {
  return useSyncExternalStore(subscribe, readCaptions, () => true);
}

/** Whose words show and how large, following every change, here or in another page of this device. */
export function useCaptionsOptions(): CaptionsOptions {
  return useSyncExternalStore(subscribe, readCaptionsOptions, () => DEFAULT_CAPTIONS_OPTIONS);
}
