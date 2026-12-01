import { POPOVER_LOOKS, applyPopoverLook } from "@sidevoice/ui/primitives";
import { onVariantsChange, variantValue } from "./variants";

/* The open popover-branding decision (V5, night shift 2026-12-01; @sidevoice/ui/primitives Popover.tsx): every popover on its
 * raised surface alone (A, "plain", today) unless the variants store (lib/variants.ts) picks B, a 2px accent edge along its
 * top ("edge"), or C, a faint wash of the brand's soft partner at its top ("tint"): `popover-look` under `sidevoice.variants`,
 * followed live. The page's root carries it as `data-sv-popover`, which every popover reads; the catalogue's toolbar sets
 * the same attribute. Deleted with whichever look loses. */

/** At start: the stored variant's look on the page's root, kept in step as it changes; returns what stops that. */
export function startPopoverLook(root: HTMLElement = document.documentElement) {
  const apply = () => applyPopoverLook(root, variantValue("popover-look", POPOVER_LOOKS));
  apply();
  return onVariantsChange(apply);
}
