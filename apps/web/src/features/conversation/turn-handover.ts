/* The pill's last moment: what the person said grows out of it.
 *
 * Their open turn (TurnPill) and their message (the transcript's bubble, the stage's sent caption) are two elements, one gone as the
 * other comes. The pill, going, leaves a still copy of itself in its place (`leaveTurn`); the message, coming to the same place,
 * takes it (`takeTurn`): its box starts as the pill's and grows to its own, the pill's lines go with its edge and fade, and its
 * words come in where they were. Nobody takes it (the turn was cancelled, nothing was heard): the copy waits a moment and fades where it is,
 * and what stood over it settles into the room it leaves.
 *
 * A place is whatever holds both, marked `data-turn-place` (`foot` where it grows upward from its foot, a list): the pill is kept by
 * where it stood from the place's middle, for a place as wide as what it holds is laid out again as that changes. Once each, by transform and opacity alone; a box grows as four corners
 * that slide and two bands between them that scale, so its corners stay round. Where less motion is asked for, none of it: the
 * message's words fade in (transcript.css) and the pill is gone. */

const GROW_MS = 520;
const GROW = "cubic-bezier(.65, 0, .35, 1)";
/** How long the copy waits for the message, which may be drawn a moment after the pill goes, and how long it takes to fade. */
const WAIT_MS = 120, FADE_MS = 180;
/** What stood over the pill settles in this long. */
const SETTLE_MS = 260;

interface Left { /** Where it stood, and its parts, from the place's own point (`pointOf`). */ ghost: HTMLElement; box: DOMRect; fill: string; parts: { node: HTMLElement; box: DOMRect }[]; above: { node: Element; top: number } | null;
  /** What stood over it, on its way into the room it leaves: undone if a message takes that room after all. */
  settling: Animation[] }
const waiting = new Map<Element, Left>();

const reduced = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const clear = (color: string) => color === "transparent" || /[,/]\s*0\)$/.test(color);

interface Point { left: number; top: number }
const from = (box: DOMRect, point: Point) => new DOMRect(box.left - point.left, box.top - point.top, box.width, box.height);
const back = (box: DOMRect, point: Point) => new DOMRect(box.left + point.left, box.top + point.top, box.width, box.height);
/** A place's own point, that what it holds is laid out round: its middle, at its top, or at its foot where it grows upward. */
const risesFromFoot = (holder: Element) => holder.getAttribute("data-turn-place") === "foot" || !!holder.closest("[data-open=up]");
function pointOf(holder: Element): Point {
  const box = holder.getBoundingClientRect();
  return { left: box.left + box.width / 2, top: risesFromFoot(holder) ? box.bottom : box.top };
}
/** Where a box inside `bubble` is laid from: its padding's corner. */
const corner = (bubble: HTMLElement): Point => { const box = bubble.getBoundingClientRect(); return { left: box.left + bubble.clientLeft, top: box.top + bubble.clientTop }; };
/** Lays `node` where `box` is, from `at`. */
function lay(node: HTMLElement, box: DOMRect, at: { left: string; top?: string; bottom?: string }) {
  Object.assign(node.style, { position: "absolute", width: `${box.width}px`, height: `${box.height}px`, margin: "0", ...at });
}

