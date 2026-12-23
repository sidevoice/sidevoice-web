import { useId, useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { useRoving, type Item } from "./choice-row";
import { useIndicator } from "./indicator";

/* Tabs: switch which panel shows. Each tab controls `${idPrefix}-panel-${value}`, which the caller renders (TabPanel). */
export function Tabs<Value extends string>({ items, value, onChange, label, idPrefix, className }: { items: Item<Value>[]; value: Value; onChange: (value: Value) => void; label: string; idPrefix?: string; className?: string }) {
  const auto = useId();
  const prefix = idPrefix ?? auto;
  const { refs, onKeyDown } = useRoving(items, value, onChange);
  const row = useRef<HTMLDivElement>(null);
  const index = items.findIndex((item) => item.value === value);
  useIndicator(row, () => refs.current[index], index);
  // A row narrower than its tabs scrolls: the chosen one is brought into it (the row alone moves, never the page).
  useLayoutEffect(() => {
    const strip = row.current, tab = refs.current[index];
    if (!strip || !tab) return;
    const start = tab.offsetLeft, end = start + tab.offsetWidth;
    if (start < strip.scrollLeft) strip.scrollLeft = start;
    else if (end > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = end - strip.clientWidth;
  }, [index, refs]);
  return (
    <div ref={row} className={cn("ui-tabs", className)} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      <span className="ui-tabs-indicator" aria-hidden />
      {items.map((item, index) => (
        <button key={item.value} ref={(node) => { refs.current[index] = node; }} type="button" role="tab" className="ui-tab" id={`${prefix}-tab-${item.value}`}
          aria-selected={item.value === value} aria-controls={`${prefix}-panel-${item.value}`} tabIndex={item.value === value ? 0 : -1}
          disabled={item.disabled} onClick={() => onChange(item.value)}>
          {item.icon}<span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

/* The panel a tab shows: the caller draws the chosen tab's, with the Tabs' `idPrefix` and that tab's `value`, so the tab
 * controls it and it is named by the tab. Its look is its place's. */
export function TabPanel({ idPrefix, value, ...props }: Omit<HTMLAttributes<HTMLDivElement>, "role" | "id"> & { idPrefix: string; value: string }) {
  return <div role="tabpanel" id={`${idPrefix}-panel-${value}`} aria-labelledby={`${idPrefix}-tab-${value}`} {...props} />;
}
