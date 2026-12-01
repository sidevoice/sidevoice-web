import { collisionPadding } from "../lib/safe-area";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { cn } from "../lib/cn";
import { overlayContainer, useOverlayPortal } from "./Tooltip";

/* A small panel anchored to what opened it: a few lines and an action, not a dialog. It closes on Escape, on a click
 * outside, or from inside (`PopoverClose`); focus goes into it and back to its trigger. Or, with `anchor` for a
 * trigger, it is drawn beside something that is not what opens it (a menu's item opens it, or a button that changes
 * once it is used): it opens by `open`, and focus goes back where its opener puts it. With `open`, the caller holds
 * it, and a close asks `onOpenChange(false)` first, which may keep it open (while what it shows can't be left). */
interface PopoverProps {
  /** What opens it, and what it is drawn beside. */
  trigger?: ReactElement;
  /** Instead of a trigger: what it is drawn beside; it opens by `open`. */
  anchor?: ReactElement;
  label: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function Popover({ trigger, anchor, label, side = "top", align = "start", open: held, onOpenChange, className, children }: PopoverProps) {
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
        <PopoverPrimitive.Content className={cn("ui-popover", className)} side={side} align={align} sideOffset={8} collisionPadding={collisionPadding()} aria-label={label}>
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export const PopoverClose = PopoverPrimitive.Close;

/** The popover's surface drawn where it is put, open and still, with no trigger: the catalogue's specimens and side-by-side
 *  comparisons (an open popover floats over the page, and closes when another takes the focus). It wears what an open one
 *  wears, the branding look included; `className` is the product panel's own (its width, its padding). */
export function PopoverSurface({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className={cn("ui-popover", "ui-popover--still", className)}>{children}</div>;
}

/* How a popover is branded is an open A/B (V5, operator 2026-12-01: "try subtle branding"): A ("plain", today, the default)
 * the raised surface alone; B ("edge") a 2px accent edge along its top, following its corners; C ("tint") a faint wash of
 * the accent's soft partner at its top, fading out by its foot. Every popover reads it, the product's own panels on
 * `.ui-popover` included (ui/styles/components.css), from `data-sv-popover` on any ancestor: the page's root
 * (`applyPopoverLook`; the app follows its variants store, the catalogue its toolbar's "Popover" switch), or a part that shows
 * the options side by side (the nearest wins; "plain" names the default there). Deleted with whichever look loses. */
export const POPOVER_LOOKS = ["plain", "edge", "tint"] as const;
export type PopoverLook = (typeof POPOVER_LOOKS)[number];
export const POPOVER_LOOK_ATTRIBUTE = "data-sv-popover";

/** Puts `look` on `element` (the page's root); the default, "plain", takes the attribute away. */
export function applyPopoverLook(element: HTMLElement, look: PopoverLook) {
  if (look === "plain") element.removeAttribute(POPOVER_LOOK_ATTRIBUTE);
  else element.setAttribute(POPOVER_LOOK_ATTRIBUTE, look);
}
