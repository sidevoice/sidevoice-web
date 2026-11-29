import { collisionPadding } from "../../lib/safe-area";
import * as ContextPrimitive from "@radix-ui/react-context-menu";
import { useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./menu-motion";
import { overlayContainer, useOverlayPortal } from "./Tooltip";

/* The same options as a row's ⋯ menu, opened with the secondary click (or a long press on touch) where the row is: the
 * system's context menu on that element, on the Menu's surface (ds-polish/menu.md). A context menu opens with no motion
 * (high-frequency, pointer-driven, as macOS's); the item chosen blinks once (2 × 60ms) before it closes, which confirms
 * the click without slowing anything. */
export function ContextMenu({ label, children, items }: { label: string; children: ReactNode; items: ReactNode }) {
  const provided = useOverlayPortal();
  return (
    <ContextPrimitive.Root>
      <ContextPrimitive.Trigger asChild>{children}</ContextPrimitive.Trigger>
      <ContextPrimitive.Portal container={overlayContainer(provided, null)}>
        <ContextPrimitive.Content className="ui-dropdown ui-menu" data-kind="context" collisionPadding={collisionPadding()} aria-label={label}>{items}</ContextPrimitive.Content>
      </ContextPrimitive.Portal>
    </ContextPrimitive.Root>
  );
}

export function ContextMenuItem({ children, danger = false, onSelect }: { children: ReactNode; danger?: boolean; onSelect?: () => void }) {
  // One activation per open (the item unmounts with the menu): the blink window takes no second click, so no second Escape.
  const activated = useRef(false);
  return <ContextPrimitive.Item className="ui-dropdown-item ui-menu-item" data-danger={danger || undefined} onSelect={(event) => {
    if (prefersReducedMotion()) { onSelect?.(); return; }
    // Kept open for the blink, then closed as Escape closes it (focus goes back to the row), and the choice is run.
    event.preventDefault();
    if (activated.current) return;
    activated.current = true;
    const item = event.currentTarget as HTMLElement;
    item.setAttribute("data-blink", "");
    window.setTimeout(() => {
      item.ownerDocument.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      onSelect?.();
    }, 120);
  }}>{children}</ContextPrimitive.Item>;
}
