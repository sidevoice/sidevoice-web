import { useRef, type KeyboardEvent, type ReactNode } from "react";

/* What Tabs and Segmented share, and only that: the item shape and arrow-key roving (their sliding indicator is indicator.ts,
 * which a navigation shares too). Not a component: each primitive is its own file and its own catalogue entry. */
export type Item<Value extends string> = { value: Value; label: ReactNode; icon?: ReactNode; disabled?: boolean };

/** Arrow keys move between items and choose as they go, as the WAI-ARIA tabs and radio patterns do. */
export function useRoving<Value extends string>(items: Item<Value>[], value: Value, onChange: (value: Value) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const edge = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
    if (!step && edge === null) return;
    event.preventDefault();
    const enabled = items.map((item, index) => (item.disabled ? -1 : index)).filter((index) => index >= 0);
    const at = enabled.indexOf(items.findIndex((item) => item.value === value));
    const next = edge !== null ? (edge === 0 ? enabled[0] : enabled[enabled.length - 1]) : enabled[(at + step + enabled.length) % enabled.length];
    onChange(items[next].value);
    refs.current[next]?.focus();
  }
  return { refs, onKeyDown };
}
