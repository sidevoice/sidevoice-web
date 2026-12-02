import { rootLook } from "./root-look";

/* The open decision on where the microphone's level is shown while the person speaks (operator 2026-12-02, after the dock's
 * devices trigger, lib/dock-devices.ts: he likes A, the small caret, but cannot judge the level from still frames, and saw the
 * level twice). Today the level is drawn in two places at once while a turn is open: in the room's call bar (the 44px
 * devices button's five bars, or, in the trigger's options A–D, the accent disc behind the microphone's icon) AND in the
 * person's turn bubble on the stage (TurnPill: the microphone's glyph and five bars that follow the voice; the transcript's
 * open turn is the same pill). Each option below shows it in exactly one of them:
 *   current — today's, the default: no attribute. The bar's level as the trigger draws it (today's button: its five bars; A–D:
 *             the disc) and the turn bubble's bars following the voice too: the two at once.
 *   disc    — the disc behind the microphone's icon (S10's), whatever the trigger; the turn bubble's bars hold the brand
 *             mark's shape while the turn is open (still blinking while it is transcribed).
 *   bars    — five bars at the microphone's start, where today's button has them: today's button keeps them as it does;
 *             with A–D they are a quiet meter of their own in the pill, before the microphone. The turn bubble holds still.
 *   turn    — nothing in the bar (today's button and the carets show their chevron alone); the turn bubble's bars alone
 *             follow the voice, wherever it is drawn (the stage; the transcript's open turn).
 * Where motion is reduced each grows nothing and only brightens with the voice.
 * The page's root carries it as `data-sv-level-display` (lib/root-look.ts); the app follows `level-display` under
 * `sidevoice.variants` live, the catalogue's toolbar ("Level display") and the playground's panel set the same. The room's call
 * bar reads it as it draws (`useLevelDisplay`) and marks its microphone's pill with the option it draws (`data-level`), which the
 * CSS reads; TurnPill reads it to know whether its bars follow the voice. Deleted with whichever options lose. */

export const LEVEL_DISPLAYS = ["current", "disc", "bars", "turn"] as const;
export type LevelDisplay = (typeof LEVEL_DISPLAYS)[number];

const look = rootLook<LevelDisplay>("level-display", "data-sv-level-display", LEVEL_DISPLAYS);

export const LEVEL_DISPLAY_ATTRIBUTE = look.attribute;
export const applyLevelDisplay = look.apply;
export const startLevelDisplay = look.start;
export const LevelDisplayScope = look.Scope;

/** Where the level is shown: its LevelDisplayScope's option, else the page's root's. */
export const useLevelDisplay: () => LevelDisplay = look.useLook;

/** Whether the person's turn bubble (TurnPill) follows the voice under `display`: today's and `turn`; under `disc` and `bars` the
 *  bar shows the level, and the bubble only says the turn is open. */
export const turnFollowsVoice = (display: LevelDisplay) => display === "current" || display === "turn";
