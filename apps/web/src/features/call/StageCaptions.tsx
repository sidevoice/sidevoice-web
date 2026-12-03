import type { CSSProperties, Ref } from "react";
import { receiptView } from "../../state/room-session-state.js";
import { TranscriptReceipt } from "../conversation/MessageBubble";
import { BalloonTail } from "./BalloonTail";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import "./stage-voice.css";

/* The stage's captions, as drawn: what the agent says and what the person sent, each a card. These are the cards alone, what they
 * show at a moment; when they come and go is their callers' (CallStage's AgentBubble, PersonTurn's SentBubble), and where they
 * stand is the stage's voice layer's (StageVoice; stage-voice.css draws them), so the catalogue draws exactly what the stage does.
 * The person's open turn between them is the TurnPill, the one the transcript shares.
 *
 * `look`: what they wear. The room's stage, the lower third (decided 2026-12-03): one dark box at the stage's foot for both
 * speakers, two lines a page, no names (the person's words keep apart by their lila); the desktop card (its docked cards and its
 * picture of the stage), today's white cards under the creature, the reply's tail up to it, three lines a page. */

/** What a stage's captions wear: the room's stage, the lower third; the desktop card, today's white cards (its own look, the default
 *  here). The stage's voice layer says the lower third (StageVoice, `data-look`), which stage-voice.css reads. */
export type CaptionsLook = "card" | "lower-third";

/** How many lines of the agent's reply a look shows at a time, a page at a time (PagedText); what the person sent is cut at as many.
 *  The one place that says it: the stylesheet reads it off the cards. */
export const replyLines = (look: CaptionsLook) => look === "lower-third" ? 2 : 3;

/** The agent's reply: a page of lines at a time (PagedText, following the last word heard), its words lit as the voice says them
 *  (LitText), and a tail up to the creature over it (`tail`: today's card under the creature; none docked, nor in the lower third).
 *  `leaving`: it lifts away (its time over, a newer turn over it). Never read: the transcript is the reply's text for assistive tech,
 *  and the stage says the agent's state. */
export function AgentCaption({ text, spoken, leaving = false, tail = true, look = "card" }: { text: string; spoken: number; leaving?: boolean; tail?: boolean;
  look?: CaptionsLook }) {
  return (
    <div className="vcap card agent" data-leaving={leaving || undefined} aria-hidden="true" translate="no">
      <PagedText measure={text} follow=".lit-heard" lines={replyLines(look)} fixed>
        <LitText text={text} spoken={spoken} />
      </PagedText>
      {tail && look === "card" && <BalloonTail shape="card" />}
    </div>
  );
}

/** What the person sent: its first lines (three, two in the lower third), an ellipsis where it is cut, and the delivery mark the
 *  transcript draws (a status this version has no words for draws none). `leaving`: it lifts away. */
export function SentCaption({ text, delivery, leaving = false, boxRef, look = "card" }: { text: string; delivery?: string; leaving?: boolean; boxRef?: Ref<HTMLDivElement>;
  look?: CaptionsLook }) {
  const receipt = delivery && receiptView(delivery).label ? delivery : null;
  return (
    <div ref={boxRef} className="vcap card person sent" data-leaving={leaving || undefined} translate="no"
      style={look === "card" ? undefined : { "--vcap-lines": replyLines(look) } as CSSProperties}>
      <span className="vcap-said"><span>{text}</span></span>
      {receipt && <TranscriptReceipt state={receipt} className="chat-receipt vcap-receipt" />}
    </div>
  );
}
