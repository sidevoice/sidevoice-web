import { collisionPadding } from "../lib/safe-area";
import { keyboardFocus } from "../lib/input-modality";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cloneElement, createContext, forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
  type PropsWithChildren, type ReactElement, type ReactNode, type Ref } from "react";

const OverlayPortalContext = createContext<HTMLElement | null>(null);

/** How long the pointer rests before a tooltip opens (ds-polish/tooltip-popover.md: Radix's 700 is long for a tool; M3's ~500). */
const TOOLTIP_DELAY = 500;
const Provided = createContext<boolean | "off">(false);

/** The app's one provider: one tooltip open makes the next open at once (within 300ms), as along a toolbar. Its content
 *  can be hovered (WCAG 1.4.13): the pointer can leave the trigger for the bubble, over the gap between them, and the
 *  tooltip stays while it is on either; it closes once the pointer is off both. `off`: none opens inside it (a surface too small to
 *  be covered by one). */
export function TooltipProvider({ children, off }: PropsWithChildren<{ off?: boolean }>) {
  return <Provided.Provider value={off ? "off" : true}>
    <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY} skipDelayDuration={300}>{children}</TooltipPrimitive.Provider>
  </Provided.Provider>;
}

/** Whether tooltips are off here (TooltipProvider `off`). */
export const useTooltipsOff = () => useContext(Provided) === "off";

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

/** Whether this focus is a popover's own, put on its first control as it opens (it comes from outside the popover; one closes when
 *  focus leaves it, so only opening brings it in): nobody asked about that control, and its tooltip would cover the panel. */
function popoverOpening({ currentTarget, relatedTarget }: FocusEvent<Element>) {
  const popover = currentTarget.closest(".ui-popover[role=dialog]");
  return !!popover && !!relatedTarget && !popover.contains(relatedTarget as Node);
}

interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  /** The trigger is a button that does something (not an (i) that explains): a press does it and puts the tooltip away,
   *  on touch too, so it never stays open over what the press opened, nor takes the Escape that closes it. */
  action?: boolean;
  /** What a press on the trigger just did, in a word or two: shown in the content's place and open, whatever the
   *  pointer does, for as long as it is given — near the screen's edges and safe areas too: it is never hidden for its
   *  trigger being close to them (a press there just happened, so the trigger is in sight; it lasts a moment). Open, it
   *  is the topmost layer, as any open tooltip: the first Escape puts it away (until the next press), the next reaches
   *  what holds it (a popover, a dialog). A tooltip is not announced: the caller says it in a live region too. */
  note?: string;
  /** Whether it opens at all, for a caller that turns it on and off as it goes (a Badge, while its label is cut short):
   *  given, the trigger stays the same element on or off, so nothing under it is drawn again (an animation replayed,
   *  focus lost) as it turns on or off. Off, nothing opens and a press is the trigger's own, as an `action`'s. */
  enabled?: boolean;
  /** Held open whatever the pointer does: the catalogue's specimens, several side by side. */
  pinned?: boolean;
  /** The trigger's press is heard by a handler set on the element outside React, as its `onclick`: the tooltip hears the
   *  press on the element itself, so React is never given a press handler for it — rendering one resets `onclick`
   *  (NativePress, below). Such a trigger has no `onClick` of its own either. */
  boundClick?: boolean;
  /** Where the bubble opens: above by default; beside (`right`) along a vertical list, so it covers no neighbour. */
  side?: "top" | "right" | "bottom" | "left";
  /** For a mark repeated down a long list (every message's time and delivery mark): the tooltip's machinery is set up only
   *  once the pointer first comes over it, so a transcript of hundreds of messages mounts none of it. The mark is drawn
   *  anew then, once: only for what takes no focus, holds no state of its own, and is opened by hover alone. */
  lazy?: boolean;
}

/* A few words more about what it points at. On a desktop: on hover, and on keyboard focus — the focus a ring shows for
 * (lib/input-modality.ts `keyboardFocus`), never focus a script put there (a dialog or a notice closing, a sheet closed with
 * a tap giving focus back to what opened it, which Safari would ring), nor a popover's as it opens; a click keeps it open (Radix's own
 * closes it on a click, which is just what an (i) gets). On touch: a tap toggles it, a tap outside or Escape closes it.
 * Content on hover or focus as WCAG 1.4.13 asks: it can be hovered (the pointer moves from the trigger onto the bubble and
 * it stays), it stays while either is hovered or the trigger focused, with no timer of its own, and Escape puts it away
 * without moving focus. A `note` (what a press just did) takes its place and holds it open for a moment, scaling in from
 * the trigger as a tooltip opens. Drawn in a portal (the open dialog's, else the page's), so no scrolling box clips it. */
