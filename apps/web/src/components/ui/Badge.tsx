import { useCallback, useEffect, useLayoutEffect, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { StatusDot } from "./StatusDot";
import { Tooltip } from "./Tooltip";
import { hasDot, statusTone, type Status } from "./status";

/** A fact's colour (a model's hardware, "Recommended", "New", the voice's): never a live state's, which is `status`. */
export type BadgeTone = "neutral" | "accent" | "voice";
export type BadgeAppearance = "soft" | "outline" | "solid" | "glass";
export type BadgeSize = "xs" | "sm" | "md" | "stage";

/** A fact names its tone; a live state names its meaning (components/ui/status.ts), which decides its colour and its
 *  dot: one or the other, never both. A state is soft or outline only: solid is a count's, glass the stage's, and neither
 *  says a state's colour.
 *  - appearance soft: a tinted fill (default); outline: a hairline in its own colour and a 6% wash (a row's status beside
 *    its name); solid: the tone's fill (a count on an icon); glass: the call stage's translucent label. */
type BadgeColour =
  | { tone?: BadgeTone; status?: never; appearance?: BadgeAppearance }
  | { status: Status; tone?: never; appearance?: "soft" | "outline" };

export type BadgeProps = ComponentPropsWithRef<"span"> & BadgeColour & {
  /** 16 / 20 / 24 px, or em-based on the stage. xs only for dense lists (the logs). */
  size?: BadgeSize;
  /** At its start, in the dot's place (a status's icon takes it: Allowed's check). */
  icon?: ReactNode;
  /** A count instead of a word: tabular, a circle while it is one digit. */
  count?: number;
  /** Dense columns line up (the logs' piece names): the badge never narrower than this. */
  minWidth?: string;
  /** Its whole label in a Tooltip while it is cut short. False where the caller wraps it in a tooltip of its own, which
   *  then says the whole label, or where its label is never cut (a long list of short words: nothing is measured). */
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

/** Whether `label`'s text runs past its box: whole pixels first; where they differ by one only (a fractional width at
 *  some zoom), the text's own width against the box's, so a label that just fits is not taken for one cut short. */
function overflows(label: HTMLElement) {
  const over = label.scrollWidth - label.clientWidth;
  if (over <= 0) return false;
  if (over > 1 || typeof document.createRange !== "function") return true;
  const range = document.createRange();
  range.selectNodeContents(label);
  if (typeof range.getBoundingClientRect !== "function") return true;
  return range.getBoundingClientRect().width > label.getBoundingClientRect().width + 0.01;
}

/** The label's whole text while it is cut short (an ellipsis), and whether the badge sits inside a control; else null. A
 *  label out of the page (it measures nothing) is never cut. */
function measure(label: HTMLElement | null): Cut {
  if (!label?.isConnected || !overflows(label)) return null;
  const text = (label.textContent ?? "").trim();
  return text ? { text, nested: !!label.parentElement?.parentElement?.closest(CONTROL) } : null;
}

/* A word or a count that says a status or a fact (ds-polish/badge.md). Never a control: what is pressed is a Chip; a mark
 * with no word is a StatusDot. The word carries the meaning and the colour repeats it. One line, always (operator,
 * 2026-11-30): never broken in two; where its row has no room it is cut short with an ellipsis, its whole label in a
 * Tooltip (only then) and, always, in what a screen reader reads, for the text is all there. Cut short on its own, it is
 * reachable by keyboard for its tooltip; inside a control (a button, an option, a label) the control keeps the press and
 * the focus. Cut short or not, it is the same element (the Tooltip stays, turned on and off), so nothing is drawn again
 * as it crosses the line. */
export function Badge({ tone, status, appearance = "soft", size = "md", icon, count, minWidth, tooltip = true, className, style, children, tabIndex, ...props }: BadgeProps) {
  const isCount = count !== undefined;
  const measured = tooltip && !isCount;
  const [label, setLabel] = useState<HTMLSpanElement | null>(null);
  const [cut, setCut] = useState<Cut>(null);
  const update = useCallback(() => {
    const next = measured ? measure(label) : null;
    setCut((previous) => (previous?.text === next?.text && previous?.nested === next?.nested ? previous : next));
  }, [label, measured]);
  // As it is drawn and its words change; then whenever its label's box changes size (its row, the window).
  useLayoutEffect(() => update(), [update, children, size]);
  useEffect(() => (label && measured ? watch(label, update) : undefined), [label, measured, update]);
  const mark = icon ?? (status && hasDot(status) ? <StatusDot kind={status} size="xs" className="ui-badge-dot" /> : null);
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true";
  const reachable = cut && !cut.nested && !hidden && tabIndex === undefined;
  // Its own attributes after the caller's: no data-tone or tabIndex from outside paints a state or a stop of its own.
  const badge = (
    <span {...props} className={cn("ui-badge", className)} data-tone={status ? statusTone(status) : tone ?? "neutral"} data-status={status}
      data-appearance={appearance} data-size={size} data-count={isCount ? (String(count).length > 1 ? "many" : "one") : undefined}
      data-icon={icon ? "" : undefined} data-cut={cut ? "" : undefined} tabIndex={reachable ? 0 : tabIndex}
      style={minWidth ? { ...style, minWidth } : style}>
      {mark}
      {isCount ? count : <span ref={setLabel} className="ui-badge-label">{children}</span>}
    </span>
  );
  return measured ? <Tooltip content={cut?.text} enabled={!!cut} action={!cut || cut.nested}>{badge}</Tooltip> : badge;
}
