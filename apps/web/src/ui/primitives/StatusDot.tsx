import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";
import type { DottedStatus } from "./status";

/** What an agent is doing (styles/tokens.css `--sv-state-*`, the module's): the agent's own palette, for agent states only. */
export type AgentStateKind = "listening" | "speaking" | "working" | "attention" | "muted" | "idle" | "offline";

/** Two families and a mark: an agent's state; a live state's meaning (ui/primitives/status.ts: connected, disconnected,
 *  attention, error), whose colours are the `--sv-status-*` tokens; and the accent, which means new (never a state). */
export type StatusDotKind = AgentStateKind | DottedStatus | "accent";

export type StatusDotProps = Omit<HTMLAttributes<HTMLSpanElement>, "children" | "role" | "aria-label" | "aria-hidden"> & {
  kind: StatusDotKind;
  /** 6 / 8 / 10 / 12 px. */
  size?: "xs" | "sm" | "md" | "lg";
  /** A 2px ring in the ground behind it (`--dot-ring`), drawn as a shadow: the dot keeps its size and sits apart from what it marks. */
  ring?: boolean;
  /** Working blinks (1.2 s); a live listening dot may pulse. Under reduced motion a blinking dot holds still and wears a halo
   *  of its colour instead, so it still differs from a dot that never moved. */
  live?: "blink" | "pulse" | false;
  /** Only where the dot says something no words beside it say (an unread mark, a section that needs attention): it becomes an
   *  image with this name. Without it the dot is hidden from assistive technology. */
  label?: string;
};

/* A small round mark that says a state (ds-polish/status-dot.md). Never alone: words beside it or in the accessible
 * name say the same, so it is hidden from assistive technology unless it is given a `label`. Attention (mostaza, 2.1:1
 * on white) has an inset edge in the warning's ink at every size, so its boundary reaches 3:1. Every dot of the app is
 * this one (T20: the conversations' state dot, the join step's, the floating card's unread, picker and state-line dots
 * were each drawn by hand); where it sits is the caller's. */
export function StatusDot({ kind, size = "sm", ring = false, live = false, label, className, ...props }: StatusDotProps) {
  const named = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return <span {...named} className={cn("ui-dot", className)} data-kind={kind} data-size={size} data-ring={ring || undefined} data-live={live || undefined} {...props} />;
}
