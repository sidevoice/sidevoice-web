import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { receiptView } from "../../state/room-session-state.js";
import { TranscriptReceipt } from "../conversation/MessageBubble";
import { takeTurn } from "../conversation/turn-handover";
import { BalloonTail } from "./BalloonTail";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import "./stage-voice.css";

/* The stage's captions, as drawn: what the agent says and what the person sent, each a card. These are the cards alone, what they
 * show at a moment; when they come and go is their callers' (CallStage's AgentBubble, PersonTurn's SentBubble), and where they
 * stand is the stage's voice layer's (StageVoice; stage-voice.css draws them), so the catalogue draws exactly what the stage does.
 * The person's open turn between them is the TurnPill, the one the transcript shares.
 *
 * `look`: what they wear (stage-voice.css). The room's stage, `page` (decided 2026-12-22): large ink straight on the page for both
 * speakers, two lines a page, no box, no names (the person's words keep apart by their violet). The desktop app's floating card
 * stands over whatever is on the screen, so its words keep a surface, the transcript's bubbles (the same tokens): its avatar as the
 * `lower-third`, one width for both, two lines; its title card and its picture of the stage `card`, the reply's tail up to the
 * creature, three. */

/** What the captions wear: ink on the page (the room's stage), the lower third (the card's avatar), or the cards (the default
 *  here). The layer that holds them says it too (`data-look`), which stage-voice.css reads. */
export type CaptionsLook = "card" | "lower-third" | "page";

/** How many lines of the agent's reply a look shows at a time, a page at a time (PagedText); what the person sent is cut at as many.
 *  The one place that says it: the stylesheet reads it off the cards. */
export const replyLines = (look: CaptionsLook) => look === "card" ? 3 : 2;

/** The agent's reply: a page of lines at a time (PagedText, following the last word heard), its words lit as the voice says them
 *  (LitText), and a tail up to the creature over it (`tail`: today's card under the creature; none docked, nor in the other looks).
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

/** What the person sent: its first lines (replyLines), an ellipsis where it is cut, and the delivery mark the
 *  transcript draws (a status this version has no words for draws none). `leaving`: it lifts away. */
export function SentCaption({ text, delivery, leaving = false, look = "card" }: { text: string; delivery?: string; leaving?: boolean;
  look?: CaptionsLook }) {
  const receipt = delivery && receiptView(delivery).label ? delivery : null;
  // It grows out of the pill it was, where there was one.
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (card.current && !leaving) takeTurn(card.current); }, []);
  return (
    <div ref={card} className="vcap card person sent" data-leaving={leaving || undefined} translate="no"
      style={look === "card" ? undefined : { "--vcap-lines": replyLines(look) } as CSSProperties}>
      <span className="vcap-said"><span>{text}</span></span>
      {receipt && <TranscriptReceipt state={receipt} className="chat-receipt vcap-receipt" />}
    </div>
  );
}
