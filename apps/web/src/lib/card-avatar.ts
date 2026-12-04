import { rootLook } from "./root-look";

/* The open decisions on the desktop floating card's avatar format (operator 2026-12-03: the avatar's controls, today a compact card
 * under the creature, take too much room and break the card). Each draws differently, so each is a root look (lib/root-look.ts): the
 * card's page root carries the option, the card page follows its variant under `sidevoice.variants` live (call-controls/main.tsx), the
 * catalogue's toolbar sets the same, and a Scope draws a frame in an option of its own (the catalogue's side-by-side comparisons). The
 * first value of each is today's (or the least committal), and takes the attribute away. Deleted with whichever options lose.
 *
 * The controls, `data-sv-card-avatar` (variant `card-avatar`, toolbar "Card avatar"). At rest the creature alone (and its captions,
 * when on, and the muted mark); the pointer on it, the keyboard's focus in it, or a tap brings the controls out on a ring round it,
 * and they go once it leaves (the card's own delays) or on a press outside. Only the D3 family is left (operator, 2026-12-04: the
 * earlier A arc, B pill, C rails, D orbit and D2, D4, D5 dropped). Every one has the conversations' list, the microphone, captions, skip,
 * hang up, × (hide for this call) and "back to the call" (open Sidevoice's window on the call: operator, 2026-12-04, important), on
 * the module's IconButtons:
 *   current           — today's, the default: the compact card (the title card's first row and its controls row) under the creature.
 *   orbit-split       — D3: two arcs: over its head the conversations (the list's button at the top, the call's neighbours either side,
 *                       the ring turning as one is picked); under it the call's controls and ⋯ (devices, the card's settings), × at
 *                       the right end, back to the call at the left end.
 *   orbit-split-faces — D3a: over its head, in a row, the creatures of the next two conversations whose agents are connected, to
 *                       switch to, and the list's button at the row's end, always (its count where some are not shown); back to the
 *                       call at its left, × at the right end of the controls' arc.
 *   orbit-split-card  — D3b: no creatures; over its head the card's own controls: the conversations' list, back to the call, the
 *                       card's settings, ×.
 *   orbit-split-mix   — D3c: over its head the list's button at the left, × at the right, and between them the creatures of the
 *                       next two connected conversations; back to the call at the ring's left.
 * No tooltips on any of them (operator, 2026-12-03, decided): their names are their accessible names.
 *
 * How the conversations show over the creature's head, `data-sv-card-conversations` (variant `card-conversations`, toolbar "Card
 * conversations"; operator, 2026-12-04: iterations on how they are shown). In every D3 variant:
 *   variant — the default: as the variant draws them (D3 the turning arc, D3a the faces, D3b the list's button, D3c the list and two faces).
 *   faces   — D3a's row: two connected creatures and the list's button at its end.
 *   mix     — D3c's: the list's button, then the next two connected creatures.
 *   list    — the list's button alone (its count and unread dot on it).
 *   stack   — one pill: the connected agents' creatures overlapped as a stack beside the list's icon (their count past three); the
 *             whole pill opens the list. Says who is there without a button each.
 *   expand  — the list's button alone at rest; the pointer on it (or the keyboard's focus) fans the connected creatures out of it
 *             along the row, each switching the call, folding back as the pointer leaves.
 * Picked apart from the variant, the row over the head is the conversations' alone: the variant's own top controls (D3b's settings and
 * ×, D3c's ×) go to the ring's upper flanks and its lower arc.
 *
 * Where the conversations' list (and the devices, ⋯) opens, `data-sv-card-list` (variant `card-list`, toolbar "Card list opens";
 * operator, 2026-12-04):
 *   stack — the default (today's): under the creature, or over it where the screen has no room below (open-side.ts): the creature at
 *           the top of the screen opens it below, at the bottom above.
 *   side  — a minimal panel beside the creature, to its left (always room there, never meeting the captions or the person's pill),
 *           to its right where the screen has no room on the left (the card at the screen's left edge).
 *
 * The muted mark, `data-sv-card-muted` (variant `card-muted`, toolbar "Card muted mark"): where the crossed-out microphone that
 * says you are muted sits on the creature at rest (the controls' microphone says it while they are out).
 *   foot       — today's, the default: centred at the creature's feet.
 *   side-left  — on the creature's left side, level with its body's middle; side-right on its right.
 *   ring-left  — on a ring round the creature, at its lower left (an avatar's status badge); ring-right at its lower right.
 * Round ring-left (operator, 2026-12-04: he likes it, unsure of its spot), on the same ring (38% of the box from its middle) unless said:
 *   ring-8, ring-9, ring-10 — at eight, nine and ten o'clock (ring-left is half past seven);
 *   ring-8-in, ring-8-out   — at eight, a little inside the ring (32%: over the creature's edge) or outside it (44%);
 *   ring-8-small            — at eight, a size smaller;
 *   tuck                    — tucked into the creature's silhouette at its lower left, ringed in the creature's own colour;
 *   pop                     — at eight, coming in with a small spring and a shake as you mute (reduced motion: it fades in).
 *
 * How the card looks while its call can't reach the agent, `data-sv-card-offline` (variant `card-offline`, toolbar "Card offline
 * look"): unreachable (the agent offline: the stage shows its wanted poster) and reconnecting (the call getting its link back).
 *   today  — today's, the default: offline, the creature's still face in grey (framed as a face, larger than the creature drawn
 *            whole); reconnecting, nothing on the creature.
 *   sign   — the creature whole and still, and under its feet the small sign the compact card's state line was: its glyph and its
 *            words (Offline, Reconnecting…) on a little raised card.
 *   dim    — the creature whole and still, dimmed to grey, and a small status pill over its feet.
 *   wanted — unreachable, the stage's own wanted poster in the creature's place (its photo the creature, its status and bounty);
 *            reconnecting, the sign.
 *   chip   — the creature whole and still, in its colours; a compact status chip at its feet that stays while the controls are
 *            out, and they are only what still does something then: the conversations, back to the call, the microphone, hang up, ×. */

