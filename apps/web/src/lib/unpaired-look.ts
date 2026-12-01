import { rootLook } from "./root-look";

/* The open unpaired decision (V11, operator 2026-12-01: "design it"). How the room says "This device is not paired with any
 * machine. Pair it to join." (session.reach.unpaired) where the call's space shows the call (a device with nothing to show
 * has the no-machine screen instead):
 *   current — today's, the default: the join's line over the call bar says it, as a standing note, with nothing to press;
 *   alert   — A: an inline warning Alert in the room's notices, with Pair a machine (the pairing dialog) and a ×;
 *   stage   — B: the call's stage itself becomes the state: Sidevoice's creature resting, the sentence, and a primary
 *             Pair a machine.
 * In A and B the join's line leaves it to them (in B it is still said there to assistive tech, as today). The page's root
 * carries it as `data-sv-unpaired` (lib/root-look.ts); the app follows `unpaired-look` under `sidevoice.variants`, the
 * catalogue's toolbar ("Unpaired") and the playground's panel set the same (features/pairing/Unpaired.tsx). Deleted with
 * whichever option loses. */

export const UNPAIRED_LOOKS = ["current", "alert", "stage"] as const;
export type UnpairedLook = (typeof UNPAIRED_LOOKS)[number];

const look = rootLook<UnpairedLook>("unpaired-look", "data-sv-unpaired", UNPAIRED_LOOKS);

export const UNPAIRED_LOOK_ATTRIBUTE = look.attribute;
export const applyUnpairedLook = look.apply;
export const startUnpairedLook = look.start;
export const useUnpairedLook = look.useLook;
export const UnpairedLookScope = look.Scope;
