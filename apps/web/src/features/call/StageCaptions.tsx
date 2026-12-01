import type { Ref } from "react";
import { receiptView } from "../../state/room-session-state.js";
import { TranscriptReceipt } from "../conversation/MessageBubble";
import { BalloonTail } from "./BalloonTail";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import "./stage-voice.css";

/* The stage's captions, as drawn: what the agent says and what the person sent, each a card under the creature (StageVoice
 * lays them, stage-voice.css draws them). These are the cards alone, what they show at a moment; when they come and go is
 * their callers' (CallStage's AgentBubble, PersonTurn's SentBubble), so the catalogue draws exactly what the stage does
 * (Product/Call/Captions). The person's open turn between them is the TurnPill, the one the transcript shares. */

/** The agent's reply: three lines at a time (PagedText, a page at a time, following the last word heard), its words lit as the
 *  voice says them (LitText), and a tail up to the creature over it (`tail`: none where no creature is over it, docked on the
 *  desktop card). `leaving`: it lifts away (its time over, a newer turn over it). Never read: the transcript is the reply's
 *  text for assistive tech, and the stage says the agent's state. */
export function AgentCaption({ text, spoken, leaving = false, tail = true }: { text: string; spoken: number; leaving?: boolean; tail?: boolean }) {
  return (
    <div className="vcap card agent" data-leaving={leaving || undefined} aria-hidden="true" translate="no">
      <PagedText measure={text} follow=".lit-heard" lines={3} turn="page" fixed>
        <LitText text={text} spoken={spoken} />
      </PagedText>
      {tail && <BalloonTail shape="card" />}
    </div>
  );
}

/** What the person sent: its first three lines, an ellipsis where it is cut, and the delivery mark the transcript draws
 *  (a status this version has no words for draws none). `leaving`: it lifts away. */
export function SentCaption({ text, delivery, leaving = false, boxRef }: { text: string; delivery?: string; leaving?: boolean; boxRef?: Ref<HTMLDivElement> }) {
  const receipt = delivery && receiptView(delivery).label ? delivery : null;
  return (
    <div ref={boxRef} className="vcap card person sent" data-leaving={leaving || undefined} translate="no">
      <span className="vcap-said"><span>{text}</span></span>
      {receipt && <TranscriptReceipt state={receipt} className="chat-receipt vcap-receipt" />}
    </div>
  );
}