export function Tooltip({ content, children, action, note, enabled, pinned, boundClick, side, lazy }: TooltipProps) {
  const provided = useOverlayPortal();
  const [awake, setAwake] = useState(!lazy);
  const [open, setOpenState] = useState(false);
  const openRef = useRef(false);
  const setOpen = (next: boolean) => { openRef.current = next; setOpenState(next); };
  const pointer = useRef<string>("mouse");
  const pressing = useRef(false);
  // Whether the pointer opened it (hovering), rather than the keyboard's focus.
  const hovered = useRef(false);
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
  const shown = on && (open || noting || !!pinned);
  // What it says as it fades out is what it said open: a note going away never turns into the content on its way out.
  const said = useRef<ReactNode>(content);
  if (shown) said.current = noting ? note : content;
  // Where it is drawn (overlayContainer), found once the trigger is in the page and kept: read while rendering, a tooltip
  // shown from its first draw (a pinned note, a pinned specimen) has no trigger yet, and its portal, which draws only once
  // mounted, then went to the page — beneath an open modal dialog — and stayed there. Found again each time it shows, and
  // as the container given above it changes; the portal's first draw waits for it (both in the same layout pass).
  const [container, setContainer] = useState<HTMLElement | undefined>(undefined);
  useLayoutEffect(() => {
    if (shown) setContainer(overlayContainer(provided, trigger.current));
  }, [shown, provided]);
  // Open, it closes as the page is left: the pointer out of the window while it is the pointer's (Radix's way from the
  // trigger to the bubble waits for a move in the page, which never comes), the window put behind another, the page hidden.
  useEffect(() => {
    if (!open) return;
    const close = () => { openRef.current = false; setOpenState(false); };
    const leave = (event: MouseEvent) => { if (!event.relatedTarget && hovered.current) close(); };
    const away = () => close();
    const hidden = () => { if (document.hidden) close(); };
    document.addEventListener("mouseout", leave);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("mouseout", leave);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [open]);
  if (shared === "off" || (!content && enabled === undefined)) return children;
  if (!awake) {
    const own = (children.props as { onPointerEnter?: (event: ReactPointerEvent) => void }).onPointerEnter;
    return cloneElement(children as ReactElement<Props>, { onPointerEnter: (event: ReactPointerEvent) => { own?.(event); if (event.pointerType !== "touch") setAwake(true); } });
  }
  // A press: React's (a MouseEvent of React's) or, for a trigger whose press is bound outside React, the element's own.
  const press = (event: ReactMouseEvent | MouseEvent) => {
    if (hushed) setHushed(false);
    if (action || !on) { setOpen(false); window.setTimeout(() => { pressing.current = false; }, 0); return; }
    // Before Radix's own handler, which would close it.
    event.preventDefault();
    // A tap toggles, a click opens. Some browsers (WebKit) say "mouse" for a tap: a screen with no hover is a touch one.
    const native = ("nativeEvent" in event ? event.nativeEvent : event) as PointerEvent;
    const type = native.pointerType || pointer.current;
    const touch = type === "touch" || type === "pen" || (typeof matchMedia === "function" && matchMedia("(hover: none)").matches);
    setOpen(touch ? !openRef.current : true);
    window.setTimeout(() => { pressing.current = false; }, 0);
  };
  // Under the app's provider, one shared delay (the next tooltip opens at once); outside it (a pattern page, a pane on its
  // own) a provider of its own, so it never throws.
  const tip = (
    <TooltipPrimitive.Root delayDuration={TOOLTIP_DELAY} open={shown}
      // A press is ours to answer (onClick below): Radix's close on it is not taken.
      onOpenChange={(next) => { if (pressing.current || !on) return; setOpen(next); }}>
      <TooltipPrimitive.Trigger asChild ref={trigger}
        onPointerDown={(event) => { pointer.current = event.pointerType; if (on) pressing.current = true; }}
        // Off, Radix's hover never starts (its own handler skips a move whose default is prevented).
        onPointerMove={(event) => { if (!on) event.preventDefault(); else if (event.pointerType !== "touch") hovered.current = true; }}
        // Before Radix's own, which opens it on any focus: only on the keyboard's, and only while it is on.
        onFocus={(event) => { if (!on || !keyboardFocus(event.currentTarget) || popoverOpening(event)) event.preventDefault(); else hovered.current = false; }}
        onClick={press}>{boundClick ? <NativePress>{children as ReactElement<Props>}</NativePress> : children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal container={container}>
        {/* The arrow keeps 8px off the bubble's ends, so a bubble pushed along by the screen's edge never puts it on a
          * rounded corner (Radix hides it where it then cannot point at the trigger's centre). */}
        <TooltipPrimitive.Content className="ui-tooltip" side={side} sideOffset={6} arrowPadding={8} collisionPadding={collisionPadding()} data-note={noting || undefined}
          // A press on the trigger itself is its own toggle (onClick), not a press outside.
          onPointerDownOutside={(event) => { if (trigger.current?.contains(event.target as Node)) { event.preventDefault(); return; } setOpen(false); }}
          onEscapeKeyDown={() => { setOpen(false); if (noting) setHushed(true); }}>
          {said.current}
          <TooltipPrimitive.Arrow className="ui-tooltip-arrow" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
  return shared ? tip : <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY} skipDelayDuration={300}>{tip}</TooltipPrimitive.Provider>;
}

type Props = Record<string, unknown>;
type Handler = (...args: unknown[]) => unknown;

/** Gives `value` to `ref`; what a callback ref hands back (React 19's cleanup) is returned, to be called in its place. */
function assign<T>(ref: Ref<T> | undefined, value: T | null): (() => void) | void {
  if (typeof ref === "function") return ref(value) as (() => void) | void;
  if (ref) (ref as { current: T | null }).current = value;
}

/** Its one child, given every prop it is given but the press, which it hears on the element itself (`addEventListener`).
 *  React puts `onclick = noop` on any element it renders a press handler on, and again on every render that hands it a new
 *  one, which throws away a handler set as the element's `onclick` from outside React. Props merge as Radix's Slot merges
 *  them: the child's own win, its handlers run first, class names join. */
const NativePress = forwardRef<HTMLElement, { children: ReactElement<Props>; onClick?: Handler }>(function NativePress({ children, onClick, ...rest }, ref) {
  // What the trigger hands it besides (Radix's Slot passes its props through): its hover, focus, state and description.
  const given = rest as Props;
  const element = useRef<HTMLElement | null>(null);
  const handler = useRef(onClick);
  useLayoutEffect(() => { handler.current = onClick; });
  // The one listener, on whichever element it is given (moved if the element is another).
  const listen = useCallback((event: Event) => { handler.current?.(event); }, []);
  const own = children.props;
  const childRef = own.ref as Ref<HTMLElement> | undefined;
  // Its listener goes with the element; the refs it passes on get the element, and on its way out their cleanups (React 19)
  // or null, whichever way React lets it go (a cleanup handed back, or a call with null).
  const setRef = useCallback((node: HTMLElement | null) => {
    if (element.current !== node) { element.current?.removeEventListener("click", listen); node?.addEventListener("click", listen); }
    element.current = node;
    if (!node) { assign(ref, null); assign(childRef, null); return; }
    const theirs = [assign(ref, node), assign(childRef, node)];
    return () => {
      node.removeEventListener("click", listen);
      if (element.current === node) element.current = null;
      [ref, childRef].forEach((each, index) => { const cleanup = theirs[index]; if (typeof cleanup === "function") cleanup(); else assign(each, null); });
    };
  }, [ref, childRef, listen]);
  const merged: Props = { ...given };
  for (const [name, value] of Object.entries(own)) {
    const theirs = given[name];
    if (/^on[A-Z]/.test(name) && typeof value === "function" && typeof theirs === "function") {
      merged[name] = (...args: unknown[]) => { const result = (value as Handler)(...args); (theirs as Handler)(...args); return result; };
    } else if (name === "className") merged[name] = [theirs, value].filter(Boolean).join(" ");
    else if (name === "style") merged[name] = { ...(theirs as object | undefined), ...(value as object | undefined) };
    else merged[name] = value;
  }
  merged.ref = setRef;
  return cloneElement(children, merged);
});
