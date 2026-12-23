import { createContext, memo, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { avatarFor } from "../avatar/avatar-spec";
import { stillAvatar } from "../avatar/avatar-state";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { translator } from "../../i18n/translator";
import { speakerName } from "./group-messages";
import { DraftBubble, OpenTurn, WorkingRow } from "./LiveRows";
import type { BubblePosition } from "./Bubble";
import { MessageBubble } from "./MessageBubble";
import { UnheardMark } from "./UnheardMark";
import { hearingOf } from "./UnheardReply";
import { FOLD_LINES, lineCount } from "./FoldedText";
import { dropTurns, takeTurn } from "./turn-handover";
import type { LiveRow, RunView } from "./transcript-blocks";

/** The agent's face in the transcript ('overflow', T37, T41): its whole creature, 44px, no frame, a soft drop shadow,
 *  standing in the gutter beside the top of its run. Drawn from its own render (the rig's
 *  still face, creature/host.ts drawFace), never cropped from the stage, and never blank (T40): asked for at once, its
 *  outline standing in until it is painted (CharacterAvatar immediate). A run from no known conversation has no face:
 *  the face takes no room, so its messages keep the same edge as every other run of the agent. */
function RunFace({ thread }: { thread: string }) {
  return <span className="chat-face" aria-hidden="true">
    <CharacterAvatar spec={avatarFor(thread)} state={stillAvatar("present")} size="small" immediate />
  </span>;
}

/** Whether a row drawn now has just arrived, as MessageList says for each drawing: it rises into its place (transcript.css
 *  data-arrived). `after`: what of the person's stood at the foot until this drawing and is now their message: their open turn, whose
 *  bubble the message goes on in, so only its words come in; or their draft, whose words it already had, so nothing does.
 *  A ref, read as a row mounts, so it draws nothing when it changes. */
export const TranscriptShown = createContext<{ readonly current: boolean; readonly after?: "turn" | "draft" | null }>({ current: false });

/** How long a row that arrived keeps saying so: past its rise (transcript.css tr-arrive, 220ms). */
export const ARRIVED_MS = 400;

/** One message's row in the run: marked as arrived for its rise when it came while the transcript was shown. */
function MessageRow({ mine = false, children }: { mine?: boolean; children: ReactNode }) {
  const shown = useContext(TranscriptShown);
  const [arrived, setArrived] = useState<boolean | "turn">(() => mine && shown.after ? shown.current && shown.after === "turn" && "turn" : shown.current);
  // What their open turn becomes grows out of its pill; not one that folds (FoldedText), which has not yet: it takes the pill's place at once.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bubble = arrived === "turn" && row.current?.querySelector<HTMLElement>(":scope > .chat-bubble");
    if (!bubble) return;
    const text = bubble.querySelector<HTMLElement>(".chat-text");
    if (text && lineCount(text) > FOLD_LINES) dropTurns(); else takeTurn(bubble);
  }, []);
  useEffect(() => {
    if (!arrived) return;
    const timer = setTimeout(() => setArrived(false), ARRIVED_MS);
    return () => clearTimeout(timer);
  }, [arrived]);
  return <div ref={row} className="chat-message-row" data-arrived={arrived || undefined}>{children}</div>;
}

function LiveRowView({ row, position }: { row: LiveRow; position: BubblePosition }) {
  if (row.kind === "working") return <WorkingRow position={position} />;
  if (row.kind === "turn") return <OpenTurn phase={row.phase} cancellable={row.cancellable} />;
  return <DraftBubble text={row.text} cancellable={row.cancellable} />;
}

/* A run of one side's messages, as a chat app draws it (2026-10-11): the agent's at the left, every message of the run at
 * one edge and its face once, beside its top; the person's at the right, their bubbles tucked toward them. Drawn again only when what it shows changed
 * (`sig`, transcript-blocks.ts): the live turn moving on never draws the runs above it again, and the face stays put as
 * its run grows. */
export const MessageGroup = memo(function MessageGroup({ run }: { run: RunView; sig: string }) {
  const t = translator();
  const total = run.messages.length + run.live.length;
  const position = (index: number): BubblePosition => total === 1 ? "only" : index === 0 ? "first" : index === total - 1 ? "last" : "middle";
  return (
    <section className="message-group" data-role={run.role} data-joined={run.joined || undefined} aria-label={t("messages.group", { name: speakerName(run, t) })}>
      {run.messages.map((message, index) => (
        <MessageRow key={message.segment || `${message.time}-${index}`} mine={message.role === "user"}>
          {hearingOf(message).kind === "never" ? <UnheardMark message={message} position={position(index)} /> : <MessageBubble message={message} position={position(index)} />}
        </MessageRow>
      ))}
      {run.live.map((row, index) => (
        <MessageRow key={"live-" + row.kind}><LiveRowView row={row} position={position(run.messages.length + index)} /></MessageRow>
      ))}
      {run.role === "assistant" && run.thread && <RunFace thread={run.thread} />}
    </section>
  );
}, (before, after) => before.sig === after.sig);
