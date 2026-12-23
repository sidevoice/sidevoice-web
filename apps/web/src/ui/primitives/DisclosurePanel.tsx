import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { prefersReducedMotion } from "./menu-motion";

/* What a disclosure opens (per-component §20): a sunken card attached under its trigger (none of its own inside a group's card) — a DisclosureButton where what it
 * opens changes something (a field, a choice, advanced options, the steps to do a step by hand), a DisclosureLink where it is
 * help that changes nothing (how, why, what is sent, a failure's Details) — holding text, steps, a field or a snippet. It is the same everywhere, so nothing a
 * disclosure opens is left loose on the page: the ground a step darker, a hairline inside its edge, the scale's padding,
 * 8px under what opens it.
 *
 * Motion (styles/components.css): the track grows from nothing to its content (`grid-template-rows` 0fr → 1fr) and the content fades in
 * once the card has started to open; closing is shorter, the content going first. The trigger's chevron turns on the same
 * time and curve. Under reduced motion, or where the page holds still (data-motion="still"), it opens and closes at once.
 *
 * What it holds is drawn only while it is open or closing — as it was when last open, while it shuts — and shut, nothing
 * of it is in the page (nothing polled, nothing read), unless `keepMounted` (a form's field that keeps its value shut).
 * The panel itself is then `hidden`, out of the tab order and out of assistive tech's reach, still there for its
 * trigger's `aria-controls`. Opening never moves the focus (it stays on the trigger); closing while the focus was inside
 * gives it back to the trigger, so it is never lost with what goes. Opened below the fold, it is brought into sight once
 * open, when it fits. The trigger closes it: it has no close of its own. */

export type DisclosurePanelProps = Omit<HTMLAttributes<HTMLDivElement>, "id" | "children" | "hidden"> & {
  /** Its id: the trigger's `aria-controls`. */
  id: string;
  open: boolean;
  /** A name for it as a region of the page (role=region): only when what it holds is a section worth reaching by
   *  landmark. Most disclosures say nothing of the kind. */
  label?: string;
  /** What it holds stays in the page while shut (hidden with the panel): a form's field, whose value and refs are read
   *  whether or not it shows. Otherwise it is drawn only while open or closing. */
  keepMounted?: boolean;
  /** No ground of its own: what it holds has boxes already (numbered steps and their commands), and is never a box in a box. */
  plain?: boolean;
  children?: ReactNode;
};

type Phase = "closed" | "opening" | "open" | "closing";

/** The longest of the element's transitions, delay included, in ms; 0 where none runs (reduced motion, a test's page). */
function transitionMs(node: Element): number {
  const style = getComputedStyle(node);
  const ms = (value: string) => {
    const number = parseFloat(value);
    return Number.isFinite(number) ? (value.trim().endsWith("ms") ? number : number * 1000) : 0;
  };
  const durations = (style.transitionDuration || "0s").split(",").map(ms);
  const delays = (style.transitionDelay || "0s").split(",").map(ms);
  return Math.max(0, ...durations.map((duration, at) => duration + (delays[at % delays.length] ?? 0)));
}

/** The control whose `aria-controls` names this panel. */
function triggerOf(node: HTMLElement, id: string): HTMLElement | null {
  for (const element of node.ownerDocument.querySelectorAll<HTMLElement>("[aria-controls]")) {
    if (element.getAttribute("aria-controls")!.split(/\s+/).includes(id)) return element;
  }
  return null;
}

/** Brought into sight once open, if it opened past the edge of what scrolls: only when it fits, so what opened it stays
 *  in sight too. */
function reveal(node: HTMLElement) {
  const height = node.getBoundingClientRect().height;
  if (height > 0 && height < window.innerHeight * .75) node.scrollIntoView?.({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

export const DisclosurePanel = forwardRef<HTMLDivElement, DisclosurePanelProps>(function DisclosurePanel(
  { id, open, label, keepMounted = false, plain = false, className, children, ...props }, ref) {
  const panel = useRef<HTMLDivElement | null>(null);
  // Opening: growing, clipped; open: grown, what it holds free to reach past its edge (a copy's note, a focus ring);
  // closing: shutting, inert; closed: hidden.
  const [phase, setPhase] = useState<Phase>(open ? "open" : "closed");
  // What it held while open, drawn as it was while it shuts: what the close itself changes (steps that are done, a reason
  // that went away) neither swaps nor empties it on its way out.
  const held = useRef(children);
  if (open) held.current = children;
  const setRef = useCallback((node: HTMLDivElement | null) => {
    panel.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    const growing = phase === "opening" || phase === "open";
    if (open) {
      if (growing) return;
      // From shut, the closed track (0fr) is laid out first, so the change to 1fr transitions instead of jumping; from
      // closing, the transition turns back where it is.
      if (phase === "closed") node.getBoundingClientRect();
      setPhase("opening");
      return;
    }
    if (!growing) return;
    // The focus inside goes back to what opens it before the panel stops taking it (inert, then hidden).
    if (node.contains(node.ownerDocument.activeElement)) triggerOf(node, id)?.focus();
    setPhase(transitionMs(node) > 0 ? "closing" : "closed");
  }, [open, phase, id]);

  // Once the track has grown (then into sight) or shut (then its content goes). Should no transitionend come (an
  // interrupted transition, a hidden page), its time passing does the same.
  useEffect(() => {
    const node = panel.current;
    if (!node || (phase !== "opening" && phase !== "closing")) return;
    const done = () => {
      if (phase === "opening") { setPhase((now) => now === "opening" ? "open" : now); reveal(node); }
      else setPhase((now) => now === "closing" ? "closed" : now);
    };
    const wait = transitionMs(node);
    if (!wait) { done(); return; }
    const end = (event: TransitionEvent) => { if (event.target === node && event.propertyName === "grid-template-rows") done(); };
    node.addEventListener("transitionend", end);
    const timer = window.setTimeout(done, wait + 50);
    return () => { node.removeEventListener("transitionend", end); window.clearTimeout(timer); };
  }, [phase]);

  const shown = open || phase !== "closed";
  const expanded = open && (phase === "opening" || phase === "open");
  return (
    <div ref={setRef} {...props} id={id} className={cn("ui-disclosure-panel", plain && "ui-disclosure-panel--plain", className)} data-state={expanded ? "open" : "closed"}
      data-settled={(open && phase === "open") || undefined} hidden={!shown} inert={(!open && phase === "closing") || undefined}
      role={label ? "region" : undefined} aria-label={label}>
      <div className="ui-disclosure-panel-clip">
        <div className="ui-disclosure-panel-card">
          <div className="ui-disclosure-panel-content">{open ? children : phase !== "closed" ? held.current : keepMounted ? children : null}</div>
        </div>
      </div>
    </div>
  );
});

/** A disclosure's two halves wired to each other, so they cannot drift: spread `buttonProps` on the DisclosureButton
 *  and `panelProps` on its DisclosurePanel. `id` where something else must find the panel by it; else one of React's. */
export function useDisclosure({ id, defaultOpen = false }: { id?: string; defaultOpen?: boolean } = {}) {
  const generated = useId();
  const panelId = id ?? generated;
  const [open, setOpen] = useState(defaultOpen);
  const toggle = useCallback(() => setOpen((value) => !value), []);
  return { open, setOpen, toggle, buttonProps: { open, controls: panelId, onClick: toggle }, panelProps: { id: panelId, open } };
}
