import { IconButton } from "@sidevoice/ui/primitives";
import { TurnCancelIcon } from "@sidevoice/ui/icons";
import type { ChatMessage } from "../../state/room-types";
import { receiptView } from "../../state/room-session-state.js";
import { translator } from "../../i18n/translator";
import { Bubble, BubbleFoot, DeliveryMark, MessageTime, type BubblePosition } from "./Bubble";
import { FoldedText } from "./FoldedText";
import { KaraokeText } from "./KaraokeText";
import { ListenAgain } from "./ListenAgain";
import { CutText, hearingOf } from "./UnheardReply";
import { speakerName } from "./group-messages";

/** The person's round × that takes their turn back, named for assistive tech and in its tooltip (T27): the one on every turn, in the
 *  transcript (its pill, a draft) and on the stage's pill (PersonTurn), where `onCancel` lifts the pill away first and `disabled` holds
 *  it while it goes (T20: the stage drew its own). */
export function CancelTurn({ onCancel, disabled }: { onCancel?: () => void; disabled?: boolean } = {}) {
  const t = translator();
  return <IconButton size="xs" shape="circle" variant="ghost" className="turn-cancel" label={t("messages.cancel")} disabled={disabled}
    onClick={() => { onCancel?.(); void window.sidevoiceActions?.cancelInput(); }}><TurnCancelIcon /></IconButton>;
}

/* No sender's name on a bubble (2026-10-11): the side says who — the agent at the left, the person at the right —
 * and the agent's face stands beside the top of its run. The name stays in what a screen reader is told.
 * Its time sits at its bubble's foot (T42): the agent's with a replay, the person's with the ticks. A reply still being said has none yet: it is lit as it goes, and gets its time once it is over. */
export function MessageBubble({ message, position }: { message: ChatMessage; position: BubblePosition }) {
  const t = translator();
  // A delivery status this version does not know (sidevoice-core#112) shows no mark: it has no words to say.
  const delivery = message.role === "user" && message.delivery && receiptView(message.delivery).label ? message.delivery : null;
  const saying = message.role === "assistant" && (message.playback === "playing" || !!message.karaoke);
  const replay = message.replayable && message.role === "assistant" && message.playback !== "playing" && message.playback !== "pending";
  const hearing = hearingOf(message);
  const label = t(message.interrupted && !message.globally_heard ? "messages.interrupted" : "messages.message", { name: speakerName(message, t), text: message.text });
  return (
    <Bubble as="article" speaker={message.role === "user" ? "person" : "agent"} position={position} data-draft={message.draft || undefined}
      data-interrupted={message.interrupted && !message.globally_heard || undefined} data-saying={saying || undefined} aria-label={label}>
      {hearing.kind === "cut" ? <CutText heard={hearing.heard} rest={hearing.rest} />
        : <FoldedText text={message.text} whole={saying}><KaraokeText text={message.text} range={message.karaoke} playback={message.playback} /></FoldedText>}
      {message.cancellable && <CancelTurn />}
      {!message.draft && !saying && <BubbleFoot>
        <MessageTime time={message.time} />
        {replay && <ListenAgain message={message} />}
        {delivery && <DeliveryMark state={delivery} />}
      </BubbleFoot>}
      {message.deliveryNote && <span className="chat-audio-note">{message.deliveryNote}</span>}
      {message.audioNote && <span className="chat-audio-note">{message.audioNote}</span>}
    </Bubble>
  );
}
