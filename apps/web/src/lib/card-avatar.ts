import { rootLook } from "./root-look";

/* The open decisions left on the desktop floating card's avatar format. Each draws differently, so each is a root look
 * (lib/root-look.ts): the card's page root carries the option, the card page follows its variant under `sidevoice.variants` live
 * (call-controls/main.tsx), the catalogue's toolbar sets the same, and a Scope draws a frame in an option of its own (the catalogue's
 * side-by-side comparisons). The first value of each is the least committal, and takes the attribute away. Deleted with whichever
 * options lose.
 *
 * Decided (operator, 2026-12-03/04): the avatar's controls are a ring round the creature, D3b's — four over its head (the
 * conversations' list, back to the call, the card's settings, ×) and four under it (the microphone, captions, skip, hang up), on the
 * module's IconButtons, no tooltips (their names are their accessible names), out on the pointer, the keyboard's focus or a tap and
 * away on leaving, Escape or a press outside (AvatarControls.tsx); what they open opens beside the card, on its left, on its right where
 * the screen has no room on the left: the card's own panels, only placed there (CallCard sideFor); the captions are the room's lower
 * third; unreachable, the stage's WANTED poster stands in the creature's place.
 *
 * Where the transcript's button goes, `data-sv-card-transcript` (variant `card-transcript`, toolbar "Card transcript"; operator,
 * 2026-12-04: a button that opens the transcript right from the card, beside it as the list, keeping the clean four and four):
 *   over  — the default (nothing leaves the ring): a fifth over the head, between back to the call and the card's settings.
 *   under — a fifth under it, between captions and skip (the words said, beside the words shown).
 *   gear  — in the card's settings' place over the head: four and four kept; the card's settings stay in Sidevoice's Settings.
 *
 * How the conversations show over the head, `data-sv-card-conversations` (variant `card-conversations`, toolbar "Card
 * conversations"; operator, 2026-12-04: the list's button alone, D3b's, decided as the ring's; stack and faces in one pill kept to
 * compare):
 *   list  — the default: the list's button alone (its count and unread dot on it).
 *   stack — one pill: the connected agents' creatures overlapped beside the list's icon (their count past three); the whole pill opens
 *           the list. Says who is there without a button each.
 *   pill  — faces in one pill: the next two connected agents' creatures side by side in one pill, each switching the call, the list's
 *           button at its end.
 * A pill takes the middle over the head: back to the call and × go to the ring's upper flanks, the rest round the feet.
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
 * The mark follows what is drawn: over the wanted poster (the card's disconnected look, decided 2026-12-04) every placement sits
 * the same way on the poster's paper as on the creature (call-card.css).
 */

export const CARD_TRANSCRIPT = ["over", "under", "gear"] as const;
export type CardTranscript = (typeof CARD_TRANSCRIPT)[number];

const transcript = rootLook<CardTranscript>("card-transcript", "data-sv-card-transcript", CARD_TRANSCRIPT);

export const CARD_TRANSCRIPT_ATTRIBUTE = transcript.attribute;
export const applyCardTranscript = transcript.apply;
export const startCardTranscript = transcript.start;
export const CardTranscriptScope = transcript.Scope;
/** Where the transcript's button goes on the ring: its CardTranscriptScope's option, else the page's root's. */
export const useCardTranscript: () => CardTranscript = transcript.useLook;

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

export const CARD_CONVERSATIONS = ["list", "stack", "pill"] as const;
export type CardConversations = (typeof CARD_CONVERSATIONS)[number];

const conversations = rootLook<CardConversations>("card-conversations", "data-sv-card-conversations", CARD_CONVERSATIONS);

export const CARD_CONVERSATIONS_ATTRIBUTE = conversations.attribute;
export const applyCardConversations = conversations.apply;
export const startCardConversations = conversations.start;
export const CardConversationsScope = conversations.Scope;
/** How the conversations show over the creature's head: its CardConversationsScope's option, else the page's root's. */
export const useCardConversations: () => CardConversations = conversations.useLook;
