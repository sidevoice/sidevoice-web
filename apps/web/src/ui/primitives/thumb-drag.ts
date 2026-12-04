import { useEffect, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";

/* A thumb that can be dragged (operator, 2026-12-03): Segmented's indicator and Switch's thumb. Pressed, it reacts (its own
 * press look: the stylesheet's); moved past a few px, it is a drag — the pointer is captured and the thumb follows it, drawn
 * by inline styles with no transition (direct manipulation, under reduced motion too); let go, it snaps to the nearest option
 * on the stylesheet's own transition, from where it was let go. The choice is made in the same frame (flushSync); a caller that
 * takes the value later (it asks someone first) keeps the thumb where it was let go to — held there inline — until the value
 * comes, or for HOLD_MS, after which it goes back to whatever is chosen. Reduced motion or a page held still have no
 * transition: it is there at once. A press that never moved is a click as before, and the keyboard is untouched. The click a
 * drag ends with is swallowed: the drag has chosen. Cancelled (the browser takes the touch for a scroll, the capture is lost),
 * it snaps back, choosing nothing; a press let go where the control never hears it (outside it, before it captured) is
 * forgotten by the window's own pointerup. Touch: the controls let a horizontal move through to the page's script
 * (touch-action: pan-y pinch-zoom, components.css). */

/** How far, in px, a press moves before it is a drag. */
export const DRAG_SLOP = 4;
/** How long a thumb let go waits for a value its caller takes later, before it goes back. */
export const HOLD_MS = 2000;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const primary = (event: ReactPointerEvent) => event.isPrimary !== false && (event.pointerType !== "mouse" || event.button === 0);
/** A mouse whose buttons are all up: a press that ended where the control never heard it. */
const released = (event: ReactPointerEvent) => event.pointerType === "mouse" && event.buttons === 0;
/** The pointer's x in `node`'s own layout px (a scaled ancestor's transform taken out), from its left edge. */
function xIn(node: HTMLElement, clientX: number) {
  const rect = node.getBoundingClientRect();
  const k = rect.width ? node.offsetWidth / rect.width : 1;
  return (clientX - rect.left) * (Number.isFinite(k) && k > 0 ? k : 1);
}
function capture(node: Element, id: number) {
  try { node.setPointerCapture?.(id); } catch { /* a pointer the engine no longer tracks */ }
}
/** Listens once, on the window, for `id`'s pointerup or pointercancel (after the control's own handlers, which see it first);
 *  returns how to stop listening. */
function onRelease(id: number, done: () => void) {
  const handle = (event: PointerEvent) => { if (event.pointerId === id) { stop(); done(); } };
  const stop = () => { window.removeEventListener("pointerup", handle); window.removeEventListener("pointercancel", handle); };
  window.addEventListener("pointerup", handle);
  window.addEventListener("pointercancel", handle);
  return stop;
}

/** Where a thumb centred at `center` is drawn over `boxes` ([left, width] of each option, in the options' order, which a
 *  right-to-left row lays out from the right) — its width passing from one option's to its neighbour's as it goes — and which
 *  option it is over. */
export function thumbOver(center: number, boxes: readonly (readonly [number, number])[]) {
  // Along the row from its left edge, whatever the options' order.
  const order = boxes.map((_, index) => index).sort((a, b) => boxes[a][0] - boxes[b][0]);
  const laid = order.map((index) => boxes[index]);
  const centers = laid.map(([left, width]) => left + width / 2);
  const at = clamp(center, centers[0], centers[centers.length - 1]);
  let i = 0;
  while (i < centers.length - 2 && at > centers[i + 1]) i++;
  const span = laid.length > 1 ? centers[i + 1] - centers[i] : 0;
  const t = span > 0 ? clamp((at - centers[i]) / span, 0, 1) : 0;
  const width = laid.length > 1 ? laid[i][1] + t * (laid[i + 1][1] - laid[i][1]) : laid[0][1];
  const nearest = centers.reduce((best, c, index) => (Math.abs(c - at) < Math.abs(centers[best] - at) ? index : best), 0);
  return { left: at - width / 2, width, center: at, under: order[nearest] };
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

type SegmentDrag = { id: number; start: number; grab: number; boxes: [number, number][]; enabled: boolean[]; moved: boolean; center: number; stop: () => void };
/** The indicator's inline place: its box (a slide), and its edges (an engine that animates them, indicator.ts). */
const PLACE = ["transition", "translate", "width", "--ind-l", "--ind-r"];

/** Segmented's indicator, dragged from the chosen segment along the row (`row`, the radiogroup; `buttons`, its segments in
 *  order; `chosen`, the chosen one's index). */
export function useSegmentDrag({ row, buttons, chosen, choose }: {
  row: RefObject<HTMLElement | null>; buttons: RefObject<(HTMLButtonElement | null)[]>; chosen: number; choose: (index: number) => void;
}) {
  const drag = useRef<SegmentDrag | null>(null);
  const swallow = useRef(false);
  // A segment let go on, until the caller chooses it (or HOLD_MS): the indicator is held there inline.
  const held = useRef<{ target: number; timer: number; focus: boolean } | null>(null);
  const indicator = () => row.current?.querySelector<HTMLElement>(":scope > .ui-segmented-indicator") ?? null;
  const mark = (under: number | null) => buttons.current.forEach((button, index) => button?.toggleAttribute("data-under", index === under));
  const letGo = () => {
    const thumb = indicator();
    for (const name of PLACE) thumb?.style.removeProperty(name);
  };
  const unhold = () => {
    if (!held.current) return;
    window.clearTimeout(held.current.timer);
    held.current = null;
    letGo();
  };
  /** Forgets a press or a drag: its marks, its listeners and the inline place (which then snaps back). */
  const forget = () => {
    const node = row.current, current = drag.current;
    drag.current = null;
    current?.stop();
    node?.removeAttribute("data-grabbed");
    node?.removeAttribute("data-dragging");
    mark(null);
    if (current?.moved && !held.current) letGo();
  };

  // The value came: what the hold was for (or something else) is now the indicator's own place.
  useLayoutEffect(() => {
    const hold = held.current;
    if (!hold) return;
    const reached = chosen === hold.target;
    unhold();
    if (reached && hold.focus) buttons.current[chosen]?.focus({ preventScroll: true });
  }, [chosen, buttons]);
  useEffect(() => () => { unhold(); drag.current?.stop(); }, []);

  const end = (pointerId: number, commit: boolean) => {
    const node = row.current, current = drag.current;
    if (!node || !current || pointerId !== current.id) return;
    if (!current.moved) { forget(); return; }
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 0);
    const target = commit ? nearestEnabled(current.center, current.boxes, current.enabled) : -1;
    const thumb = indicator();
    if (target >= 0 && target !== chosen && thumb) {
      // Held on where it was let go to, on the stylesheet's transition from where it is: an engine that animates the edges
      // moves them (its box follows them), else the box itself.
      const [left, width] = current.boxes[target];
      unhold();
      thumb.style.removeProperty("transition");
      if (node.hasAttribute("data-indicator-edges")) {
        thumb.style.removeProperty("translate");
        thumb.style.removeProperty("width");
      } else {
        thumb.style.translate = `${left}px 0`;
        thumb.style.width = `${width}px`;
      }
      thumb.style.setProperty("--ind-l", `${left}px`);
      thumb.style.setProperty("--ind-r", `${left + width}px`);
      held.current = { target, timer: window.setTimeout(unhold, HOLD_MS), focus: node.contains(document.activeElement) };
      forget();
      // The choice in the same frame: a caller that takes it at once lets the hold go before anything is drawn.
      flushSync(() => choose(target));
      return;
    }
    forget();
  };

  return {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      const node = row.current, button = buttons.current[chosen];
      // A press or a drag the control lost track of is forgotten first.
      if (drag.current) forget();
      if (!node || !primary(event) || !button || button.disabled || !button.contains(event.target as Node)) return;
      const boxes = buttons.current.map((each): [number, number] => each ? [each.offsetLeft, each.offsetWidth] : [0, 0]);
      const enabled = buttons.current.map((each) => !!each && !each.disabled);
      const x = xIn(node, event.clientX);
      const center = boxes[chosen][0] + boxes[chosen][1] / 2;
      const id = event.pointerId;
      drag.current = { id, start: x, grab: x - center, boxes, enabled, moved: false, center, stop: onRelease(id, () => end(id, true)) };
      node.setAttribute("data-grabbed", "");
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const current = drag.current;
      if (!current || event.pointerId !== current.id) return;
      if (released(event)) { forget(); return; }
      const node = row.current, thumb = indicator();
      if (!node || !thumb) return;
      const x = xIn(node, event.clientX);
      if (!current.moved) {
        if (Math.abs(x - current.start) < DRAG_SLOP) return;
        current.moved = true;
        unhold();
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
      thumb.style.setProperty("--ind-l", `${place.left}px`);
      thumb.style.setProperty("--ind-r", `${place.left + place.width}px`);
      // What it is over, as a release would choose: never a segment that can't be chosen.
      mark(nearestEnabled(place.center, current.boxes, current.enabled));
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => end(event.pointerId, true),
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => end(event.pointerId, false),
    // Its own capture lost, not a child's: taking the capture from where a touch put it implicitly (the segment's words)
    // fires the words' lostpointercapture, which bubbles here.
    onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => { if (event.target === row.current) end(event.pointerId, false); },
    onClickCapture(event: ReactMouseEvent) {
      if (!swallow.current) return;
      swallow.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

type SwitchDrag = { id: number; start: number; from: number; travel: number; pad: number; size: number; moved: boolean; offset: number; stop: () => void };
const KNOB = ["transition", "animation", "translate", "scale", "width", "left"];

/** A switch's geometry at rest, in px as the engine resolves it (whatever unit the stylesheet writes): the track's width, the
 *  thumb's size (its height: a press stretches its width, never that) and its inset (its top); else as laid out. */
function geometry(node: HTMLElement, knob: HTMLElement) {
  const track = getComputedStyle(node), thumb = getComputedStyle(knob);
  const [width, size, pad] = [parseFloat(track.width), parseFloat(thumb.height), parseFloat(thumb.top)];
  if ([width, size, pad].every((value) => Number.isFinite(value) && value >= 0) && size > 0) return { travel: Math.max(0, width - size - 2 * pad), pad, size };
  return { travel: Math.max(0, node.clientWidth - knob.offsetWidth - 2 * knob.offsetLeft), pad: knob.offsetLeft, size: knob.offsetWidth };
}

/** Switch's thumb, dragged across its track (`track`, the switch; `checked`, where it rests). `choose` gets where it was let
 *  go: on past the middle, off before it. Returns the handlers, and `dragged()`: whether the click now arriving ends a drag. */
export function useSwitchDrag({ track, checked, choose }: { track: RefObject<HTMLButtonElement | null>; checked: boolean; choose: (on: boolean) => void }) {
  const drag = useRef<SwitchDrag | null>(null);
  const swallow = useRef(false);
  // The side it was let go on, until the caller takes it (or HOLD_MS): the thumb is held there inline.
  const held = useRef<{ on: boolean; timer: number } | null>(null);
  const thumb = () => track.current?.querySelector<HTMLElement>(":scope > .ui-switch-thumb") ?? null;
  const letGo = () => {
    const knob = thumb();
    for (const name of KNOB) knob?.style.removeProperty(name);
    track.current?.removeAttribute("data-drag-side");
  };
  const unhold = () => {
    if (!held.current) return;
    window.clearTimeout(held.current.timer);
    held.current = null;
    letGo();
  };
  const forget = () => {
    const current = drag.current;
    drag.current = null;
    current?.stop();
    track.current?.removeAttribute("data-dragging");
    if (current?.moved && !held.current) letGo();
  };

  useLayoutEffect(() => { unhold(); }, [checked]);
  useEffect(() => () => { unhold(); drag.current?.stop(); }, []);

  const end = (pointerId: number, commit: boolean) => {
    const node = track.current, current = drag.current;
    if (!node || !current || pointerId !== current.id) return;
    if (!current.moved) { forget(); return; }
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 0);
    const on = current.offset > current.travel / 2;
    const knob = thumb();
    if (commit && on !== checked && knob) {
      // Held on the side it was let go on, on the stylesheet's transition from where it is, the track already that side's.
      unhold();
      knob.style.removeProperty("transition");
      knob.style.removeProperty("animation");
      knob.style.translate = `${on ? current.travel : 0}px 0`;
      held.current = { on, timer: window.setTimeout(unhold, HOLD_MS) };
      forget();
      flushSync(() => choose(on));
      return;
    }
    forget();
  };

  return {
    handlers: {
      onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
        const node = track.current, knob = thumb();
        if (drag.current) forget();
        if (!node || !knob || node.disabled || !primary(event)) return;
        // Its travel at rest: the track's width, less the thumb and its inset either side.
        const { travel, pad, size } = geometry(node, knob);
        const id = event.pointerId;
        drag.current = { id, start: xIn(node, event.clientX), from: checked ? travel : 0, travel, pad, size, moved: false, offset: checked ? travel : 0,
          stop: onRelease(id, () => end(id, true)) };
      },
      onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
        const current = drag.current;
        if (!current || event.pointerId !== current.id) return;
        if (released(event)) { forget(); return; }
        const node = track.current, knob = thumb();
        if (!node || !knob || !current.travel) return;
        const dx = xIn(node, event.clientX) - current.start;
        if (!current.moved) {
          if (Math.abs(dx) < DRAG_SLOP) return;
          current.moved = true;
          unhold();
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
      onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => end(event.pointerId, true),
      onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => end(event.pointerId, false),
      // Its own capture lost, not the thumb's (where a touch put it implicitly, and the switch took it from).
      onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => { if (event.target === track.current) end(event.pointerId, false); },
    },
    dragged() {
      if (!swallow.current) return false;
      swallow.current = false;
      return true;
    },
  };
}
