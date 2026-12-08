/* Design alternatives the operator compared on a live page (A/B, left/centre/right…) were kept in localStorage under
 * `sidevoice.variants` — `{ "<name>": "<value>" }` — set from outside the page by the playground preview's VARIANTS panel.
 * Every one of them is decided now and its choice is simply the code; what is left is forgetting a stored choice, so the key
 * does not linger (main.tsx). */

export const VARIANTS_KEY = "sidevoice.variants";

function read(): Record<string, unknown> {
  try { return JSON.parse(globalThis.localStorage?.getItem(VARIANTS_KEY) || "{}") ?? {}; } catch { return {}; }
}

/** Forgets the stored value of a variant that was decided: its choice is inert, and the key would only linger. */
export function forgetVariant(name: string) {
  try {
    const stored = read();
    if (!(name in stored)) return;
    delete stored[name];
    if (Object.keys(stored).length) globalThis.localStorage?.setItem(VARIANTS_KEY, JSON.stringify(stored));
    else globalThis.localStorage?.removeItem(VARIANTS_KEY);
  } catch { /* storage blocked: nothing was kept */ }
}
