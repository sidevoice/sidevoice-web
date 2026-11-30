import { useId, useRef } from "react";
import { cn } from "../../lib/cn";
import { useIndicator, useRoving, type Item } from "./choice-row";

/* Tabs: switch which panel shows. Each tab controls `${idPrefix}-panel-${value}`, which the caller renders. */
export function Tabs<Value extends string>({ items, value, onChange, label, idPrefix, className }: { items: Item<Value>[]; value: Value; onChange: (value: Value) => void; label: string; idPrefix?: string; className?: string }) {
  const auto = useId();
  const prefix = idPrefix ?? auto;
  const { refs, onKeyDown } = useRoving(items, value, onChange);
  const row = useRef<HTMLDivElement>(null);
  const ready = useIndicator(row, refs, items.findIndex((item) => item.value === value));
  return (
    <div ref={row} className={cn("ui-tabs", className)} role="tablist" aria-label={label} onKeyDown={onKeyDown} data-ready={ready || undefined}>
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
