import { useLayoutEffect, useRef, type RefObject } from "react";

/* One indicator that slides to what is chosen, instead of each item changing its own background (ds-polish/segmented-tabs.md;
 * per-component §4, §5, §25): Tabs' bar, Segmented's raised pill, a navigation's current entry. Shared code, not a shared
 * role: each keeps its own semantics (tablist, radiogroup, nav + aria-current).
 *
 * The container gets the chosen item's box as --ind-x / --ind-y / --ind-w / --ind-h, in the container's own scrolled
 * coordinates (an indicator absolutely placed in it scrolls with the items), measured in layout px (offset*), so a pressed
 * item's scale never shrinks it. `data-indicator-placed` says it has a place (the CSS hides it otherwise: nothing chosen, or
 * the chosen item not drawn), and `data-indicator-ready` lets the CSS move it. Only a new choice (`key`) moves it; a place
 * it takes for any other reason it takes at once, without `-ready` for a frame: the first one (so it never flies in from a
 * corner), and the chosen item moved or resized by the layout (a label in another language, a line under a name, an item
 * shown above it), so it never trails its item. Layout is read only on those changes; the motion itself is the
 * stylesheet's (transitions, so a new choice mid-flight retargets). */

const BOX = ["--ind-x", "--ind-y", "--ind-w", "--ind-h"] as const;
const PLACED = "data-indicator-placed";
const READY = "data-indicator-ready";

/** Where `item` lies in `container` (which must be positioned: the indicator's containing block), or null when it is not
 *  drawn (no offsetParent: hidden, or display none) or not inside it. */
function boxIn(item: HTMLElement, container: HTMLElement) {
  let x = 0, y = 0;
  let node: HTMLElement | null = item;
  while (node && node !== container) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent = node.offsetParent as HTMLElement | null;
    // An offset is from the parent's padding edge; the next one up is from that parent's border edge.
    if (parent && parent !== container) { x += parent.clientLeft; y += parent.clientTop; }
    node = parent;
  }
  return node === container ? [x, y, item.offsetWidth, item.offsetHeight] : null;
}

/** Keeps `container`'s indicator on `chosen()`, the item chosen now (read fresh on every measure). `key` changes with the
 *  choice (and only then does it move); `items` selects what is watched for size (default: every button in it). */
export function useIndicator(container: RefObject<HTMLElement | null>, chosen: () => HTMLElement | null | undefined, key: unknown, items = "button") {
  const find = useRef(chosen);
  find.current = chosen;
  const place = useRef<(moves: boolean) => void>(() => undefined);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    let frame = 0;
    let last = "";
    place.current = (moves) => {
      const item = find.current();
      const box = item ? boxIn(item, node) : null;
      if (!box) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = "";
        node.removeAttribute(PLACED);
        node.removeAttribute(READY);
        return;
      }
      const at = box.join();
      if (at === last) return;
      last = at;
      // Taken at once: `-ready` off for this frame, back on the next.
      if (!moves || !node.hasAttribute(READY)) {
        node.removeAttribute(READY);
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { frame = 0; node.setAttribute(READY, ""); });
      }
      BOX.forEach((name, index) => node.style.setProperty(name, box[index] + "px"));
      node.setAttribute(PLACED, "");
    };
    place.current(false);
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => place.current(false));
    const watch = () => {
      if (!resize) return;
      resize.disconnect();
      resize.observe(node);
      node.querySelectorAll(items).forEach((item) => resize.observe(item));
    };
    watch();
    const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { watch(); place.current(false); });
    mutation?.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-current", "aria-selected", "aria-checked", "hidden"] });
    return () => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      mutation?.disconnect();
      place.current = () => undefined;
    };
  }, [container, items]);
  useLayoutEffect(() => { place.current(true); }, [key]);
}

/** A navigation's current entry: the deepest one (`aria-current="page"`: a sub-entry), else the one that holds it
 *  (`aria-current="true"`). */
export function currentEntry(nav: HTMLElement | null) {
  return nav?.querySelector<HTMLElement>('.ui-nav-item[aria-current="page"]') ?? nav?.querySelector<HTMLElement>(".ui-nav-item[aria-current]") ?? null;
}
