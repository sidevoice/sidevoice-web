import { useState, type KeyboardEvent } from "react";

/* A list moved through while the focus stays in a field (a combobox): the keys typed in a field are not counted as the
 * keyboard's (lib/input-modality.ts), so the list says itself when they moved its highlight, and the row wears the focus
 * ring (`data-keys` on the list; styles/components.css). Typing that filters the list moves it too: its owner says so
 * (`set`). */
const MOVES: ReadonlySet<string> = new Set(["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"]);

export function useKeyedList() {
  const [keys, setKeys] = useState(false);
  return {
    /** For the list's `data-keys`. */
    keys: keys || undefined,
    set: setKeys,
    onKeyDown: (event: KeyboardEvent) => { if (MOVES.has(event.key)) setKeys(true); },
    onPointerMove: () => setKeys(false),
  };
}
