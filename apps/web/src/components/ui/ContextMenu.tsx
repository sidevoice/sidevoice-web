import { collisionPadding } from "../../lib/safe-area";
import * as ContextPrimitive from "@radix-ui/react-context-menu";
import { useId, useRef, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./menu-motion";
import { MenuItemBody, type MenuItemLook } from "./menu-parts";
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
        <ContextPrimitive.Content className="ui-menu" data-kind="context" collisionPadding={collisionPadding()} aria-label={label}>{items}</ContextPrimitive.Content>
      </ContextPrimitive.Portal>
    </ContextPrimitive.Root>
  );
}

type ContextMenuItemProps = MenuItemLook & { onSelect?: () => void }
  & Omit<ComponentPropsWithRef<typeof ContextPrimitive.Item>, "children" | "onSelect" | "className" | "asChild">;

/** One choice. What else it is given (a ref, handlers) reaches the item, so a Tooltip can wrap it. */
export function ContextMenuItem({ children, icon, danger = false, onSelect, ...rest }: ContextMenuItemProps) {
  // One activation per open (the item unmounts with the menu): the blink window takes no second click.
  const activated = useRef(false);
  // The blink is over: the next select is the item's own, run and closing the menu as any choice does.
  const blinked = useRef(false);
  return <ContextPrimitive.Item {...rest} className="ui-menu-item" data-danger={danger || undefined} onSelect={(event) => {
    if (blinked.current || prefersReducedMotion()) { onSelect?.(); return; }
    // Kept open for the blink, then chosen again by the item's own click: the choice is run and the whole menu closes,
    // a submenu's parent too (an Escape would close only the innermost one), and focus goes back to the row.
    event.preventDefault();
    if (activated.current) return;
    activated.current = true;
    const item = event.currentTarget as HTMLElement;
    item.setAttribute("data-blink", "");
    window.setTimeout(() => { blinked.current = true; item.click(); }, 120);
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

/** An item that opens a menu of its own beside it (pointer rest, ArrowRight or Enter; ArrowLeft or Escape goes back),
 *  on the same surface. Drawn where its parent is (an open dialog's, else the page's). */
export function ContextMenuSub({ label, icon, children }: { label: ReactNode; icon?: ReactNode; children: ReactNode }) {
  const provided = useOverlayPortal();
  // Its own open state: it renders as it opens, and finds the dialog its parent is drawn in.
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <ContextPrimitive.Sub open={open} onOpenChange={setOpen}>
      <ContextPrimitive.SubTrigger ref={anchor} className="ui-menu-item"><MenuItemBody icon={icon} sub>{label}</MenuItemBody></ContextPrimitive.SubTrigger>
      <ContextPrimitive.Portal container={overlayContainer(provided, anchor.current)}>
        {/* Its first item level with the item that opened it (−6: the surface's padding), 2px clear of the parent's edge. */}
        <ContextPrimitive.SubContent className="ui-menu" sideOffset={8} alignOffset={-6} collisionPadding={collisionPadding()}>{children}</ContextPrimitive.SubContent>
      </ContextPrimitive.Portal>
    </ContextPrimitive.Sub>
  );
}
