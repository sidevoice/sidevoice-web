/* A list too long for its surface ends in a fade, never in half a word. The box that scrolls wears `data-fade-start` and
 * `data-fade-end` while its content runs past that edge (styles/components.css draws the fade). */

/** Marks `box`'s edges as it scrolls, resizes or changes, calling `marked` each time; returns what stops it. */
export function watchScroll(box: HTMLElement, marked?: () => void) {
  const mark = () => {
    box.toggleAttribute("data-fade-start", box.scrollTop > 1);
    box.toggleAttribute("data-fade-end", box.scrollHeight - box.clientHeight - box.scrollTop > 1);
    marked?.();
  };
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(mark) : null;
  // The box and what is in it: content that grows under a box already at its tallest moves no edge of the box's own.
  const observe = () => { resized?.disconnect(); resized?.observe(box); for (const child of box.children) resized?.observe(child); };
  const changed = new MutationObserver(() => { observe(); mark(); });
  mark();
  observe();
  changed.observe(box, { childList: true, subtree: true, characterData: true });
  box.addEventListener("scroll", mark, { passive: true });
  return () => { box.removeEventListener("scroll", mark); changed.disconnect(); resized?.disconnect(); };
}

/** The ref of a box that scrolls. */
export function scrollFade(box: HTMLElement | null) {
  return box ? watchScroll(box) : undefined;
}
