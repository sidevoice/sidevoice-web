import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";

/* A thumb that can be dragged (operator, 2026-12-03): Segmented's indicator and Switch's thumb. Pressed, it reacts (its own
 * press look: the stylesheet's); moved past a few px, it is a drag — the pointer is captured and the thumb follows it, drawn
 * by inline styles with no transition (direct manipulation, under reduced motion too); let go, it snaps to the nearest option
 * on the stylesheet's own transition — the inline styles go in the same frame as the choice changes (flushSync), so it runs
 * from where it was let go, never back first; reduced motion or a page held still have no transition, so it is there at once.
 * A press that never moved is a click as before, and the keyboard is untouched. The click a drag ends with is swallowed: the
 * drag has chosen. Cancelled (the browser takes the touch for a scroll, the capture is lost), it snaps back, choosing
 * nothing. Touch: the controls let a horizontal move through to the page's script (touch-action: pan-y, components.css). */

/** How far, in px, a press moves before it is a drag. */
export const DRAG_SLOP = 4;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const primary = (event: ReactPointerEvent) => event.isPrimary !== false && (event.pointerType !== "mouse" || event.button === 0);
/** The pointer's x in `node`'s own layout px (a scaled ancestor's transform taken out), from its left edge. */
function xIn(node: HTMLElement, clientX: number) {
  const rect = node.getBoundingClientRect();
  const k = rect.width ? node.offsetWidth / rect.width : 1;
  return (clientX - rect.left) * (Number.isFinite(k) && k > 0 ? k : 1);
}
function capture(node: Element, id: number) {
  try { node.setPointerCapture?.(id); } catch { /* a pointer the engine no longer tracks */ }
}

/** Where a thumb centred at `center` is drawn over `boxes` ([left, width] of each option, in order along the row) — its width
 *  passing from one option's to the next's as it goes — and which option it is over. */
export function thumbOver(center: number, boxes: readonly (readonly [number, number])[]) {
  const centers = boxes.map(([left, width]) => left + width / 2);
  const at = clamp(center, centers[0], centers[centers.length - 1]);
  let i = 0;
  while (i < centers.length - 2 && at > centers[i + 1]) i++;
  const span = centers[i + 1] - centers[i];
  const t = boxes.length > 1 && span > 0 ? clamp((at - centers[i]) / span, 0, 1) : 0;
  const width = boxes.length > 1 ? boxes[i][1] + t * (boxes[i + 1][1] - boxes[i][1]) : boxes[0][1];
  const under = centers.reduce((best, c, index) => (Math.abs(c - at) < Math.abs(centers[best] - at) ? index : best), 0);
  return { left: at - width / 2, width, center: at, under };
}

/** The option nearest `center` that can be chosen (`enabled`), or -1. */
export function nearestEnabled(center: number, boxes: readonly (readonly [number, number])[], enabled: readonly boolean[]) {
  let best = -1;
  boxes.forEach(([left, width], index) => {
    if (!enabled[index]) return;
    const distance = Math.abs(left + width / 2 - center);
    if (best < 0 || distance < Math.abs(boxes[best][0] + boxes[best][1] / 2 - center)) best = index;
  });
  return best;
}

type SegmentDrag = { id: number; start: number; grab: number; boxes: [number, number][]; moved: boolean; center: number };

/** Segmented's indicator, dragged from the chosen segment along the row (`row`, the radiogroup; `buttons`, its segments in
 *  order; `chosen`, the chosen one's index). */
