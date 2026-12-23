import { collisionPadding } from "../lib/safe-area";
import * as ContextPrimitive from "@radix-ui/react-context-menu";
import { useId, useRef, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./menu-motion";
import { SURFACE_GAP } from "../lib/surface";
import { MenuItemBody, MenuRows, SUB_OPEN_KEYS, ownEvents, useKeyboardOpen, type MenuItemLook } from "./menu-parts";
import { overlayContainer, useOverlayPortal } from "./Tooltip";

/* The same options as a row's ⋯ menu, opened with the secondary click (or a long press on touch) where the row is: the
 * system's context menu on that element, on the Menu's surface (ds-polish/menu.md). A context menu opens with no motion
 * (high-frequency, pointer-driven, as macOS's); the item chosen blinks once (2 × 60ms) before it closes, which confirms
 * the click without slowing anything. */
export function ContextMenu({ label, children, items, onCloseAutoFocus }: { label: string; children: ReactNode; items: ReactNode;
  /** Once it has closed, as focus goes back to where it opened: where an item that opens something else (an inline field on the
   *  row) takes focus itself, so that focus going back does not take it away (the dropdown's own). */
  onCloseAutoFocus?: (event: Event) => void }) {
  const provided = useOverlayPortal();
  return (
    <ContextPrimitive.Root>
      <ContextPrimitive.Trigger asChild>{children}</ContextPrimitive.Trigger>
      <ContextPrimitive.Portal container={overlayContainer(provided, null)}>
        <ContextPrimitive.Content className="ui-menu" data-kind="context" collisionPadding={collisionPadding()} aria-label={label} onCloseAutoFocus={onCloseAutoFocus}><MenuRows>{items}</MenuRows></ContextPrimitive.Content>
      </ContextPrimitive.Portal>
    </ContextPrimitive.Root>
  );
}

type ContextMenuItemProps = MenuItemLook & { onSelect?: () => void }
  & Omit<ComponentPropsWithRef<typeof ContextPrimitive.Item>, "children" | "onSelect" | "className" | "asChild">;

/** One choice. What else it is given (a ref, handlers) reaches the item, so a Tooltip can wrap it: hovered it highlights,
 *  pressed it is chosen, whatever the Tooltip does with those events for its own bubble (ownEvents). */
export function ContextMenuItem({ children, icon, danger = false, onSelect, ...rest }: ContextMenuItemProps) {
  // One activation per open (the item unmounts with the menu): the blink window takes no second click.
  const activated = useRef(false);
  // The blink is over: the next select is the item's own, run and closing the menu as any choice does.
  const blinked = useRef(false);
  return <ContextPrimitive.Item {...ownEvents(rest)} className="ui-menu-item" data-danger={danger || undefined} onSelect={(event) => {
    if (blinked.current || prefersReducedMotion()) { onSelect?.(); return; }
    // Kept open for the blink, then chosen again by the item's own click: the choice is run and the whole menu closes, a
    // submenu's parent too, and focus goes back to the row. No made-up Escape: the page's own Escape listeners (the
    // header's menus, the call's surfaces) would hear it too. Closed some other way meanwhile (Escape, a press outside,
    // the row gone), the choice made still runs.
    event.preventDefault();
    if (activated.current) return;
    activated.current = true;
    const item = event.currentTarget as HTMLElement;
    item.setAttribute("data-blink", "");
    window.setTimeout(() => { blinked.current = true; if (item.isConnected) item.click(); else onSelect?.(); }, 120);
  }}><MenuItemBody icon={icon}>{children}</MenuItemBody></ContextPrimitive.Item>;
}

/** A hairline across the whole surface, between kinds of items: the ordinary ones, then the destructive ones. */
export function ContextMenuSeparator() {
  return <ContextPrimitive.Separator className="ui-menu-separator" />;
}

/** Items that belong together, under an optional small heading that names the group to a screen reader as well. */
export function ContextMenuGroup({ label, children }: { label?: string; children: ReactNode }) {
  const id = useId();
  return (
    <ContextPrimitive.Group className="ui-menu-group" aria-labelledby={label ? id : undefined}>
      {label && <ContextPrimitive.Label id={id} className="ui-menu-label">{label}</ContextPrimitive.Label>}
      {children}
    </ContextPrimitive.Group>
  );
}

/** An item that opens a menu of its own beside it (pointer rest, or ArrowRight, Enter or Space on it; ArrowLeft goes back,
 *  Escape closes the whole menu), on the same surface. As its parent, it opens with no motion. Drawn where its parent is
 *  (an open dialog's, else the page's). */
export function ContextMenuSub({ label, icon, children }: { label: ReactNode; icon?: ReactNode; children: ReactNode }) {
  const provided = useOverlayPortal();
  // Its own open state: it renders as it opens, and finds the dialog its parent is drawn in.
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const opened = useKeyboardOpen(SUB_OPEN_KEYS);
  return (
    <ContextPrimitive.Sub open={open} onOpenChange={(next) => { opened.opening(next); setOpen(next); }}>
      <ContextPrimitive.SubTrigger ref={anchor} className="ui-menu-item" onPointerMove={opened.onPointer} onPointerDown={opened.onPointer} onKeyDown={opened.onKey}>
        <MenuItemBody icon={icon} sub>{label}</MenuItemBody>
      </ContextPrimitive.SubTrigger>
      <ContextPrimitive.Portal container={overlayContainer(provided, anchor.current)}>
        {/* Its first item level with the item that opened it (−6: the surface's padding), 6px clear of the parent's edge. */}
        <ContextPrimitive.SubContent className="ui-menu" data-kind="context" sideOffset={2 * SURFACE_GAP} alignOffset={-SURFACE_GAP} collisionPadding={collisionPadding()}
          data-keyboard={opened.keyboard || undefined}><MenuRows>{children}</MenuRows></ContextPrimitive.SubContent>
      </ContextPrimitive.Portal>
    </ContextPrimitive.Sub>
  );
}
