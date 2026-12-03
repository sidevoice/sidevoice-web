/* Which way what opens from the floating card goes — its captions and the person's turn pill (the stage's voice text, docked), its
 * lists, the avatar's controls panel: below the card, unless the screen has no room for it there; only then above (operator,
 * 2026-12-03, decided, every format). Before, it opened toward the screen's middle (the half of the work area the card's middle
 * is in, the host's `place`), so a card resting a little below the middle had its captions jump above it.
 *
 * The room is the host's to measure (it knows the work area; the card's window does not): `room.below` and `room.above`, CSS
 * pixels from the card's resting box to the work area's bottom and top edges, as `room.left` and `room.right` are to its sides
 * (call-controls/host.ts). How much room the card needs is the card's (`openNeed`): the tallest of what opens there by itself. A
 * host that does not measure it yet (one that sends `room` without `below`, or no `room`) keeps the old rule: the half it is in. */
import type { CardFormat } from "../state/floating-card";
import type { CallControlsState } from "./host";

export type OpenSide = "down" | "up";

/** The room under (and over) the card the rule reads: the host's, absent where it cannot tell. */
type Room = CallControlsState["room"];
type Place = CallControlsState["place"];

/** Below when `room.below` holds `need`; else above — or below after all where the screen has even less room above (a screen too
 *  short for either side: the side with more). Without `room.below`, the old rule: below in the upper half, above in the lower. */
export function openSide(place: Place, room: Room, need: number): OpenSide {
  const below = room?.below;
  if (measured(below)) {
    if (below >= need) return "down";
    const above = room?.above;
    return measured(above) && above < below ? "down" : "up";
  }
  return (place?.vertical ?? "upper") === "upper" ? "down" : "up";
}

/** A length the host measured: a number, not NaN (no end to the room, Infinity, is a measure too). */
const measured = (value: number | undefined): value is number => typeof value === "number" && !Number.isNaN(value);

/** The room (CSS pixels) a format needs under its resting box for what opens there without being asked, so that opening below
 *  never makes the app move the window in, the card with it (sidevoice-desktop call_controls `window_at`):
 *   - the title card: its captions column, three lines of the reply's card or the person's pill, and the 8px gap;
 *   - the picture: its captions are inside its stage; what opens under it is the conversations list (260px at most) in its card;
 *     resized by the person, nothing (its list opens inside it, under its header);
 *   - the avatar: today's, the voice text's zone (112px, call-card.css --voice-zone) and the compact card under it; with the
 *     controls drawn on the creature (an option of lib/card-avatar.ts), the voice text's zone alone.
 *  A list opened by hand opens on the same side (one side per card: nothing jumps as it opens); taller than this, the app keeps it
 *  in the work area as before. */
export function openNeed(format: CardFormat, avatarOnCreature = false, pipResized = false): number {
  if (format === "card") return 128;
  if (format === "pip") return pipResized ? 0 : 280;
  return avatarOnCreature ? 120 : 224;
}
