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
 * stylesheet's (transitions, so a new choice mid-flight retargets).
 *
 * A glide (a new choice, once ready) also says how it goes, for an indicator that moves its edges one by one (a navigation's,
 * ui/styles/components.css): --ind-dur, its time, longer for a longer way but less than in step with it; and the lag of each
 * edge (--ind-lag-t / -b / -l / -r), 0 for the edges that lead and some 10–30 ms for the ones that trail, so the shape
 * stretches toward where it goes and settles there (per-component §25, two-edge travel). `data-indicator-edges` says the
 * engine can animate an edge (a registered custom property, @property); without it the CSS keeps the plain slide. */

const BOX = ["--ind-x", "--ind-y", "--ind-w", "--ind-h"] as const;
const PLACED = "data-indicator-placed";
const READY = "data-indicator-ready";
const EDGES = "data-indicator-edges";

/** A glide's time, in ms: a hop to the next entry the shortest; four entries or more the longest, which with its lag stays
 *  under the 300ms a moving control is given (best-practices §1.2). */
const GLIDE_MIN = 240, GLIDE_MAX = 280;
/** How far the shape stretches at the fastest of its way: this share of the way, never more than this many px. */
const STRETCH_SHARE = 0.4, STRETCH_MAX = 36;
/** The snappy spring's steepest slope (ui/styles/tokens.css --sv-spring-snappy: 0.107 of the way in a 32nd of its time). */
const SPRING_SLOPE = 3.4;

/** How a glide from `from` to `to` goes (boxes as [x, y, w, h]): its time, and each edge's lag. Down the list the top edge
 *  trails, up it the bottom one; across, the edge it moves away from. The lag is what makes the stretch: the leading edge
 *  is that far ahead at the spring's fastest, so `lag = stretch × time / (slope × way)`. */
export function glide(from: readonly number[], to: readonly number[]) {
  const [x0, y0, w0, h0] = from, [x1, y1, w1, h1] = to;
  const edges = { l: x1 - x0, r: x1 + w1 - (x0 + w0), t: y1 - y0, b: y1 + h1 - (y0 + h0) };
  const way = Math.max(...Object.values(edges).map(Math.abs));
  const duration = Math.round(Math.min(GLIDE_MAX, Math.max(GLIDE_MIN, 200 + 6 * Math.sqrt(way))));
  const lag = way ? Math.round(Math.min(STRETCH_SHARE * way, STRETCH_MAX) * duration / (SPRING_SLOPE * way)) : 0;
  const down = Math.sign(edges.t + edges.b), right = Math.sign(edges.l + edges.r);
  return { duration, lag: { t: down > 0 ? lag : 0, b: down < 0 ? lag : 0, l: right > 0 ? lag : 0, r: right < 0 ? lag : 0 } };
}

/** Whether this engine animates a registered custom property (@property; CSS.registerProperty ships with it). */
const animatesEdges = () => typeof CSS !== "undefined" && typeof CSS.registerProperty === "function";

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
    let last: number[] | null = null;
    if (animatesEdges()) node.setAttribute(EDGES, "");
    place.current = (moves) => {
      const item = find.current();
      const box = item ? boxIn(item, node) : null;
      if (!box) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = null;
        node.removeAttribute(PLACED);
        node.removeAttribute(READY);
        return;
      }
      if (last && box.join() === last.join()) return;
      const from = last;
      last = box;
      // Taken at once: `-ready` off for this frame, back on the next.
      if (!moves || !node.hasAttribute(READY) || !from) {
        node.removeAttribute(READY);
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { frame = 0; node.setAttribute(READY, ""); });
      } else {
        // A glide: how it goes, set before where it goes (both read in the same style change).
        const { duration, lag } = glide(from, box);
        node.style.setProperty("--ind-dur", duration + "ms");
        for (const edge of ["t", "b", "l", "r"] as const) node.style.setProperty(`--ind-lag-${edge}`, lag[edge] + "ms");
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
