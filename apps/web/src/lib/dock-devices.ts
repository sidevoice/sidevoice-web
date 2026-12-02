import { rootLook } from "./root-look";
import { useCallbarLook } from "./callbar";

/* The open decision on the dock's devices trigger (operator 2026-12-02: he likes the dock call bar, lib/callbar.ts, but the
 * button at the microphone's left that opens the microphone and speaker choice feels too big). Today it is 44px wide and, at
 * rest, shows the microphone's level as five 3px bars, which read as a "⋯" button; the chevron takes their place on hover,
 * on focus, while open and while muted. The options, every one drawn in the dock alone (the floating card and the other bars
 * keep today's):
 *   current   — today's, the default: no attribute.
 *   caret     — A: a small caret joined at the microphone's start, a split button: 24px wide (28px where the pointer is
 *               coarse), the bar's full height, its chevron always shown, a hairline between it and the microphone.
 *   badge     — B: a caret badge on the microphone: a 16px disc on the microphone's lower start corner, just inside its rim
 *               (inside the dock's padding), its own 24px (28px coarse) hit area reaching out from it, its own stop and name;
 *               the two read as one control.
 *   caret-end — C: A's caret at the microphone's end instead, the stop after the microphone's (as it is seen).
 *   menu      — D: no trigger by the microphone: ⋮ (More) holds "Microphone and speaker", which opens the same panel
 *               beside ⋮.
 * Without today's bars the level shows in the microphone's own button in every option: a soft disc of the accent behind its
 * icon that grows and brightens with the voice (call-view.css "the dock's devices trigger"). The panel, its choices and the
 * ways to open it (a rest of the pointer, a click, Enter, Space, ArrowUp) are the same in all of them.
 * The page's root carries it as `data-sv-dock-devices` (lib/root-look.ts); the app follows `dock-devices` under
 * `sidevoice.variants` live, the catalogue's toolbar ("Dock devices") and the playground's panel set the same. The call bar
 * reads it as it draws (`useDockDevices`), with the bar's own look, and marks its microphone's pill with the option it draws
 * (`data-devices`), which the CSS reads: what is drawn and how it looks are decided in one place. Deleted with whichever
 * options lose. */

export const DOCK_DEVICES = ["current", "caret", "badge", "caret-end", "menu"] as const;
export type DockDevices = (typeof DOCK_DEVICES)[number];

const look = rootLook<DockDevices>("dock-devices", "data-sv-dock-devices", DOCK_DEVICES);

export const DOCK_DEVICES_ATTRIBUTE = look.attribute;
export const applyDockDevices = look.apply;
export const startDockDevices = look.start;
export const DockDevicesScope = look.Scope;

/** The devices trigger the room's call bar draws: the switch's option where the bar is the dock, today's in every other bar. */
export function useDockDevices(): DockDevices {
  const bar = useCallbarLook();
  const option = look.useLook();
  return bar === "dock" ? option : "current";
}
