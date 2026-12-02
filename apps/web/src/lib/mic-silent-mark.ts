import { onVariantsChange, variantValue } from "./variants";

/* The open decision on how the microphone's button is marked while the microphone gives no sound though the person has not
 * muted it (another app holds it; mic.silent). The room says it in the warning Alert at the top of its notices, with Choose
 * microphone (decided, operator 2026-12-02: V10 closed on that); the button marks it too, and the operator dislikes today's
 * thick warning ring there. Every option keeps the button's tooltip and description (the sentence), and draws on the room's
 * call bar alone, in every call bar option (lib/callbar.ts); the floating card keeps today's ring (it has no notices).
 *   ring — today's, the default: no attribute, a 2px warning ring round the button;
 *   none — no mark: the notice at the top says it;
 *   dot  — a small dot at the button's top end corner, in the status colours' amber (mostaza, its edge the warning's ink);
 *   tint — the microphone's icon in the warning's ink, no ring;
 *   dim  — the microphone's icon dimmed to the disabled ink, a small warning glyph at its foot (the button still works);
 *   edge — a thin 1.5px edge in the warning's ink on the button's own rim, instead of the ring.
 * The page's root carries it as `data-sv-mic-mark`, which features/call/call-view.css ("the silent microphone's mark") reads; the
 * app follows `mic-silent-mark` under `sidevoice.variants` live (lib/variants.ts), the catalogue's toolbar ("Mic silent mark")
 * and the playground's panel set the same attribute. Deleted with whichever options lose. */

export const MIC_SILENT_MARKS = ["ring", "none", "dot", "tint", "dim", "edge"] as const;
export type MicSilentMark = (typeof MIC_SILENT_MARKS)[number];
export const MIC_SILENT_MARK_ATTRIBUTE = "data-sv-mic-mark";

/** Puts `mark` on `element` (the page's root, or a frame that shows one option); today's ring takes the attribute away. */
export function applyMicSilentMark(element: HTMLElement, mark: MicSilentMark) {
  if (mark === MIC_SILENT_MARKS[0]) element.removeAttribute(MIC_SILENT_MARK_ATTRIBUTE);
  else element.setAttribute(MIC_SILENT_MARK_ATTRIBUTE, mark);
}

/** At start: the stored variant's mark on the page's root, kept in step as it changes; returns what stops that. */
export function startMicSilentMark(root: HTMLElement = document.documentElement) {
  const apply = () => applyMicSilentMark(root, variantValue("mic-silent-mark", MIC_SILENT_MARKS));
  apply();
  return onVariantsChange(apply);
}
