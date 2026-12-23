import { TurnPill } from "./TurnPill";
import { StatusDot, Text } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { CancelTurn, type BubblePosition } from "./MessageBubble";

/** The conversation working on the person's turn ('label', T51, T52): a quiet row in the agent's run, "Working…", led by the
 *  conversations' own working dot (a StatusDot sm, working, blinking 1.2 s; still under reduced motion, with its halo), then the
 *  word and one static ellipsis, in place of the thinking dots. */
export function WorkingRow({ position }: { position: BubblePosition }) {
  const t = translator();
  return <div className="chat-bubble working" data-role="assistant" data-position={position} role="status" aria-label={t("messages.thinking")}>
    <span className="working-label" aria-hidden="true">
      <StatusDot className="state-dot" kind="working" size="sm" live="blink" /><Text as="span">{t("messages.working")}…</Text>
    </span>
  </div>;
}

/** The person's open turn without STT streaming, as today (T36: it sits where the words will come): the pill, its lines following
 *  their voice while they speak and lying as text while it is transcribed (a screen reader hears "Transcribing" once, from the stage's
 *  announcer: these are labelled, not live), and the × that takes it back while that can be done. The words come as the message, once
 *  sent, which grows out of it. */
export function OpenTurn({ phase, cancellable }: { phase: "listening" | "transcribing"; cancellable: boolean }) {
  return <TurnPill className="chat-bubble" data-role="user" phase={phase} action={cancellable && <CancelTurn />} />;
}

/** What the person is saying, still open, before it is sent: their words in a draft bubble, and the × while it can be
 *  taken back. */
export function DraftBubble({ text, cancellable }: { text: string; cancellable: boolean }) {
  return <div className="chat-bubble" data-role="user" data-position="only" data-draft="true">
    <span>{text}</span>
    {cancellable && <CancelTurn />}
  </div>;
}
