import { Children, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { VisuallyHidden } from "./VisuallyHidden";

/* The pieces of a flow that goes step by step (the first-run setup, pairing a machine): where it stands, its actions, and
 * the steps the person follows somewhere else. Look: styles/setup.css. */

export type ProgressStepsProps = Omit<HTMLAttributes<HTMLOListElement>, "children"> & {
  /** What the bar is, for assistive technology. */
  label: string;
  /** Each part's name, in order; said, never drawn. */
  steps: string[];
  /** The part the person is on. */
  current: number;
  /** Everything is done: the last part turns mustard, drawn in once. */
  complete?: boolean;
};

/** Where a flow stands, as a bar of as many parts as it has: done and current lit. */
export function ProgressSteps({ label, steps, current, complete = false, className, ...props }: ProgressStepsProps) {
  return <ol {...props} className={cn("ui-progress-steps", className)} data-complete={complete || undefined} aria-label={label}>
    {steps.map((step, index) => <li key={step} data-state={index < current ? "done" : index === current ? "current" : "next"}
      aria-current={index === current ? "step" : undefined}><VisuallyHidden>{step}</VisuallyHidden></li>)}
  </ol>;
}

export type ActionBarProps = HTMLAttributes<HTMLElement> & {
  /** Always one line: Back, why it waits (cut short), then its actions. */
  single?: boolean;
};

/* A step's footer: its actions at the end, one of them primary. What a child is says `data-bar`: "back" at the start (its
 * words in a `data-bar="back-label"` span, which a narrow one-line bar keeps for assistive tech only), "quiet" the second
 * way on, "reason" why the primary waits, "note" a line about the choice, "slot" where a form elsewhere sends its button.
 * The bar is narrowed by a container named `setup` around it. With no button, it is not there. */
export function ActionBar({ single = false, className, ...props }: ActionBarProps) {
  return <footer {...props} className={cn("ui-action-bar", className)} data-single={single || undefined} />;
}

/** Numbered things to do, in order, each with what it takes (a command to copy). */
export function NumberedSteps({ className, children, ...props }: HTMLAttributes<HTMLOListElement> & { children: ReactNode }) {
  return <ol {...props} className={cn("ui-numbered-steps", className)}>{Children.map(children, (child) => <li>{child}</li>)}</ol>;
}
