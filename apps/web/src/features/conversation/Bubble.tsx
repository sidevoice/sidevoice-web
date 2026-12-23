import type { ComponentPropsWithRef, ReactNode } from "react";
import { IconSwap, Tooltip } from "@sidevoice/ui/primitives";
import { PendingIcon, ReadTicksIcon, SentTickIcon, UncertainIcon } from "@sidevoice/ui/icons";
import { cn } from "@sidevoice/ui";
import { receiptView } from "../../state/room-session-state.js";
import { uiLocale } from "../../i18n/locale";
import "./bubble.css";

/* The chat's bubble: the one box what is said stands in, wherever it stands in one. The transcript's messages, the person's open turn
 * (TurnPill) and the floating card's captions (StageCaptions) are this element with their words inside; its fill, ink, edge, corners,
 * padding and type are bubble.css's, by who speaks. A place gives it its size (`--bubble-fs`, `--bubble-line`), its room and, where it
 * floats, a shadow, and paints nothing. */

/** Where a bubble is in its run: the ones after the first are tucked at their top too. */
export type BubblePosition = "only" | "first" | "middle" | "last";
export type Speaker = "agent" | "person";

type BubbleProps = ComponentPropsWithRef<"div"> & { speaker: Speaker; position?: BubblePosition;
  /** A message's own element, where it is one of a list to read. */
  as?: "div" | "article" };

export function Bubble({ speaker, position, as = "div", className, ...rest }: BubbleProps) {
  const Box = as as "div";
  return <Box {...rest} className={cn("chat-bubble", className)} data-role={speaker === "person" ? "user" : "assistant"} data-position={position} />;
}

/** What closes a bubble, small and quiet at its foot after the words: the time, the replay, the delivery mark. */
export function BubbleFoot({ children }: { children: ReactNode }) {
  return <span className="chat-meta">{children}</span>;
}

/** Which mark a delivery status wears: on its way, sent, read, or in doubt (failed); none for a status this version does
 *  not know (sidevoice-core#112). */
function receiptMark(state: string) {
  return state === "read" ? "read" : state === "delivered" || state === "unconfirmed" ? "sent"
    : state === "pending" || state === "sending" ? "pending" : state === "uncertain" || state === "not_sent" ? "doubt" : null;
}

/** The delivery mark (T42): read, the two ticks in the accent; delivered, one in the time's grey; on its way, the clock; failed or in
 *  doubt, the warning. A status this version does not know (sidevoice-core#112) has none. One mark turns into
 *  the next as the message goes (IconSwap fade: the tick and the two are one drawing, so the second tick comes in beside
 *  the first, which holds still; the clock fades into the tick), never a swap; its place is the widest mark's, so the
 *  time beside it never moves. */
export function DeliveryMark({ state }: { state: string }) {
  const { label } = receiptView(state);
  const mark = receiptMark(state);
  if (!mark) return null;
  // Its state in words in a tooltip, on hover (no Tab stop on every message: its name says it to a screen reader); set up
  // only once hovered, for there is one on every message.
  return <Tooltip lazy content={label}><span className="chat-receipt delivery" data-state={state} aria-label={label}>
    <IconSwap motion="fade" show={mark} faces={{ pending: <PendingIcon size={12} />, sent: <SentTickIcon />, read: <ReadTicksIcon />, doubt: <UncertainIcon size={12} /> }} />
  </span></Tooltip>;
}

/** A message's time, as the interface's language writes it. */
export function MessageTime({ time }: { time: number }) {
  // The whole date and time in a tooltip, on hover (set up only once hovered, for there is one on every message), and as
  // its description, for a screen reader.
  const whole = new Date(time).toLocaleString(uiLocale());
  return <Tooltip lazy content={whole}>
    <time dateTime={new Date(time).toISOString()} aria-description={whole}>{new Date(time).toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" })}</time>
  </Tooltip>;
}
