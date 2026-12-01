import { ICON_LINES, ICON_SETS, applyIconSet } from "@sidevoice/ui/icons";
import { onVariantsChange, variantValue } from "./variants";

/* The open icon-set decision (V2, operator 2026-12-01; @sidevoice/ui/icons icon-sets.tsx): today's set (lucide and the
 * state-colours demo's hand-drawn marks, "current") unless the variants store (lib/variants.ts) picks a candidate: `icons`
 * ("phosphor", "hugeicons", "tabler") under `sidevoice.variants`, and `icon-line` ("room": the candidate at the room's line,
 * 2.2, instead of its own), followed live. The page's root carries them as `data-sv-icons` and `data-sv-icon-line`, which
 * every icon reads; the catalogue's toolbar sets the same attributes. Deleted with whichever options lose. */

/** At start: the stored variants' icon set on the page's root, kept in step as they change; returns what stops that. */
export function startIconSet(root: HTMLElement = document.documentElement) {
  const apply = () => applyIconSet(root, variantValue("icons", ICON_SETS), variantValue("icon-line", ICON_LINES));
  apply();
  return onVariantsChange(apply);
}
