import { useRef } from "react";
import { CopyButton, Text, type CopyFeedback } from "@sidevoice/ui/primitives";
import { SidevoiceMark } from "@sidevoice/ui/icons";
import "./agent-message.css";

/* The phrase to say to an agent, as a command palette's line: the Sidevoice mark at its start, the phrase in the text
 * colour, and its copy button at the end, vertically centred — the landing's message for the agent (its How it works step
 * 3), which the operator chose for the app (2026-11-08). One line where it fits, balanced over two where it does not. It
 * copies with the CopyButton (a ✓ and Copied over it, the word said to a screen reader, the text selected when the
 * clipboard refuses). The button is quiet until the pointer is over the line or the keyboard is on the button, and in its
 * own look on a touch screen: that is the stylesheet's alone, so the button is always there, in the tab order and named.
 * The phrase is a Text at the lg step, medium, in the text's ink (over a popover's muted paragraphs too). */
export function AgentMessage({ text, label, feedback }: { text: string; label: string; feedback?: CopyFeedback }) {
  const phrase = useRef<HTMLParagraphElement>(null);
  return (
    <div className="agent-message">
      <blockquote className="agent-message-box">
        <SidevoiceMark className="agent-message-mark" size={20} />
        <Text size="lg" weight="medium" tone="default" className="agent-message-text" ref={phrase}>{text}</Text>
      </blockquote>
      <CopyButton text={text} label={label} feedback={feedback} target={phrase} />
    </div>
  );
}