export function useSegmentDrag({ row, buttons, chosen, choose }: {
  row: RefObject<HTMLElement | null>; buttons: RefObject<(HTMLButtonElement | null)[]>; chosen: number; choose: (index: number) => void;
}) {
  const drag = useRef<SegmentDrag | null>(null);
  const swallow = useRef(false);
  const indicator = () => row.current?.querySelector<HTMLElement>(":scope > .ui-segmented-indicator") ?? null;
  const mark = (under: number | null) => buttons.current.forEach((button, index) => button?.toggleAttribute("data-under", index === under));

  const end = (event: ReactPointerEvent, commit: boolean) => {
    const node = row.current, current = drag.current;
    if (!node || !current || event.pointerId !== current.id) return;
    drag.current = null;
    node.removeAttribute("data-grabbed");
    if (!current.moved) return;
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 0);
    const enabled = buttons.current.map((button) => !!button && !button.disabled);
    const target = commit ? nearestEnabled(current.center, current.boxes, enabled) : -1;
    mark(null);
    node.removeAttribute("data-dragging");
    const thumb = indicator();
    // The choice first, then the inline place let go, in one frame: the indicator runs from where it was let go.
    if (target >= 0 && target !== chosen) {
      flushSync(() => choose(target));
      if (node.contains(document.activeElement)) buttons.current[target]?.focus({ preventScroll: true });
    }
    for (const name of ["transition", "translate", "width"]) thumb?.style.removeProperty(name);
  };

  return {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      const node = row.current, button = buttons.current[chosen];
      if (!node || drag.current || !primary(event) || !button || button.disabled || !button.contains(event.target as Node)) return;
      const boxes = buttons.current.map((each): [number, number] => each ? [each.offsetLeft, each.offsetWidth] : [0, 0]);
      const x = xIn(node, event.clientX);
      const center = boxes[chosen][0] + boxes[chosen][1] / 2;
      drag.current = { id: event.pointerId, start: x, grab: x - center, boxes, moved: false, center };
      node.setAttribute("data-grabbed", "");
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const node = row.current, current = drag.current, thumb = indicator();
      if (!node || !current || !thumb || event.pointerId !== current.id) return;
      const x = xIn(node, event.clientX);
      if (!current.moved) {
        if (Math.abs(x - current.start) < DRAG_SLOP) return;
        current.moved = true;
        // Captured only once it is a drag: a press that never moves stays the segment's click.
        capture(node, current.id);
        node.setAttribute("data-dragging", "");
      }
      event.preventDefault();
      const place = thumbOver(x - current.grab, current.boxes);
      current.center = place.center;
      thumb.style.transition = "none";
      thumb.style.translate = `${place.left}px 0`;
      thumb.style.width = `${place.width}px`;
      mark(place.under);
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => end(event, true),
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => end(event, false),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => end(event, false),
    onClickCapture(event: ReactMouseEvent) {
      if (!swallow.current) return;
      swallow.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

type SwitchDrag = { id: number; start: number; from: number; travel: number; pad: number; size: number; moved: boolean; offset: number };

/** A switch's geometry at rest, from its own custom properties (components.css --sw-w / --sw-thumb / --sw-pad, which no press
 *  changes: the press stretches the thumb's box, not these), else as laid out. */
function geometry(node: HTMLElement, knob: HTMLElement) {
  const style = getComputedStyle(node);
  const px = (name: string) => parseFloat(style.getPropertyValue(name));
  const [width, size, pad] = [px("--sw-w"), px("--sw-thumb"), px("--sw-pad")];
  if ([width, size, pad].every(Number.isFinite)) return { travel: Math.max(0, width - size - 2 * pad), pad, size };
  return { travel: Math.max(0, node.clientWidth - knob.offsetWidth - 2 * knob.offsetLeft), pad: knob.offsetLeft, size: knob.offsetWidth };
}

/** Switch's thumb, dragged across its track (`track`, the switch; `checked`, where it rests). `choose` gets where it was let
 *  go: on past the middle, off before it. Returns the handlers, and `dragged()`: whether the click now arriving ends a drag. */
export function useSwitchDrag({ track, checked, choose }: { track: RefObject<HTMLButtonElement | null>; checked: boolean; choose: (on: boolean) => void }) {
  const drag = useRef<SwitchDrag | null>(null);
  const swallow = useRef(false);
  const thumb = () => track.current?.querySelector<HTMLElement>(":scope > .ui-switch-thumb") ?? null;

  const end = (event: ReactPointerEvent, commit: boolean) => {
    const node = track.current, current = drag.current;
    if (!node || !current || event.pointerId !== current.id) return;
    drag.current = null;
    if (!current.moved) return;
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 0);
    node.removeAttribute("data-dragging");
    node.removeAttribute("data-drag-side");
    const on = current.offset > current.travel / 2;
    if (commit && on !== checked) flushSync(() => choose(on));
    const knob = thumb();
    for (const name of ["transition", "animation", "translate", "scale", "width", "left"]) knob?.style.removeProperty(name);
  };

  return {
    handlers: {
      onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
        const node = track.current, knob = thumb();
        if (!node || !knob || drag.current || node.disabled || !primary(event)) return;
        // Its travel at rest: the track's width, less the thumb and its inset either side.
        const { travel, pad, size } = geometry(node, knob);
        drag.current = { id: event.pointerId, start: xIn(node, event.clientX), from: checked ? travel : 0, travel, pad, size, moved: false, offset: checked ? travel : 0 };
      },
      onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
        const node = track.current, current = drag.current, knob = thumb();
        if (!node || !current || !knob || event.pointerId !== current.id || !current.travel) return;
        const dx = xIn(node, event.clientX) - current.start;
        if (!current.moved) {
          if (Math.abs(dx) < DRAG_SLOP) return;
          current.moved = true;
          capture(node, current.id);
          node.setAttribute("data-dragging", "");
        }
        event.preventDefault();
        current.offset = clamp(current.from + dx, 0, current.travel);
        // Its rest size while it travels (the press's stretch would push it out of the track), no transition, no squash.
        knob.style.transition = "none";
        knob.style.animation = "none";
        knob.style.left = `${current.pad}px`;
        knob.style.width = `${current.size}px`;
        knob.style.scale = "1";
        knob.style.translate = `${current.offset}px 0`;
        // Which way it would land, so the track can say it before the release.
        node.setAttribute("data-drag-side", current.offset > current.travel / 2 ? "on" : "off");
      },
      onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => end(event, true),
      onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => end(event, false),
      onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => end(event, false),
    },
    dragged() {
      if (!swallow.current) return false;
      swallow.current = false;
      return true;
    },
  };
}
