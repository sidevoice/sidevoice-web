import { onVariantsChange, variantValue } from "./variants";

/* The open brand-palette decision (V4, operator 2026-12-01; ui/styles/tokens.css data-sv-palette): which palette the page wears
 * and, under mustard, which ink its fill carries. Berenjena, with no attribute, is the default and what every page wears
 * until someone picks another. The app can A/B it later through the variants store (lib/variants.ts): `palette` and
 * `mustardText` under `sidevoice.variants`, followed live. The catalogue's toolbar sets the same attributes through
 * applyPalette. Light only: in dark, ui/styles/tokens.css draws berenjena whatever is set. Deleted with whichever options lose. */

/** Berenjena (today); each candidate with only its primary changed, or with the whole palette derived from it. */
export const PALETTES = ["berenjena", "mustard", "mustard-full", "petrol", "petrol-full"] as const;
export type Palette = (typeof PALETTES)[number];

/** The ink on mustard's fill: noche (today), umber, or the body text's ink. */
export const MUSTARD_TEXTS = ["noche", "umber", "ink"] as const;
export type MustardText = (typeof MUSTARD_TEXTS)[number];

/** Puts `palette` and `mustardText` on `element`; the defaults take their attribute away. */
export function applyPalette(element: HTMLElement, palette: Palette, mustardText: MustardText = "noche") {
  if (palette === "berenjena") element.removeAttribute("data-sv-palette");
  else element.setAttribute("data-sv-palette", palette);
  if (mustardText === "noche") element.removeAttribute("data-sv-mustard-text");
  else element.setAttribute("data-sv-mustard-text", mustardText);
}

/** At start: the stored variants' palette on the page's root, kept in step as they change; returns what stops that. */
export function startPalette(root: HTMLElement = document.documentElement) {
  const apply = () => applyPalette(root, variantValue("palette", PALETTES), variantValue("mustardText", MUSTARD_TEXTS));
  apply();
  return onVariantsChange(apply);
}
