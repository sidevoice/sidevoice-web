import { collisionPadding } from "../../lib/safe-area";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { createContext, useContext, useRef, useState, type PropsWithChildren, type ReactElement, type ReactNode } from "react";

const OverlayPortalContext = createContext<HTMLElement | null>(null);

/** How long the pointer rests before a tooltip opens (ds-polish/tooltip-popover.md: Radix's 700 is long for a tool; M3's ~500). */
const TOOLTIP_DELAY = 500;
const Provided = createContext(false);

/** The app's one provider: one tooltip open makes the next open at once (within 300ms), as along a toolbar. */
export function TooltipProvider({ children }: PropsWithChildren) {
  return <Provided.Provider value={true}>
    <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY} skipDelayDuration={300} disableHoverableContent>{children}</TooltipPrimitive.Provider>
  </Provided.Provider>;
}

export function OverlayPortalProvider({ container, children }: PropsWithChildren<{ container: HTMLElement | null }>) {
  return <OverlayPortalContext.Provider value={container}>{children}</OverlayPortalContext.Provider>;
}

export function useOverlayPortal() {
  return useContext(OverlayPortalContext);
}

/** Where an overlay opened from `trigger` is drawn: the container given above it (a dialog that says so), else the
 *  open `<dialog>` the trigger sits in, else the page. A modal dialog lives in the browser's top layer: an overlay drawn
 *  in the page, outside it, is open and invisible beneath it — which is how the setup's tooltips showed nothing. Read
 *  as the overlay opens (it renders then), so the trigger is in the page. */
export function overlayContainer(provided: HTMLElement | null, trigger: Element | null): HTMLElement | undefined {
  return provided ?? (trigger?.closest("dialog[open]") as HTMLElement | null) ?? undefined;
}

interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  /** The trigger is a button that does something (not an (i) that explains): a press does it and puts the tooltip away,
   *  on touch too, so it never stays open over what the press opened, nor takes the Escape that closes it. */
  action?: boolean;
}

/** Focus the browser shows, as a key moves it (not a click's, nor a script's after one). An engine without
 *  `:focus-visible` counts any focus. */
function focusVisible(element: Element) {
  try { return element.matches(":focus-visible"); } catch { return true; }
}

/* A few words more about what it points at. On a desktop: on hover, and on keyboard focus — focus the browser shows
 * (`:focus-visible`), never focus a script put there (a dialog or a notice closing); a click keeps it open (Radix's own
 * closes it on a click, which is just what an (i) gets). On touch: a tap toggles it, a tap outside or Escape closes it.
 * Drawn in a portal (the open dialog's, else the page's), so no scrolling box clips it. */
export function Tooltip({ content, children, action }: TooltipProps) {
  const provided = useOverlayPortal();
  const [open, setOpenState] = useState(false);
  const openRef = useRef(false);
  const setOpen = (next: boolean) => { openRef.current = next; setOpenState(next); };
  const pointer = useRef<string>("mouse");
  const pressing = useRef(false);
  // Typed as Radix types its trigger; it is whatever element the tooltip is on.
  const trigger = useRef<HTMLButtonElement>(null);
  const shared = useContext(Provided);
  if (!content) return children;
  // Under the app's provider, one shared delay (the next tooltip opens at once); outside it (a pattern page, a pane on its
  // own) a provider of its own, so it never throws.
  const tip = (
    // Nothing in a tooltip is to be pointed at: it closes as the pointer leaves what it explains.
    <TooltipPrimitive.Root delayDuration={TOOLTIP_DELAY} open={open}
      // A press is ours to answer (onClick below): Radix's close on it is not taken.
      onOpenChange={(next) => { if (pressing.current) return; setOpen(next); }}>
      <TooltipPrimitive.Trigger asChild ref={trigger}
        onPointerDown={(event) => { pointer.current = event.pointerType; pressing.current = true; }}
        // Before Radix's own, which opens it on any focus: only on focus the browser shows.
        onFocus={(event) => { if (!focusVisible(event.currentTarget)) event.preventDefault(); }}
        onClick={(event) => {
          if (action) { setOpen(false); window.setTimeout(() => { pressing.current = false; }, 0); return; }
          // Before Radix's own handler, which would close it.
          event.preventDefault();
          // A tap toggles, a click opens. Some browsers (WebKit) say "mouse" for a tap: a screen with no hover is a touch one.
          const type = (event.nativeEvent as PointerEvent).pointerType || pointer.current;
          const touch = type === "touch" || type === "pen" || (typeof matchMedia === "function" && matchMedia("(hover: none)").matches);
          setOpen(touch ? !openRef.current : true);
          window.setTimeout(() => { pressing.current = false; }, 0);
        }}>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal container={overlayContainer(provided, trigger.current)}>
        <TooltipPrimitive.Content className="ui-tooltip" sideOffset={6} collisionPadding={collisionPadding()}
          // A press on the trigger itself is its own toggle (onClick), not a press outside.
          onPointerDownOutside={(event) => { if (trigger.current?.contains(event.target as Node)) { event.preventDefault(); return; } setOpen(false); }}
          onEscapeKeyDown={() => setOpen(false)}>
          {content}
          <TooltipPrimitive.Arrow className="ui-tooltip-arrow" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
  return shared ? tip : <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY} skipDelayDuration={300} disableHoverableContent>{tip}</TooltipPrimitive.Provider>;
}
