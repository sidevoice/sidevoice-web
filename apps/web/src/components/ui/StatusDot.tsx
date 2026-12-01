import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn";
import type { DottedStatus } from "./status";

/** What an agent is doing (styles/tokens.css `--sv-state-*`): the agent's own palette, for agent states only. */
export type AgentStateKind = "listening" | "speaking" | "working" | "attention" | "muted" | "idle" | "offline";

/** Two families and a mark: an agent's state; a live state's meaning (components/ui/status.ts: connected, disconnected,
 *  attention, error), whose colours are the `--sv-status-*` tokens; and the accent, which means new (never a state). */
export type StatusDotKind = AgentStateKind | DottedStatus | "accent";

export type StatusDotProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  kind: StatusDotKind;
  /** 6 / 8 / 10 / 12 px. */
  size?: "xs" | "sm" | "md" | "lg";
  /** A 2px ring in the ground behind it (`--dot-ring`), drawn as a shadow: the dot keeps its size and sits apart from what it marks. */
  ring?: boolean;
  /** Working blinks (1.2 s); a live listening dot may pulse. Still under reduced motion. */
  live?: "blink" | "pulse" | false;
};

/* A small round mark that says a state (ds-polish/status-dot.md). Never alone: words beside it or in the accessible
 * name say the same, so it is hidden from assistive technology. Attention (mostaza, 2.1:1 on white) has an inset edge in
 * the warning's ink at every size, so its boundary reaches 3:1. */
export function StatusDot({ kind, size = "sm", ring = false, live = false, className, ...props }: StatusDotProps) {
  return <span aria-hidden className={cn("ui-dot", className)} data-kind={kind} data-size={size} data-ring={ring || undefined} data-live={live || undefined} {...props} />;
}
