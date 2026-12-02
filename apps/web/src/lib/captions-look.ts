import { rootLook } from "./root-look";

/* Two open decisions on the call's captions (operator 2026-12-02: options for his own captions and the agent's, and how a person
 * chooses them). Both draw differently, not only paint differently, so each is a root look (lib/root-look.ts): the page's root
 * carries the option, the app follows its variant under `sidevoice.variants` live, the catalogue's toolbar and the playground's
 * panel set the same, and a Scope draws a frame in an option of its own (the catalogue's side-by-side comparisons). The first
 * value of each is today's, and takes the attribute away. Deleted with whichever options lose.
 *
 * The look, `data-sv-captions` (variant `captions-look`): how what is said shows on the stage. Every option has the same clocks
 * (when a card comes, lingers, is cut by the other speaker's turn and lifts away: CallStage, PersonTurn); they differ in where the
 * words sit, what holds them, how many lines show and how the agent's words come. The stage's voice layer says which it draws
 * (StageVoice, `data-look`), which stage-voice.css reads; the desktop app's floating card keeps today's whatever the option.
 *   current     — today's, the default: white cards under the creature, the reply's tail up to it, three lines a page.
 *   lower-third — A: classic subtitles. One dark box at the stage's foot, for both speakers, a coloured name over the words
 *                 (the conversation's, "You"); two lines a page.
 *   split       — B: each speaker in their own place. The agent's reply under the creature in today's surface card; the person's
 *                 turn in the stage's bottom end corner (where a picture of them would be), in their bubble's soft fill.
 *   karaoke     — C: live. A light translucent band under the creature, larger type, two lines: the line being said under the one before,
 *                 which fades; the agent's words appear as they are said (all at once where motion is still).
 *   minimal     — D: no box. Plain light text with a soft shadow at the stage's foot, over a soft shade rising from the tile's
 *                 edge that keeps it readable on any scene; two lines a page.
 *   bubble      — E: comic speech balloons. The agent's reply in its creature's own skin and ink, its tail up to it; the
 *                 person's in their colour at the stage's bottom end, its tail out of the tile's corner toward them.
 *
 * The choice, `data-sv-captions-choice` (variant `captions-choice`): how a person chooses whose words show (both, only the agent's,
 * only theirs) and their size (state/captions.ts keeps both, with captions on or off).
 *   toggle   — today's, the default: the call bar's captions button turns them on and off; nothing else to choose.
 *   menu     — the button as today, and a small caret beside it in the dock opening a panel: whose words and the size.
 *   settings — the button as today, and Settings › Call › Captions: on or off, whose words and the size. */

export const CAPTIONS_LOOKS = ["current", "lower-third", "split", "karaoke", "minimal", "bubble"] as const;
export type CaptionsLook = (typeof CAPTIONS_LOOKS)[number];

const look = rootLook<CaptionsLook>("captions-look", "data-sv-captions", CAPTIONS_LOOKS);

export const CAPTIONS_LOOK_ATTRIBUTE = look.attribute;
export const applyCaptionsLook = look.apply;
export const startCaptionsLook = look.start;
export const CaptionsLookScope = look.Scope;
/** The captions' look the stage draws: its CaptionsLookScope's option, else the page's root's. */
export const useCaptionsLook: () => CaptionsLook = look.useLook;

export const CAPTIONS_CHOICES = ["toggle", "menu", "settings"] as const;
export type CaptionsChoice = (typeof CAPTIONS_CHOICES)[number];

const choice = rootLook<CaptionsChoice>("captions-choice", "data-sv-captions-choice", CAPTIONS_CHOICES);

export const CAPTIONS_CHOICE_ATTRIBUTE = choice.attribute;
export const applyCaptionsChoice = choice.apply;
export const startCaptionsChoice = choice.start;
export const CaptionsChoiceScope = choice.Scope;
/** Where a person chooses whose captions show and their size: its CaptionsChoiceScope's option, else the page's root's. */
export const useCaptionsChoice: () => CaptionsChoice = choice.useLook;

/** How many lines of the agent's reply a look shows at a time, and how its window moves on (PagedText): a page at a time, or
 *  (karaoke) the line being said kept under the one before; what the person sent is cut at as many (StageCaptions). The one place
 *  that says it: the stylesheet reads it off the cards. */
export function replyLines(look: CaptionsLook): { lines: number; turn: "page" | "trail" } {
  if (look === "karaoke") return { lines: 2, turn: "trail" };
  return { lines: look === "lower-third" || look === "minimal" ? 2 : 3, turn: "page" };
}

/** Whether a look names who is speaking over their words (the lower third's coloured name). */
export const namesSpeaker = (look: CaptionsLook) => look === "lower-third";

/** The stage's cards: the agent's reply, the person's pill, what they sent. */
export type StageCard = "agent" | "pill" | "sent";
const ALL: ReadonlySet<StageCard> = new Set(["agent", "pill", "sent"]);
const PERSON: ReadonlySet<StageCard> = new Set(["pill", "sent"]);
const NONE: ReadonlySet<StageCard> = new Set();

/** The cards a look stands at the stage's foot rather than under the creature (stage-voice.css): StageVoice keeps them still while the
 *  creature eases and holds them until it is clear of them. */
export function footCards(look: CaptionsLook): ReadonlySet<StageCard> {
  return look === "lower-third" || look === "minimal" ? ALL : look === "split" || look === "bubble" ? PERSON : NONE;
}
