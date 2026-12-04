import { forwardRef, useId, useLayoutEffect, useMemo, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { RadioGroupContext, useRadioItem, type RadioGroupState } from "./radio-item";

const RADIO = '[role="radio"]';
const unavailable = (radio: HTMLElement) => (radio as HTMLButtonElement).disabled || radio.getAttribute("aria-disabled") === "true";

type Named = { label: string; "aria-labelledby"?: never } | { label?: never; "aria-labelledby": string };

export type RadioGroupProps<Value extends string> = Omit<HTMLAttributes<HTMLDivElement>, "role" | "aria-label" | "aria-labelledby" | "defaultValue"> & Named & {
  /** The chosen item's value; none chosen yet when it matches no item. */
  value?: Value;
  /** An item with a `value` (a Radio, a ChoiceCard given one) was chosen: by a press, Space, or an arrow key. */
  onValueChange?(value: Value): void;
  /** Every item disabled (a setting that another turns off). */
  disabled?: boolean;
  children: ReactNode;
};

/* One choice of a few, all in sight (M1 §4 RadioGroup; WAI-ARIA radio group): a `radiogroup`, named (`label`, or the id of
 * what names it), whose items are Radio rows or ChoiceCards. The group is one stop for Tab, on the chosen item (the first one
 * when none is chosen); the arrow keys move to the next or previous item, round the ends, and choose it as they go, Home and
 * End to the first and the last, skipping what is disabled. An item chooses through its own press, so a key does exactly
 * what a click does: items with a `value` choose through the group (`onValueChange`), a ChoiceCard with its own `selected`
 * and `onSelect` through those. Items are found as they are drawn, wherever they sit inside it (a row's control, a grid's
 * cell), but not in a group inside it; the keys are theirs only (a modified arrow, or one typed in a field inside it, is left
 * alone). Look: styles/components.css. */
export function RadioGroup<Value extends string>({ value, onValueChange, disabled = false, label, className, onKeyDown, children, ...props }: RadioGroupProps<Value>) {
  const node = useRef<HTMLDivElement>(null);
  const change = useRef(onValueChange);
  change.current = onValueChange;
  const context = useMemo<RadioGroupState>(() => ({ value, disabled, select: (next) => change.current?.(next as Value) }), [value, disabled]);
  const radios = () => [...(node.current?.querySelectorAll<HTMLElement>(RADIO) ?? [])].filter((radio) => radio.parentElement?.closest('[role="radiogroup"]') === node.current);
  const available = () => radios().filter((radio) => !unavailable(radio));
  // One stop for Tab: the chosen item, else the first that can be chosen. Kept on the elements themselves (items take no
  // tabIndex of their own), again whenever the items, their choice or what is disabled change.
  const tabStop = useRef(() => {});
  tabStop.current = () => {
    const all = radios();
    const open = all.filter((radio) => !unavailable(radio));
    const stop = open.find((radio) => radio.getAttribute("aria-checked") === "true") ?? open[0];
    for (const radio of all) radio.tabIndex = radio === stop ? 0 : -1;
  };
  useLayoutEffect(() => tabStop.current());
  useLayoutEffect(() => {
    const group = node.current;
    if (!group || typeof MutationObserver === "undefined") return;
    const watch = new MutationObserver(() => tabStop.current());
    watch.observe(group, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-checked", "disabled", "aria-disabled"] });
    return () => watch.disconnect();
  }, []);
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    // A modified arrow is the browser's or the system's (Alt+Left goes back), and keys typed in anything but an item (a field
    // inside the group) are that thing's.
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !(event.target as HTMLElement).closest?.(RADIO)) return;
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    const edge = event.key === "Home" ? "first" : event.key === "End" ? "last" : null;
    if (!step && !edge) return;
    const open = available();
    if (!open.length) return;
    // From the item that has focus (or the chosen one, when focus is elsewhere in the group).
    const from = open.findIndex((radio) => radio === document.activeElement || radio.contains(document.activeElement));
    const at = from >= 0 ? from : open.findIndex((radio) => radio.getAttribute("aria-checked") === "true");
    const next = edge === "first" ? open[0] : edge === "last" ? open[open.length - 1] : open[((at < 0 ? (step > 0 ? -1 : 0) : at) + step + open.length) % open.length];
    event.preventDefault();
    next.focus();
    if (next.getAttribute("aria-checked") !== "true") next.click();
  }
  return (
    <RadioGroupContext.Provider value={context}>
      <div ref={node} role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} {...props} className={cn("ui-radio-group", className)} onKeyDown={keys}>
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

export type RadioProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value" | "role" | "type" | "tabIndex"> & {
  /** What choosing it sets: the group's `value` while it is the chosen one. */
  value: string;
  /** A line under its label about what it means (its accessible description). */
  description?: ReactNode;
};

/* One item of a RadioGroup as a row: a ring that fills with the accent's dot when it is chosen (the compact choice's, on the
 * snappy spring), its label, and a line about it under the label. Its label is its name (an `aria-label` replaces it), the line
 * its description. Look: styles/components.css. */
export const Radio = forwardRef<HTMLButtonElement, RadioProps>(function Radio({ value, description, disabled, className, onClick, children, ...props }, ref) {
  const item = useRadioItem(value);
  const labelId = useId(), descriptionId = useId();
  const checked = item?.checked ?? false;
  return (
    <button ref={ref} type="button" aria-labelledby={props["aria-label"] ? undefined : labelId} aria-describedby={description ? descriptionId : undefined} {...props} role="radio"
      aria-checked={checked} data-selected={checked || undefined} disabled={disabled || item?.disabled} className={cn("ui-radio", className)}
      onClick={(event) => { onClick?.(event); if (!event.defaultPrevented && !checked) item?.select(); }}>
      <span className="ui-choice-radio" aria-hidden />
      <span className="ui-radio-text">
        <span className="ui-radio-label" id={labelId}>{children}</span>
        {description && <span className="ui-radio-description" id={descriptionId}>{description}</span>}
      </span>
    </button>
  );
});
