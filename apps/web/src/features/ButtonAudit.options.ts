/* The primary options under review (web#644), as the catalogue's boards draw them side by side: A, the default with no scope,
 * and B to F, the data-sv-primary scopes of ui/styles/tokens.css. Light only: in dark, C to F are A. Catalogue-only: nothing
 * in the app imports it. The toolbar's own list of them is .storybook/preview.tsx's. */

export type PrimaryScope = "ink" | "white" | "plum" | "mustard" | "petrol";

export interface PrimaryOption {
  /** The data-sv-primary value; none for A. */
  scope?: PrimaryScope;
  name: string;
  /** The scope, and what it changes besides the primary's fill: D to F are flat and bring a tonal of their own. */
  note: string;
}

export const PRIMARY_OPTIONS: PrimaryOption[] = [
  { name: "A · berenjena", note: "default, no scope · gloss" },
  { scope: "ink", name: "B · ink", note: "data-sv-primary=\"ink\"" },
  { scope: "white", name: "C · white", note: "data-sv-primary=\"white\"" },
  { scope: "plum", name: "D · plum", note: "data-sv-primary=\"plum\" · flat · own tonal" },
  { scope: "mustard", name: "E · mustard", note: "data-sv-primary=\"mustard\" · flat · own tonal" },
  { scope: "petrol", name: "F · petrol", note: "data-sv-primary=\"petrol\" · flat · own tonal" },
];
