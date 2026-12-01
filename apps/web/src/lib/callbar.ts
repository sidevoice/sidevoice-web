import { onVariantsChange, variantValue } from "./variants";

/* The open call-bar decision (V7, operator 2026-12-01: the call's controls, better integrated): how the room's call bar is
 * drawn, as one look. "current" is today's and the default: no attribute, the bar as it always was. The others put
 * `data-sv-callbar` on the page's root, and call-view.css ("the call bar's options") draws the bar in that scope:
 *   dock  — one raised dock: the microphone's pair, captions and skip, the call, ⋮, in groups parted by hairlines, every
 *           button flat on the dock, the call the one filled control;
 *   pill  — a minimal floating pill: the same buttons hugging each other, no wells, the call a round button like the rest;
 *   stage — the stage card's foot: the bar is the bottom band of the stage's card (its edge, corner and lift, as the room's
 *           composition draws the tile: lib/shell.ts), its buttons flat on it.
 * In every option the microphone, the captions and the call trade their icons by a crossfade (the call's turning a little),
 * never a swap. The floating card keeps today's bar (its own composition). The app follows `callbar` under
 * `sidevoice.variants` live (lib/variants.ts); the catalogue's toolbar ("Call bar") and the playground's panel set the same
 * attribute. Deleted with whichever options lose. */

export const CALLBARS = ["current", "dock", "pill", "stage"] as const;
export type Callbar = (typeof CALLBARS)[number];
export const CALLBAR_ATTRIBUTE = "data-sv-callbar";

/** Puts `look` on `element` (the page's root, or a frame that shows one option); today's takes the attribute away. */
export function applyCallbar(element: HTMLElement, look: Callbar) {
  if (look === "current") element.removeAttribute(CALLBAR_ATTRIBUTE);
  else element.setAttribute(CALLBAR_ATTRIBUTE, look);
}

/** At start: the stored variant's look on the page's root, kept in step as it changes; returns what stops that. */
export function startCallbar(root: HTMLElement = document.documentElement) {
  const apply = () => applyCallbar(root, variantValue("callbar", CALLBARS));
  apply();
  return onVariantsChange(apply);
}
