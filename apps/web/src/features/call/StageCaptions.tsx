import { useLayoutEffect, useRef, type ComponentPropsWithRef, type CSSProperties } from "react";
import { cn } from "@sidevoice/ui";
import { receiptView } from "../../state/room-session-state.js";
import { Bubble, BubbleFoot, DeliveryMark, type Speaker } from "../conversation/Bubble";
import { takeTurn } from "../conversation/turn-handover";
import { BalloonTail } from "./BalloonTail";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import "./stage-voice.css";

/* The captions, as drawn: what the agent says and what the person sent. These are the captions alone, what they
 * show at a moment; when they come and go is their callers' (CallStage's AgentBubble, PersonTurn's SentBubble), and where they
 * stand is the stage's voice layer's (StageVoice; stage-voice.css), so the catalogue draws exactly what the stage does.
 * The person's open turn between them is the TurnPill, the one the transcript shares.
 *
 * `look`: what they stand in. The desktop app's floating card is over whatever is on the screen, so there they are the transcript's
 * bubbles (Bubble), with what is a caption's own inside: the reply a page at a time, lit as it is said; the person's words cut at as many
 * lines. Its avatar shows two (`lower-third`); its title card and its picture of the stage three, the reply's with a tail up to the
 * creature (`card`). The room's stage writes them straight on the page (`page`, decided 2026-12-22): the same contents, large, with no box. */

/** Bubbles, three lines a page or two, or ink on the page. The layer that holds them says it too (`data-look`), which stage-voice.css
 *  reads. */
export type CaptionsLook = "card" | "lower-third" | "page";

/** How many lines of the agent's reply a look shows at a time, a page at a time (PagedText); what the person sent is cut at as many.
 *  The one place that says it: the stylesheet reads it off the cards. */
export const replyLines = (look: CaptionsLook) => look === "card" ? 3 : 2;

/** One caption: a bubble, or on the page nothing round it. */
function Caption({ speaker, look, className, ...rest }: ComponentPropsWithRef<"div"> & { speaker: Speaker; look: CaptionsLook }) {
  const own = { ...rest, className: cn("vcap", speaker, className), translate: "no" as const };
  return look === "page" ? <div {...own} /> : <Bubble {...own} speaker={speaker} />;
}

/** The agent's reply: a page of lines at a time (PagedText, following the last word heard), its words lit as the voice says them
 *  (LitText), and a tail up to the creature over it (`tail`: the picture's, under the creature; none docked, nor in the other looks).
 *  `leaving`: it lifts away (its time over, a newer turn over it). Never read: the transcript is the reply's text for assistive tech,
 *  and the stage says the agent's state. */
export function AgentCaption({ text, spoken, leaving = false, tail = true, look = "card" }: { text: string; spoken: number; leaving?: boolean; tail?: boolean;
  look?: CaptionsLook }) {
  return (
    <Caption speaker="agent" look={look} data-leaving={leaving || undefined} aria-hidden="true">
      <PagedText measure={text} follow=".lit-heard" lines={replyLines(look)} fixed>
        <LitText text={text} spoken={spoken} />
      </PagedText>
      {tail && look === "card" && <BalloonTail shape="card" />}
    </Caption>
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
    <Caption ref={card} speaker="person" look={look} className="sent" data-leaving={leaving || undefined} style={{ "--vcap-lines": replyLines(look) } as CSSProperties}>
      <span className="vcap-said">{text}</span>
      {receipt && <BubbleFoot><DeliveryMark state={receipt} /></BubbleFoot>}
    </Caption>
  );
}
