import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "../lib/cn";

type Named = { label: string; "aria-labelledby"?: never } | { label?: never; "aria-labelledby": string };

export type ScrollAreaProps = Omit<HTMLAttributes<HTMLDivElement>, "role" | "tabIndex" | "aria-label" | "aria-labelledby"> & Named;

/* A region that scrolls by itself inside the page (M1 §4 ScrollArea): a log, a wide table. A keyboard reaches it, so its arrows,
 * Page Up/Down and Home/End scroll it where nothing in it takes focus; a region, named (`label`, or the id of what names it), so
 * assistive technology says what it is as it gets there. Its scroll stays in it, never carrying on into the page. Its size, edge
 * and ground are its place's. Look: styles/components.css. */
export const ScrollArea = forwardRef<HTMLDivElement, ScrollAreaProps>(function ScrollArea({ label, className, ...props }, ref) {
  return <div ref={ref} role="region" tabIndex={0} aria-label={label} {...props} className={cn("ui-scroll-area", className)} />;
});
