import { onVariantsChange, variantValue } from "./variants";

/* The open person-bubble decision (night shift 2026-12-01, T40): the person's messages in the transcript and their sent card on
 * the stage white as the agent's (A, "white", today: the reference's T40), or the accent's soft fill (B, "soft"), or the
 * palette's person fill with its own inks (C, "fill", --sv-chat-person-*: a full palette option recolours it). The page's root
 * carries it as `data-sv-person-bubble` (none for A), which transcript.css and stage-voice.css read; the app follows the variants
 * store (lib/variants.ts, `person-bubble`), the catalogue its toolbar's "Person bubble" switch. Deleted with whichever loses. */

export const PERSON_BUBBLES = ["white", "soft", "fill"] as const;
export type PersonBubble = (typeof PERSON_BUBBLES)[number];
export const PERSON_BUBBLE_ATTRIBUTE = "data-sv-person-bubble";

/** Puts `look` on `element` (the page's root, or any part that shows the options side by side); "white" takes it away. */
export function applyPersonBubble(element: HTMLElement, look: PersonBubble) {
  if (look === "white") element.removeAttribute(PERSON_BUBBLE_ATTRIBUTE);
  else element.setAttribute(PERSON_BUBBLE_ATTRIBUTE, look);
}

/** At start: the stored variant's look on the page's root, kept in step as it changes; returns what stops that. */
export function startPersonBubble(root: HTMLElement = document.documentElement) {
  const apply = () => applyPersonBubble(root, variantValue("person-bubble", PERSON_BUBBLES));
  apply();
  return onVariantsChange(apply);
}
