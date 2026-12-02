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
 * And Float + depth's own (V3c, operator 2026-12-02: leaning to float-depth, not sure against today's), each float-depth and one
 * thing more, to pick a combination:
 *   float-depth-classic-transcript — float-depth with today's transcript window (its warm card, corner, edge, shadow, place);
 *   float-depth-tinted — float-depth with float-tinted's wash on the canvas round the stage (the sunk planes stay plain);
 *   float-depth-glow   — float-depth with float-glow's stage card and halo, the halo kept inside depth's gutter;
 *   float-depth-stage  — float-depth with the stage call bar (lib/callbar.ts "stage") as its own, while the call bar's switch
 *                        is on today's (`SHELL_CALLBAR`).
 * The app follows `shell` under `sidevoice.variants` live (lib/variants.ts); the catalogue's toolbar ("Shell") and the
 * playground's panel set the same attribute. Deleted with whichever options lose. */

export const SHELLS = ["current", "canvas", "panes", "float", "float-tinted", "float-glow", "float-depth",
  "float-depth-classic-transcript", "float-depth-tinted", "float-depth-glow", "float-depth-stage"] as const;
export type Shell = (typeof SHELLS)[number];

/** The call bar a composition brings with it (float-depth-stage: V7's stage foot), worn while the call bar's own switch is on
 *  today's; a call bar chosen there wins. Read by the one that puts the call bar on the page (lib/callbar.ts, `callbarFor`). */
export const SHELL_CALLBAR: Partial<Record<Shell, "stage">> = { "float-depth-stage": "stage" };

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
