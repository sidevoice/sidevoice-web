import { forwardRef, useEffect, useImperativeHandle, useRef, type HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type ScrimProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "onClick" | "aria-hidden"> & {
  /** Drawn over the page and taking presses; closed, faded out and letting them through. */
  open: boolean;
  /** A press on it: what closes the sheet it dims the page for. */
  onDismiss(): void;
};

/* The dimmed page behind a sheet that slides over it (M1 §4 Scrim): the transcript over the call on a phone, the conversations'
 * column over the room. A press on it closes the sheet, as Escape and the sheet's own close do; it is the pointer's way only,
 * so it is hidden from assistive technology and never takes focus (the sheet's close button is the keyboard's). A press is
 * one that began on it too: the tap that closes a menu over the sheet starts while the page takes no pointer events, and
 * only its click, the events back by then, reaches the scrim. It covers the window; when it is drawn at all, and its place in
 * the stack, are its page's. It keeps its element while closed, so its fade runs both ways and a drag can dim it by hand
 * (`ref`). Look and motion: styles/components.css. */
export const Scrim = forwardRef<HTMLDivElement, ScrimProps>(function Scrim({ open, onDismiss, className, ...props }, ref) {
  const node = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => node.current!);
  const began = useRef(false);
  // Read on the document, so a press that began anywhere else is known to have.
  useEffect(() => {
    if (!open) return;
    began.current = false;
    const down = (event: Event) => { began.current = event.target === node.current; };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]);
  return <div ref={node} {...props} className={cn("ui-scrim", className)} data-open={open || undefined} aria-hidden="true"
    onClick={() => { if (began.current) onDismiss(); }} />;
});
