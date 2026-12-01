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
  /** What a press on the trigger just did, in a word or two: shown in the content's place and open, whatever the
   *  pointer does, for as long as it is given, and hidden while its trigger is scrolled out of sight. Open, it is the
   *  topmost layer, as any open tooltip: the first Escape puts it away (until the next press), the next reaches what
   *  holds it (a popover, a dialog). A tooltip is not announced: the caller says it in a live region too. */
  note?: string;
  /** Whether it opens at all, for a caller that turns it on and off as it goes (a Badge, while its label is cut short):
   *  given, the trigger stays the same element on or off, so nothing under it is drawn again (an animation replayed,
   *  focus lost) as it turns on or off. Off, nothing opens and a press is the trigger's own, as an `action`'s. */
  enabled?: boolean;
}

/** Focus the browser shows, as a key moves it (not a click's, nor a script's after one). An engine without
 *  `:focus-visible` counts any focus. */
function focusVisible(element: Element) {
  try { return element.matches(":focus-visible"); } catch { return true; }
}

/* A few words more about what it points at. On a desktop: on hover, and on keyboard focus — focus the browser shows
 * (`:focus-visible`), never focus a script put there (a dialog or a notice closing); a click keeps it open (Radix's own
 * closes it on a click, which is just what an (i) gets). On touch: a tap toggles it, a tap outside or Escape closes it.
 * A `note` (what a press just did) takes its place and holds it open for a moment, scaling in from the trigger as a
 * tooltip opens. Drawn in a portal (the open dialog's, else the page's), so no scrolling box clips it. */
export function Tooltip({ content, children, action, note, enabled }: TooltipProps) {
  const provided = useOverlayPortal();
  const [open, setOpenState] = useState(false);
  const openRef = useRef(false);
  const setOpen = (next: boolean) => { openRef.current = next; setOpenState(next); };
  const pointer = useRef<string>("mouse");
  const pressing = useRef(false);
  // Typed as Radix types its trigger; it is whatever element the tooltip is on.
  const trigger = useRef<HTMLButtonElement>(null);
  const shared = useContext(Provided);
  // A note put away by Escape stays away until the caller takes it back or the trigger is pressed again.
  const [hushed, setHushed] = useState(false);
  if (!note && hushed) setHushed(false);
  // Off, or with nothing to say: Radix is not even asked (its hover and focus would still reset the shared delay and close
  // any other tooltip open). Turned off while open, it is closed: turned on again, it opens only as anything does.
  const on = enabled !== false && !!content;
  if (!on && open) setOpen(false);
  const noting = on && !!note && !hushed;
  // What it says as it fades out is what it said open: a note going away never turns into the content on its way out.
  const said = useRef<ReactNode>(content);
  if (on && (open || noting)) said.current = noting ? note : content;
  if (!content && enabled === undefined) return children;
  // Under the app's provider, one shared delay (the next tooltip opens at once); outside it (a pattern page, a pane on its
  // own) a provider of its own, so it never throws.
  const tip = (
    // Nothing in a tooltip is to be pointed at: it closes as the pointer leaves what it explains.
    <TooltipPrimitive.Root delayDuration={TOOLTIP_DELAY} open={on && (open || noting)}
      // A press is ours to answer (onClick below): Radix's close on it is not taken.
      onOpenChange={(next) => { if (pressing.current || !on) return; setOpen(next); }}>
      <TooltipPrimitive.Trigger asChild ref={trigger}
        onPointerDown={(event) => { pointer.current = event.pointerType; if (on) pressing.current = true; }}
        // Off, Radix's hover never starts (its own handler skips a move whose default is prevented).
        onPointerMove={(event) => { if (!on) event.preventDefault(); }}
        // Before Radix's own, which opens it on any focus: only on focus the browser shows, and only while it is on.
        onFocus={(event) => { if (!on || !focusVisible(event.currentTarget)) event.preventDefault(); }}
        onClick={(event) => {
          if (hushed) setHushed(false);
          if (action || !on) { setOpen(false); window.setTimeout(() => { pressing.current = false; }, 0); return; }
          // Before Radix's own handler, which would close it.
          event.preventDefault();
          // A tap toggles, a click opens. Some browsers (WebKit) say "mouse" for a tap: a screen with no hover is a touch one.
          const type = (event.nativeEvent as PointerEvent).pointerType || pointer.current;
          const touch = type === "touch" || type === "pen" || (typeof matchMedia === "function" && matchMedia("(hover: none)").matches);
          setOpen(touch ? !openRef.current : true);
          window.setTimeout(() => { pressing.current = false; }, 0);
        }}>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal container={overlayContainer(provided, trigger.current)}>
        <TooltipPrimitive.Content className="ui-tooltip" sideOffset={6} collisionPadding={collisionPadding()} data-note={noting || undefined} hideWhenDetached={noting}
          // A press on the trigger itself is its own toggle (onClick), not a press outside.
          onPointerDownOutside={(event) => { if (trigger.current?.contains(event.target as Node)) { event.preventDefault(); return; } setOpen(false); }}
          onEscapeKeyDown={() => { setOpen(false); if (noting) setHushed(true); }}>
          {said.current}
          <TooltipPrimitive.Arrow className="ui-tooltip-arrow" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
  return shared ? tip : <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY} skipDelayDuration={300} disableHoverableContent>{tip}</TooltipPrimitive.Provider>;
}
