import type { CSSProperties, Ref } from "react";
import { receiptView } from "../../state/room-session-state.js";
import { TranscriptReceipt } from "../conversation/MessageBubble";
import { BalloonTail } from "./BalloonTail";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import { namesSpeaker, replyLines, type CaptionsLook } from "../../lib/captions-look";
import "./stage-voice.css";

/* The stage's captions, as drawn: what the agent says and what the person sent, each a card under the creature (StageVoice
 * lays them, stage-voice.css draws them). These are the cards alone, what they show at a moment; when they come and go is
 * their callers' (CallStage's AgentBubble, PersonTurn's SentBubble), so the catalogue draws exactly what the stage does
 * (Product/Call/Captions). The person's open turn between them is the TurnPill, the one the transcript shares.
 *
 * `look`: the captions' look the stage draws (lib/captions-look.ts, an open decision; today's by default): how many lines a page
 * holds and how it moves on, and whether the speaker is named over the words (`speaker`, the lower third's coloured name); the
 * rest of a look is its paint and its place (stage-voice.css, by the stage's voice layer's data-look). */

/** The speaker's name over their words, where the look names them: unread (the transcript says who said what). */
function Speaker({ name }: { name?: string }) {
  return name ? <span className="vcap-speaker" aria-hidden="true">{name}</span> : null;
}

/** The agent's reply: three lines at a time (PagedText, a page at a time, following the last word heard), its words lit as the
 *  voice says them (LitText), and a tail up to the creature over it (`tail`: none where no creature is over it, docked on the
 *  desktop card). `leaving`: it lifts away (its time over, a newer turn over it). Never read: the transcript is the reply's
 *  text for assistive tech, and the stage says the agent's state. */
export function AgentCaption({ text, spoken, leaving = false, tail = true, look = "current", speaker }: { text: string; spoken: number; leaving?: boolean; tail?: boolean;
  look?: CaptionsLook; speaker?: string }) {
  const { lines, turn } = replyLines(look);
  return (
    <div className="vcap card agent" data-leaving={leaving || undefined} aria-hidden="true" translate="no">
      {namesSpeaker(look) && <Speaker name={speaker} />}
      <PagedText measure={text} follow=".lit-heard" lines={lines} turn={turn} fixed>
        <LitText text={text} spoken={spoken} />
      </PagedText>
      {tail && <BalloonTail shape="card" />}
    </div>
  );
}

/** What the person sent: its first three lines (two in the looks that page two), an ellipsis where it is cut, and the delivery
 *  mark the transcript draws (a status this version has no words for draws none). `leaving`: it lifts away. In the balloon look
 *  its tail points out of the tile's corner, toward the person, off the picture. */
export function SentCaption({ text, delivery, leaving = false, boxRef, look = "current", speaker }: { text: string; delivery?: string; leaving?: boolean; boxRef?: Ref<HTMLDivElement>;
  look?: CaptionsLook; speaker?: string }) {
  const receipt = delivery && receiptView(delivery).label ? delivery : null;
  return (
    <div ref={boxRef} className="vcap card person sent" data-leaving={leaving || undefined} translate="no"
      style={look === "current" ? undefined : { "--vcap-lines": replyLines(look).lines } as CSSProperties}>
      {namesSpeaker(look) && <Speaker name={speaker} />}
      <span className="vcap-said"><span>{text}</span></span>
      {receipt && <TranscriptReceipt state={receipt} className="chat-receipt vcap-receipt" />}
      {look === "bubble" && <BalloonTail shape="card" />}
    </div>
  );
}
