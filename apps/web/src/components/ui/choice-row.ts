import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

/* What Tabs and Segmented share, and only that: the item shape, arrow-key roving and the sliding indicator's measure. Not a
 * component: each primitive is its own file and its own catalogue entry. */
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

/** The selected item's place in its row, as --ind-x / --ind-w on the row: one indicator element slides between items instead
 *  of each item changing its own background (ds-polish/segmented-tabs.md). Measured again whenever the row or a label
 *  changes size (another language). The first place is set with no transition (`data-ready` comes a frame later), so it
 *  never flies in from the start. */
export function useIndicator(row: RefObject<HTMLDivElement | null>, refs: RefObject<(HTMLButtonElement | null)[]>, index: number) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const node = row.current;
    if (!node) return;
    const place = () => {
      const item = refs.current[index];
      if (!item) { node.style.removeProperty("--ind-w"); return; }
      node.style.setProperty("--ind-x", item.offsetLeft + "px");
      node.style.setProperty("--ind-w", item.offsetWidth + "px");
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(node);
    refs.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, [row, refs, index]);
  useLayoutEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  return ready;
}

