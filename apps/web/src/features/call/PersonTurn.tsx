import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationView } from "../../state/room-types";
import { CancelTurn } from "../conversation/MessageBubble";
import { PAGE_MS } from "./PagedText";
import { SENT_LEAVING_MS, useSentTurns, type SentTurn } from "./speech-reading";
import { TurnAnnouncer } from "./TurnAnnouncer";
import { TurnPill } from "../conversation/TurnPill";
import { dropTurns } from "../conversation/turn-handover";
import { SentCaption, type CaptionsLook } from "./StageCaptions";

/* The person's turn among the stage's cards (the room's in its captions' row; the desktop card's under the creature).
 * While they speak and while it is transcribed, the TurnPill where their words will come: the voice's bars, and the × to take the
 * turn back (pressing it lifts the pill away). Once transcribed, what was sent pops out of it as a card of their own (SentCaption),
 * cut to its lines, for PAGE_MS, then lifts away: it says the words were heard right, in time to take them back, and the transcript
 * has them all. Speaking again, or the agent's reply taking the stage, sends it away at once; never queued, so the new pill says
 * at once that they are heard.
 * `captions`: what the cards wear (StageCaptions); their paint and place
 * are stage-voice.css's, here only how many lines what was sent shows. */

/** One turn sent, on its own clock: shown PAGE_MS, then leaving for SENT_LEAVING_MS, then done. `cut`: something newer took its
 *  place — it leaves at once. `away`: not drawn (another conversation is on the stage, or only the agent's captions show); its
 *  clock goes on unseen. */
function SentBubble({ turn, delivery, cut, away, onDone, captions }: { turn: SentTurn; delivery?: string; cut: boolean; away: boolean;
  onDone: (key: string) => void; captions?: CaptionsLook }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (leaving) return;
    const next = window.setTimeout(() => setLeaving(true), PAGE_MS);
    return () => window.clearTimeout(next);
  }, [leaving]);
  useEffect(() => { if (cut) setLeaving(true); }, [cut]);
  useEffect(() => {
    if (!leaving) return;
    const next = window.setTimeout(() => onDone(turn.key), SENT_LEAVING_MS);
    return () => window.clearTimeout(next);
  }, [leaving]);
  if (away) return null;
  // Sent can no longer be taken back: what it shows instead is that it got there, as the transcript's checks say.
  return <SentCaption text={turn.text} delivery={delivery} leaving={leaving} look={captions} />;
}

/** The person's turn on the stage: the pill while they speak and while it is transcribed; once transcribed, what is sent, for its
 *  moment, then it lifts away. */
export function PersonTurn({ conversation, cut: over = false, captions = "card", unseen = false, frozen = false }: { conversation: ConversationView;
  /** Something newer took the stage's place for it (the agent's reply): what was sent lifts away. */
  cut?: boolean;
  /** What the cards wear (StageCaptions). */
  captions?: CaptionsLook;
  /** Only the agent's captions show (state/captions.ts): nothing drawn, the clocks kept (what is sent goes on its own time, unseen)
   *  and the turn still announced to a screen reader. */
  unseen?: boolean;
  /** Do not read the microphone; for static copies such as the catalogue. */
  frozen?: boolean }) {
  const pending = !!conversation.pendingText || !!conversation.pendingPhase;
  const { turns, done } = useSentTurns(conversation);
  const taken = useTakenBack(pending);
  // Its copy is its conversation's (turn-handover.ts).
  useLayoutEffect(() => dropTurns, [conversation.thread]);
  if (!pending && !turns.length && !taken.leaving) return null;
  const transcribing = conversation.pendingPhase === "transcribing";
  return <>
    {turns.map((turn) => <SentBubble key={turn.key} turn={turn} onDone={done} captions={captions}
      delivery={conversation.messages.find((message) => message.role === "user" && (message.segment ?? String(message.time)) === turn.key)?.delivery} cut={pending || over} away={unseen || turn.thread !== conversation.thread} />)}
    {unseen && pending && <TurnAnnouncer phase={conversation.pendingPhase} />}
    {!unseen && (pending || taken.leaving) && (
      // The one TurnPill (the transcript's is the same): five bars following the voice, and blinking while transcribed; the announcer
      // beside them says "Transcribing" to a screen reader, once. No visible word.
      <TurnPill key={"live-" + taken.round} className="vcap person pill" size="stage" bare={captions === "page"} phase={transcribing ? "transcribing" : "listening"} frozen={frozen} data-leaving={taken.leaving || undefined}
        action={(conversation.pendingCancellable || taken.leaving) && <CancelTurn disabled={taken.leaving} onCancel={taken.take} />}>
        <TurnAnnouncer phase={conversation.pendingPhase} />
      </TurnPill>
    )}
  </>;
}

/** The turn taken back: its pill stays, lifting away, for SENT_LEAVING_MS after the × is pressed, whatever the room does with the
 *  turn meanwhile; a new turn after it starts a new pill (`round`). */
function useTakenBack(pending: boolean) {
  const [leaving, setLeaving] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!leaving) return;
    const next = window.setTimeout(() => { setLeaving(false); setRound((n) => n + 1); }, SENT_LEAVING_MS);
    return () => window.clearTimeout(next);
  }, [leaving]);
  // Speaking again before it has gone: the new turn's pill comes in at once, the one taken back gone.
  const was = useRef(pending);
  useEffect(() => {
    if (pending && !was.current && leaving) { setLeaving(false); setRound((n) => n + 1); }
    was.current = pending;
  }, [pending, leaving]);
  return { leaving, round, take: () => setLeaving(true) };
}