export const CARD_AVATARS = ["current", "orbit-split", "orbit-split-faces", "orbit-split-card", "orbit-split-mix"] as const;
/** The D3 family: every option drawn on the creature. */
export const D3_FAMILY = ["orbit-split", "orbit-split-faces", "orbit-split-card", "orbit-split-mix"] as const satisfies readonly CardAvatar[];
export type D3Variant = (typeof D3_FAMILY)[number];
export type CardAvatar = (typeof CARD_AVATARS)[number];

const look = rootLook<CardAvatar>("card-avatar", "data-sv-card-avatar", CARD_AVATARS);

export const CARD_AVATAR_ATTRIBUTE = look.attribute;
export const applyCardAvatar = look.apply;
export const startCardAvatar = look.start;
export const CardAvatarScope = look.Scope;
/** The avatar's controls the card draws: its CardAvatarScope's option, else the page's root's. */
export const useCardAvatar: () => CardAvatar = look.useLook;

export const CARD_MUTED_MARKS = ["foot", "side-left", "side-right", "ring-left", "ring-right", "ring-8", "ring-9", "ring-10", "ring-8-in", "ring-8-out",
  "ring-8-small", "tuck", "pop"] as const;
export type CardMuted = (typeof CARD_MUTED_MARKS)[number];

const muted = rootLook<CardMuted>("card-muted", "data-sv-card-muted", CARD_MUTED_MARKS);

export const CARD_MUTED_ATTRIBUTE = muted.attribute;
export const applyCardMuted = muted.apply;
export const startCardMuted = muted.start;
export const CardMutedScope = muted.Scope;
/** Where the avatar's muted mark sits: its CardMutedScope's option, else the page's root's. */
export const useCardMuted: () => CardMuted = muted.useLook;

export const CARD_OFFLINE_LOOKS = ["today", "sign", "dim", "wanted", "chip"] as const;
export type CardOffline = (typeof CARD_OFFLINE_LOOKS)[number];

const offline = rootLook<CardOffline>("card-offline", "data-sv-card-offline", CARD_OFFLINE_LOOKS);

export const CARD_OFFLINE_ATTRIBUTE = offline.attribute;
export const applyCardOffline = offline.apply;
export const startCardOffline = offline.start;
export const CardOfflineScope = offline.Scope;
/** How the avatar looks while its call can't reach the agent: its CardOfflineScope's option, else the page's root's. */
export const useCardOffline: () => CardOffline = offline.useLook;

export const CARD_CONVERSATIONS = ["variant", "faces", "mix", "list", "stack", "expand"] as const;
export type CardConversations = (typeof CARD_CONVERSATIONS)[number];

const conversations = rootLook<CardConversations>("card-conversations", "data-sv-card-conversations", CARD_CONVERSATIONS);

export const CARD_CONVERSATIONS_ATTRIBUTE = conversations.attribute;
export const applyCardConversations = conversations.apply;
export const startCardConversations = conversations.start;
export const CardConversationsScope = conversations.Scope;
/** How the conversations show over the creature's head: its CardConversationsScope's option, else the page's root's. */
export const useCardConversations: () => CardConversations = conversations.useLook;

export const CARD_LIST_OPENS = ["stack", "side"] as const;
export type CardListOpens = (typeof CARD_LIST_OPENS)[number];

const listOpens = rootLook<CardListOpens>("card-list", "data-sv-card-list", CARD_LIST_OPENS);

export const CARD_LIST_ATTRIBUTE = listOpens.attribute;
export const applyCardList = listOpens.apply;
export const startCardList = listOpens.start;
export const CardListScope = listOpens.Scope;
/** Where the conversations' list opens: its CardListScope's option, else the page's root's. */
export const useCardList: () => CardListOpens = listOpens.useLook;
