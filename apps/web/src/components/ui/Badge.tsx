import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type ReactNode, type Ref } from "react";
import { cn } from "../../lib/cn";
import { StatusDot } from "./StatusDot";
import { Tooltip } from "./Tooltip";
import { hasDot, statusTone, type Status } from "./status";

/** A fact's colour (a model's hardware, "Recommended", "New", the voice's): never a live state's, which is `status`. */
export type BadgeTone = "neutral" | "accent" | "voice";
export type BadgeAppearance = "soft" | "outline" | "solid" | "glass";
export type BadgeSize = "xs" | "sm" | "md" | "stage";

/** A fact names its tone; a live state names its meaning (components/ui/status.ts), which decides its colour and its
 *  dot: one or the other, never both. */
type BadgeColour = { tone?: BadgeTone; status?: never } | { status: Status; tone?: never };

export type BadgeProps = ComponentPropsWithRef<"span"> & BadgeColour & {
  /** soft: a tinted fill (default); outline: a hairline in its own colour and a 6% wash (a row's status beside its name);
   *  solid: the tone's fill (a count on an icon); glass: the call stage's translucent label. */
  appearance?: BadgeAppearance;
  /** 16 / 20 / 24 px, or em-based on the stage. xs only for dense lists (the logs). */
  size?: BadgeSize;
  /** At its start, in the dot's place (a status's icon takes it: Allowed's check). */
  icon?: ReactNode;
  /** A count instead of a word: tabular, a circle while it is one digit. */
  count?: number;
  /** Dense columns line up (the logs' piece names): the badge never narrower than this. */
  minWidth?: string;
  /** Its whole label in a Tooltip while it is cut short. False where the caller wraps it in a tooltip of its own, which
   *  then says the whole label. */
  tooltip?: boolean;
};

/** What a badge inside it leaves to it: a press, and the focus. */
const CONTROL = "button, a[href], label, summary, select, [role=button], [role=link], [role=option], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=checkbox], [role=radio], [role=switch]";

/* One ResizeObserver for every badge: a badge measures itself again whenever its label's box changes size. */
const watchers = new WeakMap<Element, () => void>();
let shared: ResizeObserver | null = null;
function watch(element: Element, onResize: () => void) {
  if (typeof ResizeObserver === "undefined") return () => {};
  shared ??= new ResizeObserver((entries) => { for (const entry of entries) watchers.get(entry.target)?.(); });
  watchers.set(element, onResize);
  shared.observe(element);
  return () => { watchers.delete(element); shared?.unobserve(element); };
}

type Cut = { text: string; nested: boolean } | null;

/** The label's whole text while it is cut short (an ellipsis), and whether the badge sits inside a control; else null. */
function measure(label: HTMLElement | null): Cut {
  if (!label || label.scrollWidth <= label.clientWidth) return null;
  const text = (label.textContent ?? "").trim();
  return text ? { text, nested: !!label.parentElement?.parentElement?.closest(CONTROL) } : null;
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

/* A word or a count that says a status or a fact (ds-polish/badge.md). Never a control: what is pressed is a Chip; a mark
 * with no word is a StatusDot. The word carries the meaning and the colour repeats it. One line, always (operator,
 * 2026-11-30): never broken in two; where its row has no room it is cut short with an ellipsis, its whole label in a
 * Tooltip (only then) and, always, in what a screen reader reads, for the text is all there. Cut short on its own, it is
 * reachable by keyboard for its tooltip; inside a control (a button, an option, a label) the control keeps the press and
 * the focus. */
export function Badge({ tone, status, appearance = "soft", size = "md", icon, count, minWidth, tooltip = true, className, style, children, ref, tabIndex, ...props }: BadgeProps) {
  const isCount = count !== undefined;
  const [label, setLabel] = useState<HTMLSpanElement | null>(null);
  const [cut, setCut] = useState<Cut>(null);
  const outer = useRef<HTMLSpanElement | null>(null);
  // Cut short or no longer, the badge is drawn inside its Tooltip or out of it, a new element: focus on it follows.
  const refocus = useRef(false);
  const update = useCallback(() => {
    const next = tooltip ? measure(label) : null;
    setCut((previous) => {
      if (previous?.text === next?.text && previous?.nested === next?.nested) return previous;
      if (!previous !== !next && outer.current && outer.current === document.activeElement) refocus.current = true;
      return next;
    });
  }, [label, tooltip]);
  // Every render (its words may have changed), and whenever its label's box changes size.
  useLayoutEffect(update);
  useEffect(() => (label && tooltip ? watch(label, update) : undefined), [label, tooltip, update]);
  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    outer.current?.focus({ preventScroll: true });
  }, [cut === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const setOuter = useCallback((element: HTMLSpanElement | null) => { outer.current = element; setRef(ref, element); }, [ref]);
  const mark = icon ?? (status && hasDot(status) ? <StatusDot kind={status} size="xs" className="ui-badge-dot" /> : null);
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true";
  const reachable = cut && !cut.nested && !hidden && tabIndex === undefined;
  const badge = (
    <span ref={setOuter} className={cn("ui-badge", className)} data-tone={status ? statusTone(status) : tone ?? "neutral"} data-status={status}
      data-appearance={appearance} data-size={size} data-count={isCount ? (String(count).length > 1 ? "many" : "one") : undefined}
      data-icon={icon ? "" : undefined} data-cut={cut ? "" : undefined} tabIndex={reachable ? 0 : tabIndex}
      style={minWidth ? { ...style, minWidth } : style} {...props}>
      {mark}
      {isCount ? count : <span ref={setLabel} className="ui-badge-label">{children}</span>}
    </span>
  );
  return cut ? <Tooltip content={cut.text} action={cut.nested}>{badge}</Tooltip> : badge;
}
