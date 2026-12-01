import { useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton";
import { CheckIcon, CopyIcon, WarningIcon } from "../icons/Icons";
import { Tooltip } from "./Tooltip";
import { translator } from "../../i18n/translator";

/* The copy button: copies a text as it is and says how that went, the same wherever something is to be copied (a
 * Snippet's command, the new conversation's phrase). It turns into a ✓ for about a second and a half, and its tooltip
 * says Copied over it for as long, where the eye already is; the same word is said to a screen reader. Where the
 * clipboard API is not there (a page over plain http) the older way copies instead. If both fail, its target's text is
 * selected for the person to copy, and "Select and copy" shows by the button — in words, on a phone too — for about four
 * seconds. Copying never moves the focus, either way, so it never closes what holds the button (a popover). */

/** How long the button says how the copy went before it is the copy button again: a failure, longer — it asks for
 *  something. */
export const COPY_FEEDBACK_MS = 1500;
export const COPY_FAILED_MS = 4000;

/** The older way to copy, where the clipboard API is not (a page over plain http): the text in a hidden span, selected
 *  as a range and copied. Never a field: a browser focuses a field as it selects it, and focus that leaves a popover
 *  closes it (the new conversation's panel did, on copy) — a range moves no focus at all. The span goes beside the button
 *  that asked, inside whatever holds it: what lies outside a modal dialog is inert, and cannot be selected. Whatever the
 *  person had selected is selected again after. */
function legacyCopy(text: string, beside: HTMLElement | null) {
  const selection = window.getSelection();
  if (!selection) return false;
  const span = document.createElement("span");
  span.textContent = text;
  span.setAttribute("aria-hidden", "true");
  // Out of sight and out of the flow, its lines kept as they are, selectable whatever its container says.
  Object.assign(span.style, { position: "fixed", top: "0", left: "0", clipPath: "inset(50%)", whiteSpace: "pre", userSelect: "text", webkitUserSelect: "text", pointerEvents: "none" });
  const before = Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange());
  (beside?.parentElement ?? document.body).appendChild(span);
  const range = document.createRange();
  range.selectNodeContents(span);
  selection.removeAllRanges();
  selection.addRange(range);
  let done = false;
  try { done = document.execCommand("copy"); } catch { done = false; }
  selection.removeAllRanges();
  for (const kept of before) selection.addRange(kept);
  span.remove();
  return done;
}

/** Selects all of `element`'s text, for the person to copy by hand. */
function selectAll(element: Element | null) {
  if (!element) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export type CopyFeedback = "copied" | "failed";

export type CopyProps = {
  text: string;
  /** The copy button's name, saying what it copies; "Copy" when there is only one thing it could be. */
  label?: string;
  /** Keeps the button in one feedback state (the catalogue's specimens); otherwise it is its own. */
  feedback?: CopyFeedback;
};

function useCopy(text: string, target: React.RefObject<HTMLElement | null>) {
  const [feedback, setFeedback] = useState<CopyFeedback | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy(button: HTMLElement) {
    let next: CopyFeedback = "copied";
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard-unavailable");
      await navigator.clipboard.writeText(text);
    } catch {
      if (!legacyCopy(text, button)) next = "failed";
    }
    if (next === "failed") selectAll(target.current);
    window.clearTimeout(timer.current);
    setFeedback(next);
    timer.current = window.setTimeout(() => setFeedback(null), next === "failed" ? COPY_FAILED_MS : COPY_FEEDBACK_MS);
  }
  return [feedback, copy] as const;
}

/** The copy button, and what it says (politely) to a screen reader, hidden from sight. `target` is the element whose
 *  text is selected when nothing could copy it. */
export function CopyButton({ text, label, feedback: pinned, target }: CopyProps & { target: React.RefObject<HTMLElement | null> }) {
  const t = translator();
  const [own, copy] = useCopy(text, target);
  const feedback = pinned ?? own;
  const name = label ?? t("ui.copy");
  const said = feedback === "copied" ? t("ui.copied") : feedback === "failed" ? t("ui.copyFailed") : "";
  return <>
    {/* Its tooltip is its name; copied, it says Copied in its place, open while the ✓ shows (Tooltip `note`). */}
    <Tooltip action content={name} note={feedback === "copied" ? said : undefined}>
      <IconButton tooltip={false} size="sm" variant="tonal" className="ui-copy-button" data-state={feedback ?? undefined} label={name} onClick={(event) => void copy(event.currentTarget)}>
        {/* All three drawn on top of each other; the one that shows crossfades in with a little scale and blur, so the eye
          * follows one icon turning into the next instead of a swap (reduced motion: no transition). */}
        <span className="ui-copy-icons" data-show={feedback ?? "copy"}>
          <span data-icon="copy"><CopyIcon size={16} /></span><span data-icon="copied"><CheckIcon size={16} /></span><span data-icon="failed"><WarningIcon size={16} /></span>
        </span>
      </IconButton>
    </Tooltip>
    {/* Failed, it says what to do in words by the button, not only as a warning sign. */}
    {feedback === "failed" && <span className="ui-copy-failed" aria-hidden="true">{said}</span>}
    <span className="ui-copy-live" role="status">{said}</span>
  </>;
}
