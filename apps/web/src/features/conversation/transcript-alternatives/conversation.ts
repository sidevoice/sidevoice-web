import { BASE_FACTS } from "../../../journeys/shots";
import { WORKING_SHOWN_AFTER_MS } from "../../../state/room-session-state.js";

/* The one conversation every alternative is drawn with (Product/Conversation/Transcript alternatives), as the room's facts:
 * two days, one-word turns, runs of several messages, a long reply with a list and code that folds, a reply cut off, one
 * never heard, a message that did not go, and what happens now at its foot. */

const THREAD = "fp-nuc|t-web";
/** `daysAgo` days before today, at this hour of this device's day. */
const at = (daysAgo: number, hour: number, minute: number) => { const day = new Date(); day.setDate(day.getDate() - daysAgo); day.setHours(hour, minute, 0, 0); return day.getTime(); };
const row = (seq: number, role: "user" | "assistant", text: string, time: number, extra: Record<string, unknown> = {}) => ({
  segment: `alt-${seq}`, thread: THREAD, role, text, name: role === "assistant" ? "sidevoice-web" : "", time, session: "s1", seq,
  ...(role === "assistant" ? { audio: "playback_finished", hearing: "heard", replayable: true } : { delivery: "read" }), ...extra,
});

const LONG = `Opening it costs about 900 ms on a mid-range phone. Most of that is not the dialog, it is the room behind it:

1. Every conversation's row works out its layout again.
2. The creatures keep drawing under the dimmed page.
3. All nine sections of Settings are drawn at once, and you only see one.

The first two go away if the room is hidden while Settings is open:

.room[data-behind] {
  content-visibility: hidden;
}

With that it opens in 280 ms, measured ten times on the same phone. The third is a bigger change: each section would be drawn when you go to it, and that means keeping what you typed in the ones you leave.

I would do the first two today and leave the third for its own change, with a test that counts what is drawn when the dialog opens. Nothing in the room changes size while it is hidden, so the lists stay where you left them.

There is one risk. A notice that arrives while Settings is open would not be read out, because the room is hidden from the screen reader too. I would move the notices out of the room first.`;

const HISTORY = [
  row(1, "user", "Can you look at why the settings dialog takes a second to open on my phone?", at(1, 18, 4)),
  row(2, "assistant", "It draws every section on open. I'll measure it first and come back with numbers.", at(1, 18, 5)),
  row(3, "user", "Thanks. Leave it for tomorrow.", at(1, 18, 6)),
  row(4, "user", "Morning.", at(0, 9, 2)),
  row(5, "user", "What did you find about the settings dialog?", at(0, 9, 2)),
  row(6, "assistant", LONG, at(0, 9, 3)),
  row(7, "user", "Do it.", at(0, 9, 5)),
  row(8, "assistant", "Done.", at(0, 9, 11)),
  row(9, "user", "And the scroll?", at(0, 9, 12)),
  row(10, "assistant", "Kept where you left it.", at(0, 9, 12)),
  row(11, "user", "Can you also check the transcript in a narrow window? The close button looked cut.", at(0, 9, 14)),
  row(12, "assistant", "It was cut: the title did not shrink. Now it does, and the button keeps its 32 px at any width, with a test that draws it at 320.", at(0, 9, 19),
    { audio: "interrupted", hearing: "partial", heard_chars: 50, interrupted: true }),
  row(13, "user", "Good, that's enough. Is the suite green?", at(0, 9, 20)),
  row(14, "assistant", "Running it.", at(0, 9, 20)),
  row(15, "assistant", "All 412 tests pass.", at(0, 9, 22)),
  row(16, "assistant", "The release branch is ready too, whenever you want to look at it.", at(0, 9, 23), { audio: "text_only", audio_reason: "agents_muted", hearing: "not_heard" }),
  row(17, "user", "Write the release note.", at(0, 9, 30), { delivery: "not_sent" }),
  row(18, "user", "Write the release note, please.", at(0, 9, 31), { delivery: "delivered" }),
];

const REPLY = "Drafted: “Settings opens faster on phones, and the transcript fits a narrow window.” Shall I open the pull request?";
const REPLY_AT = at(0, 9, 32);
const TURN = { id: "u", segment: "u", thread: THREAD };
const heard = row(19, "assistant", REPLY, REPLY_AT);
const answered = row(20, "user", "Yes, open it.", at(0, 9, 33), { delivery: "read" });

/** What happens now at the conversation's foot. */
export type Moment = "saying" | "listening" | "transcribing" | "working";

const QUIET = { botLive: false, karaokeState: null, userLive: false, userTurn: null, pendingPhase: "", harness: {}, workingSince: {}, now: 0 };

/** The room's facts at a moment. `said`: how many characters of the reply the voice has reached. `tail`: only the last turns. */
export function factsAt(moment: Moment, { said = 34, tail = false } = {}): Record<string, unknown> {
  const history = tail ? HISTORY.slice(-1) : HISTORY;
  const base = { ...BASE_FACTS, ...QUIET };
  if (moment === "saying") return { ...base, botLive: true, karaokeState: { segment: heard.segment, from: 0, to: said }, history: [...history, { ...heard, audio: "playing", hearing: null, replayable: false }] };
  if (moment === "working") return { ...base, history: [...(tail ? [] : history), heard, answered].slice(tail ? 1 : 0), harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS };
  return { ...base, history: tail ? [heard] : [...history, heard], userLive: moment === "listening", userTurn: TURN, pendingPhase: moment };
}

/** Where each word of the reply ends: the steps its voice goes by. */
export const REPLY_STEPS = [...REPLY.matchAll(/\S+/g)].map((word) => word.index + word[0].length);
