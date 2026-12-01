/* Text cut short: whether an element's one line runs past its box (an ellipsis), watched as its box changes size. One owner for what Badge and Truncate both ask: whether to say the whole text in a Tooltip. */

/** What text inside it leaves to it: a press, and the focus (its tooltip is left to the control too). */
export const CONTROL = "button, a[href], label, summary, select, [role=button], [role=link], [role=option], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=checkbox], [role=radio], [role=switch]";

/* One ResizeObserver for every watched element: each measures itself again whenever its box changes size. */
const watchers = new WeakMap<Element, () => void>();
let shared: ResizeObserver | null = null;

/** Calls `onResize` whenever `element`'s box changes size (its row, the window); the returned function stops it. */
export function watchSize(element: Element, onResize: () => void) {
  if (typeof ResizeObserver === "undefined") return () => {};
  shared ??= new ResizeObserver((entries) => { for (const entry of entries) watchers.get(entry.target)?.(); });
  watchers.set(element, onResize);
  shared.observe(element);
  return () => { watchers.delete(element); shared?.unobserve(element); };
}

/** Whether `element`'s one line of text runs past its box (an ellipsis). Whole pixels first;
 *  where they differ by one only (a fractional width at some zoom), the text's own width against the box's, so a text that
 *  just fits is not taken for one cut short. An element out of the page measures nothing, so it is never cut. */
export function isCut(element: HTMLElement | null): boolean {
  if (!element?.isConnected) return false;
  const over = element.scrollWidth - element.clientWidth;
  if (over <= 0) return false;
  if (over > 1 || typeof document.createRange !== "function") return true;
  const range = document.createRange();
  range.selectNodeContents(element);
  if (typeof range.getBoundingClientRect !== "function") return true;
  return range.getBoundingClientRect().width > element.getBoundingClientRect().width + 0.01;
}
