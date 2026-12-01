import { FIELD_ERROR_LOOKS, applyFieldErrorLook } from "@sidevoice/ui/primitives";
import { onVariantsChange, variantValue } from "./variants";

/* The open field-error decision (V8, operator 2026-12-01; @sidevoice/ui/primitives Field.tsx): a field's error as text
 * under its control (A, "text", today) unless the variants store (lib/variants.ts) picks B, a compact danger inline Alert
 * there, or C, A for an error without Details and B for one with them (V8b): `field-error-look` ("alert", "hybrid") under
 * `sidevoice.variants`, followed live. The page's root carries it as
 * `data-sv-field-error`, which every Field's error reads; the catalogue's toolbar sets the same attribute. Deleted with
 * whichever look loses. */

/** At start: the stored variant's look on the page's root, kept in step as it changes; returns what stops that. */
export function startFieldErrorLook(root: HTMLElement = document.documentElement) {
  const apply = () => applyFieldErrorLook(root, variantValue("field-error-look", FIELD_ERROR_LOOKS));
  apply();
  return onVariantsChange(apply);
}