/** The rows of a list, from the foot up, that can be seen: what moves when something under them does. */
function rowsOver(list: Element, but?: Element): HTMLElement[] {
  const top = list.parentElement?.getBoundingClientRect().top ?? 0, rows: HTMLElement[] = [];
  const all = [...list.querySelectorAll<HTMLElement>(".chat-message-row, .message-day, .chat-face")].reverse();
  for (const row of all) {
    if (row === but || (but && row.compareDocumentPosition(but) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
    if (row.getBoundingClientRect().bottom < top - 200) break;
    rows.push(row);
  }
  return rows;
}
/** What stood over the pill, moved at once by what came or went, comes from where it was (where it is held for `delay`). With no message
 *  in the pill's place (`but`) it only comes down into the room left: moved up, something else came, and it starts where it is. */
function settle(list: Element, above: Left["above"], timing: KeyframeAnimationOptions, but?: Element): Animation[] {
  if (!above?.node.isConnected) return [];
  const moved = above.top - above.node.getBoundingClientRect().top;
  if (Math.abs(moved) < 1 || (!but && moved > 0)) return [];
  return rowsOver(list, but).map((row) => row.animate([{ translate: `0 ${moved}px` }, { translate: "0 0" }], { easing: GROW, fill: "backwards", ...timing }));
}

/** The pill is going: a still copy of it stays in its place until something takes it. Called as React lets go of it, while it is
 *  still there to be measured. */
export function leaveTurn(pill: HTMLElement) {
  const holder = pill.closest<HTMLElement>("[data-turn-place]"), mark = pill.querySelector<HTMLElement>(".turn-mark");
  const box = pill.getBoundingClientRect();
  if (!holder || !mark || !box.width || pill.dataset.leaving || reduced()) return;
  const look = getComputedStyle(pill);
  if (look.visibility === "hidden") return;
  const ghost = pill.cloneNode(true) as HTMLElement;
  ghost.className = "turn-pill turn-ghost";
  ghost.removeAttribute("role");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.querySelector("[data-turn-announcer]")?.remove();
  Object.assign(ghost.style, { boxSizing: "border-box", padding: look.padding, border: look.border, borderRadius: look.borderRadius, background: look.backgroundColor, boxShadow: look.boxShadow, fontSize: look.fontSize });
  const point = pointOf(holder), stood = from(box, point);
  lay(ghost, box, { left: `calc(50% + ${stood.left}px)`, ...(risesFromFoot(holder) ? { top: "auto", bottom: `${-stood.bottom}px` } : { top: `${stood.top}px` }) });
  const parts = [".turn-mark", ".turn-cancel"].flatMap((name) => {
    const was = pill.querySelector<HTMLElement>(name), node = ghost.querySelector<HTMLElement>(name);
    if (!was || !node) return [];
    const { color, fontSize } = getComputedStyle(was);
    Object.assign(node.style, { color, fontSize });
    // (the message takes them out of the copy: each is nobody's to read or press on its own)
    node.setAttribute("aria-hidden", "true");
    node.inert = true;
    return [{ node, box: from(was.getBoundingClientRect(), point) }];
  });
  // Each line as bright as its blink had it.
  const lines = pill.querySelectorAll(".turn-line");
  ghost.querySelectorAll<HTMLElement>(".turn-line").forEach((line, i) => { line.style.opacity = getComputedStyle(lines[i]).opacity; });
  // Whatever stood right over it, to see how far it moves.
  const row = pill.closest(".chat-message-row");
  const over = row && rowsOver(holder, row)[0];
  const left: Left = { ghost, box: stood, fill: look.backgroundColor, parts, above: over ? { node: over, top: over.getBoundingClientRect().top } : null, settling: [] };
  waiting.get(holder)?.ghost.remove();
  waiting.set(holder, left);
  holder.append(ghost);
  // Once this drawing is done: still there, it waits a moment, and then goes.
  queueMicrotask(() => {
    if (waiting.get(holder) !== left) return;
    left.settling = settle(holder, left.above, { delay: WAIT_MS, duration: SETTLE_MS });
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { delay: WAIT_MS, duration: FADE_MS, fill: "both", easing: "ease-out" });
    fade.onfinish = () => { ghost.remove(); if (waiting.get(holder) === left) waiting.delete(holder); };
  });
}

/** The copies still waiting are gone at once, their room taken: another turn is open, a message too long to grow came, or another conversation
 *  is in their place. */
export function dropTurns() {
  for (const { ghost, settling } of waiting.values()) { ghost.remove(); for (const one of settling) one.cancel(); }
  waiting.clear();
}

/** A rounded box that grows from one place to another: its corners slide, two bands between them scale. */
function growingBox(bubble: HTMLElement, first: DOMRect, to: DOMRect, fill: string, origin: { left: number; top: number }, timing: KeyframeAnimationOptions): HTMLElement {
  const skin = document.createElement("span");
  skin.className = "turn-skin";
  skin.setAttribute("aria-hidden", "true");
  // Its fill, solid on the pieces (they overlap) and as clear as it is on the whole.
  const [, inks, alpha] = /^rgba?\(([^/)]*?)(?:[,/]\s*([\d.]+))?\)$/.exec(fill) ?? [];
  const seen = inks?.split(/[\s,]+/).filter(Boolean) ?? [];
  const solid = seen.length === 4 ? `rgb(${seen.slice(0, 3).join(" ")})` : seen.length === 3 && alpha !== undefined ? `rgb(${seen.join(" ")})` : fill;
  skin.style.opacity = String(solid === fill ? 1 : Number(alpha ?? seen[3]));
  const look = getComputedStyle(bubble), side = Math.min(first.width, first.height, to.width, to.height) / 2;
  const piece = (width: number, height: number, radius: string, at: (box: DOMRect) => string) => {
    const node = document.createElement("span");
    Object.assign(node.style, { width: `${width}px`, height: `${height}px`, borderRadius: radius, background: solid });
    skin.append(node);
    node.animate([{ transform: at(first) }, { transform: at(to) }], timing);
  };
  const x = (box: DOMRect) => box.left - origin.left, y = (box: DOMRect) => box.top - origin.top;
  const move = (left: number, top: number) => `translate(${left}px, ${top}px)`;
  piece(side, side, `${look.borderTopLeftRadius} 0 0 0`, (box) => move(x(box), y(box)));
  piece(side, side, `0 ${look.borderTopRightRadius} 0 0`, (box) => move(x(box) + box.width - side, y(box)));
  piece(side, side, `0 0 ${look.borderBottomRightRadius} 0`, (box) => move(x(box) + box.width - side, y(box) + box.height - side));
  piece(side, side, `0 0 0 ${look.borderBottomLeftRadius}`, (box) => move(x(box), y(box) + box.height - side));
  const inner = (box: DOMRect) => box.width - 2 * side + 1;
  piece(100, 100, "0", (box) => `${move(x(box) + side - 0.5, y(box))} scale(${inner(box) / 100}, ${box.height / 100})`);
  if (to.height > 2 * side + 0.5 || first.height > 2 * side + 0.5) {
    piece(100, 100, "0", (box) => `${move(x(box), y(box) + side - 0.5)} scale(${box.width / 100}, ${(box.height - 2 * side + 1) / 100})`);
  }
  return skin;
}

