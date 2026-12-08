/* A conversation's title as the room takes it (sidevoice-core `room/titles.rs` `clean`): trimmed, its whitespace collapsed
 * to single spaces (a tab or a newline inside becomes one space; it is not refused), 1 to 80 characters (Unicode scalar
 * values, as Rust counts them, not UTF-16 units), no control character, no hidden format character (zero-width space,
 * word joiner and the invisible operators after it, the byte order mark, the bidirectional embeddings, overrides and
 * isolates, the soft hyphen, the Mongolian vowel separator, the interlinear annotation marks, the Hangul filler U+3164 and
 * the tag block; the joiners and the directional marks stay allowed) and not only joiners. The room refuses anything else
 * with `room.title_invalid`, so the page says so before it asks. Its words are never cut for the person: what is over the
 * limit is a problem to say, not text to drop (a field's `maxLength` would cut it by UTF-16 units, without a word). The
 * hidden set is the page's to keep as wide as the room's, never narrower: a name the room would refuse is not sent. */

export const MAX_CONVERSATION_TITLE = 80;

const CONTROL = /\p{Cc}/u;
const HIDDEN = /[\u00AD\u180E\u200B\u2060-\u2064\u202A-\u202E\u2066-\u206F\u3164\uFEFF\uFFF9-\uFFFB\u{E0000}-\u{E007F}]/u;
const ONLY_JOINERS = /^[\u200C\u200D]+$/u;

/** `text` with its whitespace collapsed and trimmed, as the room will keep it (Unicode White_Space, as Rust's
 *  `split_whitespace`). */
export function normalizeConversationTitle(text) {
  return String(text ?? '').split(/\p{White_Space}+/u).filter(Boolean).join(' ');
}

/**
 * What the room would refuse in `text`, or null: `empty` (nothing left once trimmed), `tooLong` (over 80 characters) or
 * `invalid` (a control or hidden format character, or nothing but joiners).
 * @param {unknown} text @returns {'empty' | 'tooLong' | 'invalid' | null}
 */
export function conversationTitleProblem(text) {
  const title = normalizeConversationTitle(text);
  if (!title) return 'empty';
  if ([...title].length > MAX_CONVERSATION_TITLE) return 'tooLong';
  if (CONTROL.test(title) || HIDDEN.test(title) || ONLY_JOINERS.test(title)) return 'invalid';
  return null;
}
