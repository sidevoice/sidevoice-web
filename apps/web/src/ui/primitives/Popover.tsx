import { collisionPadding } from "../lib/safe-area";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { cn } from "../lib/cn";
import { watchScroll } from "../lib/scroll-fade";
import { SURFACE_GAP } from "../lib/surface";
import { overlayContainer, useOverlayPortal } from "./Tooltip";

/* A small panel anchored to what opened it: a few lines and an action, not a dialog. It closes on Escape, on a click
 * outside, or from inside (`PopoverClose`); focus goes into it and back to its trigger. Or, with `anchor` for a
 * trigger, it is drawn beside something that is not what opens it (a menu's item opens it, or a button that changes
 * once it is used): it opens by `open`, and focus goes back where its opener puts it. With `open`, the caller holds
 * it, and a close asks `onOpenChange(false)` first, which may keep it open (while what it shows can't be left). */
type PopoverLayout = "text" | "rows" | "list";

interface PopoverProps {
  /** What opens it, and what it is drawn beside. */
  trigger?: ReactElement;
  /** Instead of a trigger: what it is drawn beside; it opens by `open`. */
  anchor?: ReactElement;
  label: string;
  /** Its heading, first in it: a line in the text's ink, over the rest in the muted one. */
  title?: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  /** Which of its trigger's edges it lines up with. */
  align?: "start" | "end";
  /** "text" (the default): words and controls, inset 16px. "rows": a list of rows, in the surface's own 6px. "list": a
   *  head that stays (a search, a filter) over a long list that scrolls, both edge to edge. */
  layout?: PopoverLayout;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function Popover({ trigger, anchor, label, title, side = "top", align = "start", layout = "text", open: held, onOpenChange, className, children }: PopoverProps) {
  const provided = useOverlayPortal();
  // Its own open state unless the caller holds it, so it renders as it opens and finds where it is drawn
  // (overlayContainer) from what it is beside.
  const [own, setOwn] = useState(false);
  const open = held ?? own;
  const change = (next: boolean) => { if (held === undefined) setOwn(next); onOpenChange?.(next); };
  // Typed as Radix types its trigger and its anchor; it is whatever element it is beside.
  const beside = useRef<HTMLButtonElement & HTMLDivElement>(null);
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={change}>
      {anchor ? <PopoverPrimitive.Anchor asChild ref={beside as RefObject<HTMLDivElement>}>{anchor}</PopoverPrimitive.Anchor>
        : <PopoverPrimitive.Trigger asChild ref={beside as RefObject<HTMLButtonElement>}>{trigger}</PopoverPrimitive.Trigger>}
      <PopoverPrimitive.Portal container={overlayContainer(provided, beside.current)}>
        <PopoverPrimitive.Content className={cn("ui-popover", className)} data-layout={layout} side={side} align={align} sideOffset={SURFACE_GAP} collisionPadding={collisionPadding()} aria-label={label}>
          <PopoverBody>
            {title && <p className="ui-popover-title">{title}</p>}
            {children}
          </PopoverBody>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export const PopoverClose = PopoverPrimitive.Close;

/** What a popover holds: it scrolls, ending in a fade, once the room beside its trigger is too short for it. Popover and
 *  PopoverSurface draw it themselves; a panel that builds its own Radix popover on this surface draws it too. */
export function PopoverBody({ children }: { children: ReactNode }) {
  return <div className="ui-popover-body" ref={reachable}>{children}</div>;
}

/** A body of words alone that overflows takes the focus, so the keys can scroll it. */
function reachable(box: HTMLDivElement | null) {
  if (!box) return;
  return watchScroll(box, () => {
    if (box.scrollHeight - box.clientHeight > 1 && !box.querySelector("a[href], button, input, select, textarea, [tabindex]")) box.tabIndex = 0;
  });
}

/** The popover's surface drawn where it is put, open and still, with no trigger: the catalogue's specimens and side-by-side
 *  comparisons (an open popover floats over the page, and closes when another takes the focus). It wears what an open one
 *  wears, its `title` too; `className` is the product panel's own (its width, its padding). */
export function PopoverSurface({ label, title, className, layout = "text", children }: { label: string; title?: ReactNode; className?: string; layout?: PopoverLayout; children: ReactNode }) {
  return <div role="group" aria-label={label} className={cn("ui-popover", "ui-popover--still", className)} data-layout={layout}><PopoverBody>{title && <p className="ui-popover-title">{title}</p>}{children}</PopoverBody></div>;
}
