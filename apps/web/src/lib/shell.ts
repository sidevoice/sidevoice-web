import { onVariantsChange, variantValue } from "./variants";

/* The open room-composition decision (V3, operator 2026-12-01: the conversations, the stage and the transcript read as
 * panels cut out and pasted side by side): how the room's three columns meet, as one layout. "current" is today's and
 * the default: no attribute, every rule of the room falls back to what it always drew. The others put `data-sv-shell` on
 * the page's root, and the room's stylesheets read the tokens that scope sets (styles/app.css, "the room's composition"):
 *   canvas — one tinted canvas, every column an inset card on it (one 12px gutter, concentric corners, hairline + level 1);
 *   panes  — edge to edge, the columns meet at hairlines, nothing raised, the stage full bleed;
 *   float  — the side columns are the canvas itself, the stage alone floats over it as a raised card.
 * And Float's refinements (V3b, operator: Float "but something is missing"), each Float and one idea more, to compare beside it:
 *   float-tinted — the canvas a faint vertical wash of the palette (berenjena at the top, mustard at the foot);
 *   float-glow   — the stage card deeper (a layered lift, a brighter rim) with a halo in the agent's state colour;
 *   float-depth  — the side columns sunk a hair behind a hairline, the stage's corner larger and its gutter generous.
 * The app follows `shell` under `sidevoice.variants` live (lib/variants.ts); the catalogue's toolbar ("Shell") and the
 * playground's panel set the same attribute. Deleted with whichever options lose. */

export const SHELLS = ["current", "canvas", "panes", "float", "float-tinted", "float-glow", "float-depth"] as const;
export type Shell = (typeof SHELLS)[number];

/** Puts `shell` on `element`; today's takes the attribute away. A scope inside another (a catalogue frame) says "current"
 *  out loud instead (`data-sv-shell="current"`), which resets every token to today's. */
export function applyShell(element: HTMLElement, shell: Shell) {
  if (shell === "current") element.removeAttribute("data-sv-shell");
  else element.setAttribute("data-sv-shell", shell);
}

/** At start: the stored variant's composition on the page's root, kept in step as it changes; returns what stops that. */
export function startShell(root: HTMLElement = document.documentElement) {
  const apply = () => applyShell(root, variantValue("shell", SHELLS));
  apply();
  return onVariantsChange(apply);
}
