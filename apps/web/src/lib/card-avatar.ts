import { rootLook } from "./root-look";

/* Three open decisions on the desktop floating card's avatar format (operator 2026-12-03: the avatar's controls, today a compact card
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
 * The orbit's iterations (operator, 2026-12-04: the conversations' list always in the orbit, × always there, a couple more of the
 * call's controls, the card's settings the least of them), each with the conversations' button (the whole list), the microphone,
 * captions, skip, ⋯, hang up and × (hide for this call) always on the ring:
 *   orbit-arc   — D2: one open arc round the creature's sides and feet, open over its head: the conversations at its start, × at
 *                 its end, the call's controls between. Another conversation is the list's.
 *   orbit-split — D3: two arcs: over its head the conversations (the list's button at the top, the neighbours either side, the
 *                 ring turning as in D); under it the call's controls, × fixed at the right end.
 *   orbit-bloom — D4: a compact orbit (the conversations, the microphone, ⋯, hang up, ×: five, roomy) whose ⋯ blooms the second ones
 *                 (captions, skip, the microphone and speaker, open Sidevoice, the card's settings) on the arc over its head.
 *   orbit-strip — D5: the conversations as a strip over its head (the list's button first, the next three in the list after it,
 *                 sliding along as the call moves on); the call's controls on the arc under it, × at the right end.
 * D3's own variants (operator, 2026-12-04: he likes D3; no ⋯ — a level more, and a panel that grows the card —, hang up and ×
 * always, opening Sidevoice and the card's settings only where there is room). Under the creature the call's controls: the
 * microphone, captions, skip, hang up.
 *   orbit-split-faces — D3a: over its head, in a row, the creatures of the conversations whose agents are connected, to switch to
 *                       (three; past that two and the list's button with the count); × at the right end of the controls' arc.
 *   orbit-split-card  — D3b: no creatures; over its head the card's own controls: the conversations' list, the card's settings, ×.
 *   orbit-split-mix   — D3c: over its head the list's button at the left, × at the right, and between them the creatures of the
 *                       next two connected conversations.
 * Lists (the conversations, devices, ⋯) open in a panel under the creature (over it where there is no room below), as today's. No
 * tooltips on any of them (operator, 2026-12-03, decided): their names are their accessible names.
 *
 * The muted mark, `data-sv-card-muted` (variant `card-muted`, toolbar "Card muted mark"): where the crossed-out microphone that
 * says you are muted sits on the creature at rest (the controls' microphone says it while they are out).
 *   foot       — today's, the default: centred at the creature's feet.
 *   side-left  — on the creature's left side, level with its body's middle; side-right on its right.
 *   ring-left  — on a ring round the creature, at its lower left (an avatar's status badge); ring-right at its lower right.
 * (Operator, 2026-12-03: the side and the ring each with a left and a right, to choose; he leans to the right.) Round ring-left
 * (operator, 2026-12-04: he likes it, unsure of its spot), on the same ring (38% of the box from its middle) unless said:
 *   ring-8, ring-9, ring-10 — at eight, nine and ten o'clock (ring-left is half past seven);
 *   ring-8-in, ring-8-out   — at eight, a little inside the ring (32%: over the creature's edge) or outside it (44%);
 *   ring-8-small            — at eight, a size smaller;
 *   tuck                    — tucked into the creature's silhouette at its lower left, ringed in the creature's own colour, as if
 *                             set into its body;
 *   pop                     — at eight, coming in with a small spring and a shake as you mute (reduced motion: it fades in).
 *
 * How the card looks while its call can't reach the agent, `data-sv-card-offline` (variant `card-offline`, toolbar "Card offline
 * look"; operator, 2026-12-04: today it looks odd and breaks the picture): unreachable (the agent offline: the stage shows its wanted
 * poster) and reconnecting (the call getting its link back).
 *   today  — today's, the default: offline, the creature's still face in grey (framed as a face, larger than the creature drawn
 *            whole); reconnecting, nothing on the creature (the controls drawn near it have no state line).
 *   sign   — the creature whole and still, and under its feet the small sign the compact card's state line was: its glyph and its
 *            words (Offline, Reconnecting…) on a little raised card.
 *   dim    — the creature whole and still, dimmed to grey, and a small status pill over its feet.
 *   wanted — unreachable, the stage's own wanted poster in the creature's place (its photo the creature, its status and bounty);
 *            reconnecting, the sign.
 *   asleep — the creature whole, napping (eyes shut, its Zzz: the stage's own nap), with the sign's words under it (operator,
 *            2026-12-04: not for now; off the board, kept until he closes).
 *   chip   — the creature whole and still, in its colours; a compact status chip at its feet that stays while the controls are
 *            out, and they are only what still does something then: the conversations, the microphone, hang up and ×. */

export const CARD_AVATARS = ["current", "arc", "pill", "rails", "orbit", "orbit-arc", "orbit-split", "orbit-bloom", "orbit-strip",
  "orbit-split-faces", "orbit-split-card", "orbit-split-mix"] as const;
/** The orbit's iterations (D2–D5, and D3's variants), the ones the board puts beside D. */
export const ORBIT_ITERATIONS = ["orbit-arc", "orbit-split", "orbit-bloom", "orbit-strip", "orbit-split-faces", "orbit-split-card", "orbit-split-mix"] as const satisfies readonly CardAvatar[];
export type OrbitIteration = (typeof ORBIT_ITERATIONS)[number];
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

export const CARD_OFFLINE_LOOKS = ["today", "sign", "dim", "wanted", "asleep", "chip"] as const;
export type CardOffline = (typeof CARD_OFFLINE_LOOKS)[number];

const offline = rootLook<CardOffline>("card-offline", "data-sv-card-offline", CARD_OFFLINE_LOOKS);

export const CARD_OFFLINE_ATTRIBUTE = offline.attribute;
export const applyCardOffline = offline.apply;
export const startCardOffline = offline.start;
export const CardOfflineScope = offline.Scope;
/** How the avatar looks while its call can't reach the agent: its CardOfflineScope's option, else the page's root's. */
export const useCardOffline: () => CardOffline = offline.useLook;
