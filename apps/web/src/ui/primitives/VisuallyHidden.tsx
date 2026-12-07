import { forwardRef, type HTMLAttributes, type Ref } from "react";
import { cn } from "../lib/cn";
import { announceRole, type Announce } from "./live";

export type { Announce } from "./live";

export type VisuallyHiddenProps = HTMLAttributes<HTMLElement> & {
  as?: "span" | "div" | "p";
  /** A live region: what it says is read out as it changes, politely (a status) or at once (an alert). */
  announce?: Announce;
};

/* Words for assistive technology only (M1 §4 VisuallyHidden): in the page and read, never seen — a control's fuller name, what
 * an icon means, the state a picture shows, a live region that says what changed. Its box is a pixel clipped to nothing
 * (base.css `.sr-only`), so it takes no room and never moves what is seen. */
export const VisuallyHidden = forwardRef<HTMLElement, VisuallyHiddenProps>(function VisuallyHidden({ as = "span", announce, className, ...props }, ref) {
  const Tag = as as "span";
  return <Tag ref={ref as Ref<HTMLSpanElement>} role={announceRole(announce)} {...props} className={cn("sr-only", className)} />;
});
