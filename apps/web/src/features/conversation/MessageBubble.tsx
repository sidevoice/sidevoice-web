import { IconButton, IconSwap, Tooltip } from "@sidevoice/ui/primitives";
import { PendingIcon, ReadIcon, ReadTicksIcon, SentIcon, SentTickIcon, TurnCancelIcon, UncertainIcon } from "@sidevoice/ui/icons";
import type { ChatMessage } from "../../state/room-types";
import { receiptView } from "../../state/room-session-state.js";
import { translator } from "../../i18n/translator";
import { FoldedText } from "./FoldedText";
import { KaraokeText } from "./KaraokeText";
import { ListenAgain } from "./ListenAgain";
import { CutText, hearingOf } from "./UnheardReply";
import { speakerName } from "./group-messages";
import { uiLocale } from "../../i18n/locale";

export type BubblePosition = "only" | "first" | "middle" | "last";

/** Which mark a delivery status wears: on its way, sent, read, or in doubt (failed); none for a status this version does
 *  not know (sidevoice-core#112). */
function receiptMark(state: string) {
  return state === "read" ? "read" : state === "delivered" || state === "unconfirmed" ? "sent"
    : state === "pending" || state === "sending" ? "pending" : state === "uncertain" || state === "not_sent" ? "doubt" : null;
}

/** The delivery mark as a drawing, not a glyph: a text check sat below the time's line and at its own size. The
 *  warning only for a message that failed or is in doubt: a status this version does not know has no mark at all.
 *  The stage's; the transcript draws its own ticks (TranscriptReceipt). One mark turns into the next as the message goes
 *  (IconSwap fade), never a swap. */
export function DeliveryMark({ state }: { state: string }) {
  const mark = receiptMark(state);
  if (!mark) return null;
  return <IconSwap motion="fade" show={mark} faces={{ pending: <PendingIcon size={12} />, sent: <SentIcon size={14} />, read: <ReadIcon size={14} />, doubt: <UncertainIcon size={12} /> }} />;
}

/** The transcript's delivery mark (T42): read, the two ticks in the accent; delivered, one in the time's grey; on its
 *  way, the clock; failed or in doubt, the warning. A status this version does not know (sidevoice-core#112) has none.
 *  The sent turn's card on the stage and on the floating card wears the same (operator, 2026-11-05). One mark turns into
 *  the next as the message goes (IconSwap fade: the tick and the two are one drawing, so the second tick comes in beside
 *  the first, which holds still; the clock fades into the tick), never a swap; its place is the widest mark's, so the
 *  time beside it never moves. */
export function TranscriptReceipt({ state, className = "chat-receipt delivery" }: { state: string; className?: string }) {
  const { label } = receiptView(state);
  const mark = receiptMark(state);
  if (!mark) return null;
  // Its state in words in a tooltip, on hover (no Tab stop on every message: its name says it to a screen reader); set up
  // only once hovered, for there is one on every message.
  return <Tooltip lazy content={label}><span className={className} data-state={state} aria-label={label}>
    <IconSwap motion="fade" show={mark} faces={{ pending: <PendingIcon size={12} />, sent: <SentTickIcon />, read: <ReadTicksIcon />, doubt: <UncertainIcon size={12} /> }} />
  </span></Tooltip>;
}

/** A message's time, as the interface's language writes it. */
export function MessageTime({ time }: { time: number }) {
  // The whole date and time in a tooltip, on hover (set up only once hovered, for there is one on every message), and as
  // its description, for a screen reader.
  const whole = new Date(time).toLocaleString(uiLocale());
  return <Tooltip lazy content={whole}>
    <time dateTime={new Date(time).toISOString()} aria-description={whole}>{new Date(time).toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" })}</time>
  </Tooltip>;
}

/** The person's round × that takes their turn back, named for assistive tech and in its tooltip (T27): the one on every turn, in the
 *  transcript (its pill, a draft) and on the stage's pill (PersonTurn), where `onCancel` lifts the pill away first and `disabled` holds
 *  it while it goes (T20: the stage drew its own). */
export function CancelTurn({ onCancel, disabled }: { onCancel?: () => void; disabled?: boolean } = {}) {
  const t = translator();
  return <IconButton size="xs" shape="circle" variant="secondary" className="turn-cancel" label={t("messages.cancel")} disabled={disabled}
    onClick={() => { onCancel?.(); void window.sidevoiceActions?.cancelInput(); }}><TurnCancelIcon /></IconButton>;
}

/* No sender's name on a bubble (2026-10-11): the side says who — the agent at the left, the person at the right —
 * and the agent's face floats over the foot of its run. The name stays in what a screen reader is told.
 * Its time sits inside it, at its foot right after the words (T42): the agent's with a replay, the person's with the
 * ticks. A reply still being said has none yet: it is lit as it goes, and gets its time once it is over. */
export function MessageBubble({ message, position }: { message: ChatMessage; position: BubblePosition }) {
  const t = translator();
  // A delivery status this version does not know (sidevoice-core#112) shows no mark: it has no words to say.
  const delivery = message.role === "user" && message.delivery && receiptView(message.delivery).label ? message.delivery : null;
  const saying = message.role === "assistant" && (message.playback === "playing" || !!message.karaoke);
  const replay = message.replayable && message.role === "assistant" && message.playback !== "playing" && message.playback !== "pending";
  const hearing = hearingOf(message);
  const label = t(message.interrupted && !message.globally_heard ? "messages.interrupted" : "messages.message", { name: speakerName(message, t), text: message.text });
  return (
    <article className="chat-bubble" data-role={message.role} data-position={position} data-draft={message.draft || undefined}
      data-interrupted={message.interrupted && !message.globally_heard || undefined} data-saying={saying || undefined} aria-label={label}>
      {hearing.kind === "cut" ? <CutText heard={hearing.heard} rest={hearing.rest} />
        : <FoldedText text={message.text} whole={saying}><KaraokeText text={message.text} range={message.karaoke} playback={message.playback} /></FoldedText>}
      {message.cancellable && <CancelTurn />}
      {!message.draft && !saying && <span className="chat-meta">
        <MessageTime time={message.time} />
        {replay && <ListenAgain message={message} />}
        {delivery && <TranscriptReceipt state={delivery} />}
      </span>}
      {message.deliveryNote && <span className="chat-audio-note">{message.deliveryNote}</span>}
      {message.audioNote && <span className="chat-audio-note">{message.audioNote}</span>}
    </article>
  );
}
