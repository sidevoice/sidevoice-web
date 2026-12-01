/* The one way the module writes to the clipboard: CopyButton's (primitives/CopyButton.tsx), the one copy action. Nothing
 * else writes to it — a copy action anywhere is a CopyButton, so every copy says how it went the same way — and so this
 * is not one of the module's doors.
 *
 * Called in the press itself, before anything is awaited: WebKit lets a page copy only within the press (its transient
 * activation), and a copy tried after an `await` is refused. So the older way (`execCommand("copy")`), which is
 * synchronous, is tried first, in the press; only where it did not copy is the clipboard API asked — called in the press
 * too, since an async function runs up to its first `await` at once. The older way used to be the fallback, after
 * awaiting the clipboard API: where that API was there but refused (a WebKit view inside an app), the fallback ran
 * outside the press, was refused too, and the button said it could not copy. */

/** The older way: the text in a hidden span, selected as a range, copied by `execCommand`. Never a field: a browser focuses
 *  a field as it selects it, and focus that leaves a popover closes it — a range moves no focus at all. The span goes
 *  beside the element that asked, inside whatever holds it: what lies outside a modal dialog is inert, and cannot be
 *  selected. The copy event it raises is answered here with the text as plain text, so what lands is the text as it is
 *  (never the span's styles as HTML, nor its lines as the selection reads them), and no copy handler of the page's
 *  rewrites it. It copied only if that event was heard: an `execCommand` that says it ran but raised none (an engine that
 *  pretends) is not taken at its word. Whatever the person had selected is selected again after. False where it did not
 *  copy (no `execCommand`: a test's DOM; refused; it threw). */
function legacyCopy(text: string, beside: HTMLElement | null | undefined) {
  if (typeof document.execCommand !== "function") return false;
  const selection = window.getSelection();
  if (!selection) return false;
  const span = document.createElement("span");
  span.textContent = text;
  span.setAttribute("aria-hidden", "true");
  // Out of sight and out of the flow, its lines kept as they are, selectable whatever its container says.
  Object.assign(span.style, { position: "fixed", top: "0", left: "0", clipPath: "inset(50%)", whiteSpace: "pre", userSelect: "text", webkitUserSelect: "text", pointerEvents: "none" });
  let heard = false;
  const answer = (event: Event) => {
    heard = true;
    const data = (event as ClipboardEvent).clipboardData;
    // The page's own copy handlers never hear this one: it is ours, and its text is already what it should be.
    event.stopImmediatePropagation();
    // No data to set (an old engine): the selection, the span's text, is what it copies.
    if (!data) return;
    event.preventDefault();
    data.setData("text/plain", text);
  };
  const before = Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange());
  let done = false;
  try {
    (beside?.parentElement ?? document.body).appendChild(span);
    document.addEventListener("copy", answer, true);
    const range = document.createRange();
    range.selectNodeContents(span);
    selection.removeAllRanges();
    selection.addRange(range);
    done = document.execCommand("copy") && heard;
  } catch { done = false; }
  finally {
    document.removeEventListener("copy", answer, true);
    try {
      selection.removeAllRanges();
      for (const kept of before) selection.addRange(kept);
    } catch { /* what the person had selected is gone from the page: nothing to give back */ }
    span.remove();
  }
  return done;
}

/** Copies `text` as it is; true once it is on the clipboard, false otherwise — it never throws. Nothing to copy (an empty
 *  text) copies nothing. Call it in the press, before anything is awaited (above). `beside`: the element that asked (the
 *  button), where the older way's hidden text goes. */
export async function copyToClipboard(text: string, beside?: HTMLElement | null): Promise<boolean> {
  try {
    if (!text) return false;
    if (legacyCopy(text, beside)) return true;
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
