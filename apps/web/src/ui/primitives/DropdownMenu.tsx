import { collisionPadding } from "../lib/safe-area";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { useId, useRef, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { SURFACE_GAP } from "../lib/surface";
import { MenuItemBody, MenuRows, SUB_OPEN_KEYS, ownEvents, useKeyboardOpen, type MenuItemLook } from "./menu-parts";
import { overlayContainer, useOverlayPortal } from "./Tooltip";

interface DropdownMenuProps {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  /** Once it has closed, as focus goes back to its trigger: where an item that opens something else opens it, so
   *  that focus going back does not land after it (and close a popover it opened). */
  onCloseAutoFocus?: (event: Event) => void;
  /** Open when it first draws (the catalogue shows it open). */
  defaultOpen?: boolean;
  /** Which of its trigger's edges it lines up with. A row's ⋯ at the row's end opens end-aligned, so the menu stays over
   *  the row (the conversation menu's closed design). */
  align?: "start" | "end";
}

/** The keys that open a menu from its trigger (Radix's own). */
const OPEN_KEYS: ReadonlySet<string> = new Set(["Enter", " ", "ArrowDown"]);

/* A button's menu (the Radix menu-button pattern). One surface and item recipe with the context menu (styles/components.css, Menu): it
 * scales in from its trigger's side in 140ms and leaves in 90ms, shrinking a little toward it. Opened from the keyboard it
 * shows and goes at once, with no motion (R1 §1.5: what the keys drive many times a day does not animate). */
export function DropdownMenu({ label, trigger, children, onCloseAutoFocus, defaultOpen = false, align = "start" }: DropdownMenuProps) {
  const provided = useOverlayPortal();
  // Its own open state, so it renders as it opens and finds where it is drawn (overlayContainer) from its trigger.
  const [open, setOpen] = useState(defaultOpen);
  const anchor = useRef<HTMLButtonElement>(null);
  const opened = useKeyboardOpen(OPEN_KEYS);
  return (
    <DropdownPrimitive.Root open={open} onOpenChange={(next) => { opened.opening(next); setOpen(next); }}>
      {/* Before Radix's own handlers, which open it on these. */}
      <DropdownPrimitive.Trigger asChild aria-label={label} ref={anchor} onPointerDown={opened.onPointer} onKeyDown={opened.onKey}>{trigger}</DropdownPrimitive.Trigger>
      <DropdownPrimitive.Portal container={overlayContainer(provided, anchor.current)}>
        <DropdownPrimitive.Content className="ui-menu" align={align} sideOffset={SURFACE_GAP} collisionPadding={collisionPadding()} aria-label={label}
          data-keyboard={opened.keyboard || undefined} onCloseAutoFocus={onCloseAutoFocus}>
          <MenuRows>{children}</MenuRows>
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  );
}

type DropdownMenuItemProps = MenuItemLook & { onSelect?: () => void }
  & Omit<ComponentPropsWithRef<typeof DropdownPrimitive.Item>, "children" | "onSelect" | "className" | "asChild">;

/** One choice. What else it is given (a ref, handlers) reaches the item, so a Tooltip can wrap it: hovered it highlights,
 *  pressed it is chosen, whatever the Tooltip does with those events for its own bubble (ownEvents). */
export function DropdownMenuItem({ children, icon, danger = false, onSelect, ...rest }: DropdownMenuItemProps) {
  return (
    <DropdownPrimitive.Item {...ownEvents(rest)} className="ui-menu-item" data-danger={danger || undefined} onSelect={onSelect}>
      <MenuItemBody icon={icon}>{children}</MenuItemBody>
    </DropdownPrimitive.Item>
  );
}

/** A hairline across the whole surface, between kinds of items: the ordinary ones, then the destructive ones. */
export function DropdownMenuSeparator() {
  return <DropdownPrimitive.Separator className="ui-menu-separator" />;
}

/** Items that belong together, under an optional small heading that names the group to a screen reader as well. */
export function DropdownMenuGroup({ label, children }: { label?: string; children: ReactNode }) {
  const id = useId();
  return (
    <DropdownPrimitive.Group className="ui-menu-group" aria-labelledby={label ? id : undefined}>
      {label && <DropdownPrimitive.Label id={id} className="ui-menu-label">{label}</DropdownPrimitive.Label>}
      {children}
    </DropdownPrimitive.Group>
  );
}

/** An item that opens a menu of its own beside it (pointer rest, or ArrowRight, Enter or Space on it; ArrowLeft goes back,
 *  Escape closes the whole menu), on the same surface. Opened from the keys it shows at once, as its parent does. Drawn
 *  where its parent is (an open dialog's, else the page's). */
export function DropdownMenuSub({ label, icon, children }: { label: ReactNode; icon?: ReactNode; children: ReactNode }) {
  const provided = useOverlayPortal();
  // Its own open state, as the menu's: it renders as it opens, and finds the dialog its parent is drawn in.
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const opened = useKeyboardOpen(SUB_OPEN_KEYS);
  return (
    <DropdownPrimitive.Sub open={open} onOpenChange={(next) => { opened.opening(next); setOpen(next); }}>
      <DropdownPrimitive.SubTrigger ref={anchor} className="ui-menu-item" onPointerMove={opened.onPointer} onPointerDown={opened.onPointer} onKeyDown={opened.onKey}>
        <MenuItemBody icon={icon} sub>{label}</MenuItemBody>
      </DropdownPrimitive.SubTrigger>
      <DropdownPrimitive.Portal container={overlayContainer(provided, anchor.current)}>
        {/* Its first item level with the item that opened it (−6: the surface's padding), 6px clear of the parent's edge. */}
        <DropdownPrimitive.SubContent className="ui-menu" sideOffset={2 * SURFACE_GAP} alignOffset={-SURFACE_GAP} collisionPadding={collisionPadding()} data-keyboard={opened.keyboard || undefined}><MenuRows>{children}</MenuRows></DropdownPrimitive.SubContent>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Sub>
  );
}
