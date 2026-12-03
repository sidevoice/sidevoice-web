import { useRef } from "react";
import { cn } from "../lib/cn";
import { useRoving, type Item } from "./choice-row";
import { useIndicator } from "./indicator";
import { useSegmentDrag } from "./thumb-drag";

/* A segmented control: one value of a few, all in sight — a radio group drawn as joined buttons on a sunken track, the
 * selected one marked by a raised indicator that slides to it on a spring; a pointer over another previews it with a neutral
 * wash of the indicator's shape. The indicator can be dragged (thumb-drag.ts): pressed on the chosen segment it reacts, moved
 * it follows the pointer along the row, let go it snaps to the nearest segment and chooses it; a click and the arrow keys
 * choose as before. A label too long for its segment is cut with an ellipsis (its name stays whole). */
export function Segmented<Value extends string>({ items, value, onChange, label, size = "md", className }: { items: Item<Value>[]; value: Value; onChange: (value: Value) => void; label: string; size?: "sm" | "md"; className?: string }) {
  const { refs, onKeyDown } = useRoving(items, value, onChange);
  const row = useRef<HTMLDivElement>(null);
  const index = items.findIndex((item) => item.value === value);
  useIndicator(row, () => refs.current[index], index);
  const drag = useSegmentDrag({ row, buttons: refs, chosen: index, choose: (next) => onChange(items[next].value) });
  return (
    <div ref={row} className={cn("ui-segmented", size === "sm" && "ui-segmented--sm", className)} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} {...drag}>
      <span className="ui-segmented-indicator" aria-hidden />
      {items.map((item, index) => (
        <button key={item.value} ref={(node) => { refs.current[index] = node; }} type="button" role="radio" className="ui-segment"
          aria-checked={item.value === value} tabIndex={item.value === value ? 0 : -1} disabled={item.disabled} onClick={() => onChange(item.value)}>
          {item.icon}<span className="ui-segment-label">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
