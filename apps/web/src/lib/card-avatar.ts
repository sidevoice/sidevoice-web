import { rootLook } from "./root-look";

/* Two open decisions on the desktop floating card's avatar format (operator 2026-12-03: the avatar's controls, today a compact card
 * under the creature, take too much room and break the card, captions included). Both draw differently, so each is a root look
 * (lib/root-look.ts): the card's page root carries the option, the card page follows its variant under `sidevoice.variants` live
 * (call-controls/main.tsx), the catalogue's toolbar sets the same, and a Scope draws a frame in an option of its own (the
 * catalogue's side-by-side comparisons). The first value of each is today's, and takes the attribute away. Deleted with whichever
 * options lose.
 *
 * The controls, `data-sv-card-avatar` (variant `card-avatar`, toolbar "Card avatar"). At rest every option is the creature alone (and
 * its captions, when on, and the muted mark); the pointer on it, or the keyboard's focus in it, brings the controls out near it, and
 * they go once it leaves (the card's own delays). Every option has the same controls — the conversations (switch), the microphone,
 * captions, skip, hang up and ⋯ (devices, open Sidevoice, the card's settings, hide) — on the module's IconButton, in the dock's order:
 *   current — today's, the default: the compact card (the title card's first row and its controls row) under the creature.
 *   arc     — A: the controls fan out on an arc hugging the creature's lower half, from its middle outward, inside its box.
 *   pill    — B: a small raised pill, the dock's look, grows out from under the creature's feet, over them.
 *   rails   — C: two short rails slide out from behind the creature's flanks, inside its box: the conversations, captions and the
 *             microphone on the start side; ⋯, skip and hang up on the end side (the microphone and hang up at the two feet).
 *   orbit   — D: the conversations on an open arc over the creature (the call's at the top, its neighbours in the list either
 *             side); picking one turns the ring until it reaches the top, and the call's own opens the whole list (its count on it
 *             when there are more than the arc shows). The call's controls on the lower half's arc, the ring open between the two.
 * Lists (the conversations, devices, ⋯) open in a panel under the creature (over it where there is no room below), as today's. No
 * tooltips on any of them (operator, 2026-12-03, decided): their names are their accessible names.
 *
 * The muted mark, `data-sv-card-muted` (variant `card-muted`, toolbar "Card muted mark"): where the crossed-out microphone that
 * says you are muted sits on the creature at rest (the controls' microphone says it while they are out).
 *   foot       — today's, the default: centred at the creature's feet.
 *   side-left  — on the creature's left side, level with its body's middle; side-right on its right.
 *   ring-left  — on a ring round the creature, at its lower left (an avatar's status badge); ring-right at its lower right.
 * (Operator, 2026-12-03: the side and the ring each with a left and a right, to choose; he leans to the right.) */

export const CARD_AVATARS = ["current", "arc", "pill", "rails", "orbit"] as const;
export type CardAvatar = (typeof CARD_AVATARS)[number];

const look = rootLook<CardAvatar>("card-avatar", "data-sv-card-avatar", CARD_AVATARS);

export const CARD_AVATAR_ATTRIBUTE = look.attribute;
export const applyCardAvatar = look.apply;
export const startCardAvatar = look.start;
export const CardAvatarScope = look.Scope;
/** The avatar's controls the card draws: its CardAvatarScope's option, else the page's root's. */
export const useCardAvatar: () => CardAvatar = look.useLook;

export const CARD_MUTED_MARKS = ["foot", "side-left", "side-right", "ring-left", "ring-right"] as const;
export type CardMuted = (typeof CARD_MUTED_MARKS)[number];

const muted = rootLook<CardMuted>("card-muted", "data-sv-card-muted", CARD_MUTED_MARKS);

export const CARD_MUTED_ATTRIBUTE = muted.attribute;
export const applyCardMuted = muted.apply;
export const startCardMuted = muted.start;
export const CardMutedScope = muted.Scope;
/** Where the avatar's muted mark sits: its CardMutedScope's option, else the page's root's. */
export const useCardMuted: () => CardMuted = muted.useLook;
