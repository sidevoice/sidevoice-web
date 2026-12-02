import { SHELLS, SHELL_CALLBAR, type Shell } from "./shell";
import { rootLook } from "./root-look";
import { onVariantsChange, variantValue } from "./variants";

/* The open call-bar decision (V7, operator 2026-12-01: the call's controls, better integrated): how the room's call bar is
 * drawn, as one look. "current" is today's and the default: no attribute, the bar as it always was. The others put
 * `data-sv-callbar` on the page's root, and call-view.css ("the call bar's options") draws the bar in that scope:
 *   dock  — one raised dock: the microphone's pair, captions and skip, the call, ⋮, in groups parted by hairlines, every
 *           button flat on the dock, the call the one filled control;
 *   pill  — a minimal floating pill: the same buttons hugging each other, no wells, the call a round button like the rest;
 *   stage — the stage card's foot: the bar is the bottom band of the stage's card (its edge, corner and lift, as the room's
 *           composition draws the tile: lib/shell.ts), its buttons flat on it.
 * And the squarer ones (V7b, operator 2026-12-02: less rounded buttons, a different presence, the pill to match), every button a
 * rounded square instead of a disc:
 *   dock-square — the dock with 8px-cornered buttons in a straight-ended tray (its corner the buttons' plus its padding);
 *   tiles       — labelled tiles: each control a 64px tile, its icon over a short word (toolbar.label.*), in a raised tray;
 *                 square icon-only tiles where the bar is narrower than 580px (a phone, a narrow call column);
 *   segmented   — one squared bar, the controls joined segments parted by hairlines, no gaps, no wells;
 *   outline     — no tray: each control its own hairline-outlined square on the bar, the call a soft tint of its colour;
 *   block       — the boldest: one solid ink bar (the brand's deepest berenjena), light icons on it, the call a wide squared
 *                 block saying Join / Leave beside its handset.
 * The person's turn pill (TurnPill, on the stage and in the transcript) follows the squarer ones: its corner a squarer one of its
 * bar's family, so the two read as one shape language. Today's four keep the round pill.
 * In every option the microphone, the captions and the call trade their icons by a crossfade (the call's turning a little),
 * never a swap. The floating card keeps today's bar (its own composition). A room composition can bring a bar of its own
 * (lib/shell.ts SHELL_CALLBAR: float-depth-stage, the stage), worn while this switch is on today's. The app follows `callbar` under
 * `sidevoice.variants` live (lib/variants.ts); the catalogue's toolbar ("Call bar") and the playground's panel set the same
 * attribute. Deleted with whichever options lose. */

export const CALLBARS = ["current", "dock", "pill", "stage", "dock-square", "tiles", "segmented", "outline", "block"] as const;
export type Callbar = (typeof CALLBARS)[number];
export const CALLBAR_ATTRIBUTE = "data-sv-callbar";

/** Puts `look` on `element` (the page's root, or a frame that shows one option); today's takes the attribute away. */
export function applyCallbar(element: HTMLElement, look: Callbar) {
  if (look === "current") element.removeAttribute(CALLBAR_ATTRIBUTE);
  else element.setAttribute(CALLBAR_ATTRIBUTE, look);
}

/** The look the bar wears: `look`, the switch's, unless it is today's and the room's composition `shell` brings one. */
export function callbarFor(look: Callbar, shell: Shell): Callbar {
  return look === "current" ? SHELL_CALLBAR[shell] ?? look : look;
}

/** At start: the stored variant's look on the page's root (or the composition's, the variant left on today's: `callbarFor`), kept
 *  in step as either changes; returns what stops that. */
export function startCallbar(root: HTMLElement = document.documentElement) {
  const apply = () => applyCallbar(root, callbarFor(variantValue("callbar", CALLBARS), variantValue("shell", SHELLS)));
  apply();
  return onVariantsChange(apply);
}

/* The look as a component reads it where it draws (lib/root-look.ts): the root's attribute, which `startCallbar` alone writes
 * (the composition's bar included), or a `CallbarScope` round a catalogue frame. Only the reading side: the open decision on the
 * dock's devices trigger draws in the dock alone (lib/dock-devices.ts). */
const read = rootLook<Callbar>("callbar", CALLBAR_ATTRIBUTE, CALLBARS);
/** The bar's look where this draws: its CallbarScope's, else the page's root's; today's for anything unknown. */
export const useCallbarLook = read.useLook;
/** Draws what it holds as `look`'s bar for the components that read it (a frame also puts `data-sv-callbar` on itself, for the CSS). */
export const CallbarScope = read.Scope;