/** When a box growing by GROW has grown by `share` of the way, 0 to 1. */
const grownAt = (share: number) => (share < 0.5 ? Math.cbrt(Math.max(0, share) / 4) : 1 - Math.cbrt(2 * Math.max(0, 1 - share)) / 2) * GROW_MS;

/** Where the words in `node` end, on the right. */
function wordsEnd(node: Element): number {
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let end = 0;
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text);
    end = Math.max(end, range.getBoundingClientRect().right);
  }
  return end;
}

/** The message that comes where the pill was: grows out of it. Called as it is drawn, before it is painted; false where there was
 *  no pill to grow from. */
export function takeTurn(bubble: HTMLElement): boolean {
  const holder = bubble.closest("[data-turn-place]"), left = holder && waiting.get(holder);
  if (!holder || !left) return false;
  waiting.delete(holder);
  left.ghost.remove();
  for (const one of left.settling) one.cancel();
  const own = getComputedStyle(bubble), fill = own.backgroundColor;
  const edge = { border: own.border, boxShadow: own.boxShadow, borderRadius: own.borderRadius };
  // From here it does not come in as other messages do (voice-bars.css): measured where it stands, its own box out of sight.
  bubble.dataset.handed = "growing";
  const point = pointOf(holder), to = bubble.getBoundingClientRect(), origin = corner(bubble), was = back(left.box, point);
  const timing: KeyframeAnimationOptions = { duration: GROW_MS, easing: GROW, fill: "both" };
  const boxed = !clear(fill) && !clear(left.fill);
  const dx = was.left - to.left, dy = was.top - to.top;
  // (what is not in the box yet stays out of sight, where the pill stood inside the box to come)
  const inside = dx > -1 && dy > -1 && was.right < to.right + 1 && was.bottom < to.bottom + 1;
  if (boxed && inside && to.right - was.right < 1) bubble.style.clipPath = `inset(0 round ${getComputedStyle(bubble).borderRadius})`;
  const added: HTMLElement[] = [];
  const running: Animation[] = [];
  const play = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => { running.push(node.animate(frames, { fill: "both", ...options })); };

  // Its words come in as the lines go, moving with the box's edge; then its time and its mark.
  const held = [...bubble.children] as HTMLElement[];
  const after = held.filter((child) => child.matches(".chat-meta, .chat-receipt")), words = held.filter((child) => !after.includes(child));
  let moved = words;
  if (boxed && words.some((child) => getComputedStyle(child).display.startsWith("inline"))) {
    // Words in a line do not move by themselves: a copy, laid out the same, does for them.
    const copy = document.createElement("span");
    copy.className = "turn-words";
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    copy.style.padding = getComputedStyle(bubble).padding;
    copy.append(...held.map((child) => child.cloneNode(true)));
    bubble.append(copy);
    added.push(copy);
    for (const child of words) play(child, [{ opacity: 0 }, { opacity: 0 }], timing);
    moved = [copy];
  }
  // Where the box grows to the right too, they wait until it holds them.
  const wide = to.width - was.width, reach = Math.max(0, ...words.map(wordsEnd)) - to.left;
  const wait = !boxed ? 200 : inside && to.right - was.right < 1 ? 170 : Math.max(170, wide > 1 ? grownAt((reach - was.width) / wide) : 0);
  for (const child of moved) {
    if (boxed) play(child, [{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], timing);
    play(child, [{ opacity: 0 }, { opacity: 1 }], { delay: wait, duration: 260, easing: "ease-out" });
  }
  for (const child of after) play(child, [{ opacity: 0 }, { opacity: 1 }], { delay: 420, duration: 200, easing: "ease-out" });
  if (boxed) {
    const skin = growingBox(bubble, was, to, fill, origin, timing);
    // The pill's hairline and shadow go as it starts to grow, and the message's come as it is done.
    const rim = (look: Partial<CSSStyleDeclaration>, box: DOMRect, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const node = document.createElement("span");
      node.className = "turn-rim";
      Object.assign(node.style, look);
      lay(node, box, { left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px` });
      bubble.prepend(node);
      added.push(node);
      play(node, frames, options);
    };
    const { border, boxShadow, borderRadius } = left.ghost.style;
    rim({ border, boxShadow, borderRadius }, was, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out" });
    rim(edge, to, [{ opacity: 0 }, { opacity: 1 }], { delay: GROW_MS - 140, duration: 180, easing: "ease-out" });
    bubble.prepend(skin);
    added.push(skin);
  }
  for (const { node, box: stood } of left.parts) {
    const mark = node.matches(".turn-mark"), box = back(stood, point);
    lay(node, box, { left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px` });
    node.classList.add("turn-ghost-part");
    bubble.append(node);
    added.push(node);
    if (!mark) { play(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: "ease-out" }); continue; }
    if (boxed) play(node, [{ translate: "0 0" }, { translate: `${-dx}px ${-dy}px` }], timing);
    else {
      // With no box to go with, they open out over the words themselves.
      node.style.transformOrigin = "0 0";
      play(node, [{ transform: "none" }, { transform: `translate(${to.left - box.left}px, 0) scale(${to.width / box.width}, 1)` }], { duration: 420, easing: GROW });
    }
    const lines = [...node.querySelectorAll<HTMLElement>(".turn-line")];
    lines.forEach((line, i) => play(line, [{ opacity: Number(line.style.opacity || 1) * 0.9 }, { opacity: 0 }], { delay: (boxed ? 0 : 40) + i / lines.length * 80, duration: wait + 30, easing: "ease-in-out" }));
  }
  const row = bubble.closest(".chat-message-row");
  if (row) settle(holder, left.above, { duration: GROW_MS }, row);
  void Promise.allSettled(running.map((one) => one.finished)).then(() => {
    for (const node of added) node.remove();
    for (const one of running) one.cancel();
    bubble.style.removeProperty("clip-path");
    bubble.dataset.handed = "";
  });
  return true;
}
