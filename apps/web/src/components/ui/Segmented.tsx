import { useRef } from "react";
import { cn } from "../../lib/cn";
import { useIndicator, useRoving, type Item } from "./choice-row";

/* A segmented control: one value of a few, all in sight — a radio group drawn as joined buttons on a sunken track, the
 * selected one marked by a raised indicator that slides to it on a spring. */
export function Segmented<Value extends string>({ items, value, onChange, label, size = "md", className }: { items: Item<Value>[]; value: Value; onChange: (value: Value) => void; label: string; size?: "sm" | "md"; className?: string }) {
  const { refs, onKeyDown } = useRoving(items, value, onChange);
  const row = useRef<HTMLDivElement>(null);
  const ready = useIndicator(row, refs, items.findIndex((item) => item.value === value));
  return (
    <div ref={row} className={cn("ui-segmented", size === "sm" && "ui-segmented--sm", className)} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} data-ready={ready || undefined}>
      <span className="ui-segmented-indicator" aria-hidden />
      {items.map((item, index) => (
        <button key={item.value} ref={(node) => { refs.current[index] = node; }} type="button" role="radio" className="ui-segment"
          aria-checked={item.value === value} tabIndex={item.value === value ? 0 : -1} disabled={item.disabled} onClick={() => onChange(item.value)}>
          {item.icon}<span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
