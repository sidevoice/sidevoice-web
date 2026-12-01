import { useEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { CheckIcon, CopyIcon, WarningIcon } from "../icons/Icons";
import { Tooltip } from "./Tooltip";
import { copyToClipboard } from "../lib/clipboard";
import { uiText } from "../text";

/* The copy button: the one copy action. It copies a text as it is and says how that went, the same wherever something
 * is to be copied — a Snippet's command, a phrase drawn its own way, details that are not on screen, a long text written
 * out at the press. Two looks, one behaviour:
 *   - an icon (default): an IconButton sm beside the text it copies (a Snippet's);
 *   - labelled: its name in words beside the icon, a Button of the role its row gives it (secondary as an Alert's action,
 *     ghost as a quiet helper in place), where it stands among other actions and what it copies is not on screen to sit
 *     beside.
 * Copied, the icon turns into a ✓ for about a second and a half (a crossfade with a little scale and blur), and a tooltip
 * says Copied over it for as long, where the eye already is; the same word is said to a screen reader. Its name never
 * changes, so a labelled one never changes width. It copies in the press itself (lib/clipboard.ts), as WebKit asks. If
 * nothing could copy, a warning takes the icon's place and words say so — in words, on a phone too — for about four
 * seconds: "Select and copy", with its target's text selected for the person to copy, or, with no target (what it copies
 * is not on screen), that it could not copy. The icon says them by the button, under it; a labelled one, in its place
 * among other actions (an Alert's, over its body), says them as it says Copied: in its tooltip, which finds room where
 * there is some and covers nothing in the flow. Copying never moves the focus, either way, so it never closes what holds
 * the button (a popover, a dialog). */

/** How long the button says how the copy went before it is the copy button again: a failure, longer — it asks for
 *  something. */
export const COPY_FEEDBACK_MS = 1500;
export const COPY_FAILED_MS = 4000;

/** Selects all of `element`'s text, for the person to copy by hand. */
function selectAll(element: Element | null | undefined) {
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

/** The labelled look: its name shown beside the icon, a Button of its row's role. */
type Labelled = {
  labelled: true;
  /** Its role where it stands, as any Button names one: secondary (an Alert's action, beside a primary), ghost (a quiet
   *  helper in place; `tone` neutral among neutral tools), tonal (repeated per row). */
  variant: "secondary" | "ghost" | "tonal";
  tone?: "accent" | "neutral";
  size?: "sm" | "md";
};
type IconOnly = { labelled?: false; variant?: never; tone?: never; size?: never };

export type CopyButtonProps = Omit<CopyProps, "text"> & (Labelled | IconOnly) & {
  /** What it copies, as it is. A function is asked at the press: for a text costly to write out on every render (a long
   *  list) or kept outside React (a script's). An empty text copies nothing (a refusal): disable it while there is none. */
  text: string | (() => string);
  /** The element whose text is selected for the person to copy when nothing could copy it. Without one (what it copies
   *  is not on screen), a failure says only that it could not copy. */
  target?: RefObject<HTMLElement | null>;
  /** What the note and the screen reader say once copied, where Copied could say more ("Copied 12 lines."): the words as
   *  they were at the press. */
  copied?: string;
  /** Nothing to copy yet. */
  disabled?: boolean;
  /** The button's id, for a script that finds it by id (one that disables it outside React while there is nothing to
   *  copy: a press never resets that). */
  id?: string;
};

/** How the last copy went, and what it says once copied — the caller's words as they were at the press, so what is said
 *  (and announced) stays what was copied while the caller's words move on (a count, as more arrives). */
type Outcome = { feedback: CopyFeedback; copied?: string };

function useCopy(text: string | (() => string), target: RefObject<HTMLElement | null> | undefined, copied: string | undefined) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // Gone before the clipboard answered (what held it closed): nothing left to say it on, nor a timer to leave behind.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; window.clearTimeout(timer.current); }; }, []);
  function settle(next: Outcome) {
    if (!alive.current) return;
    if (next.feedback === "failed") selectAll(target?.current);
    window.clearTimeout(timer.current);
    setOutcome(next);
    timer.current = window.setTimeout(() => setOutcome(null), next.feedback === "failed" ? COPY_FAILED_MS : COPY_FEEDBACK_MS);
  }
  // Not an async function itself: everything up to the clipboard's answer runs in the press (lib/clipboard.ts).
  function copy(button: HTMLElement) {
    const words = copied;
    let written: string;
    // A text that could not be written out (its function threw) is a copy that failed, said as any other.
    try { written = typeof text === "function" ? text() : text; } catch { written = ""; }
    void copyToClipboard(written, button).then((done) => settle(done ? { feedback: "copied", copied: words } : { feedback: "failed" }));
  }
  return [outcome, copy] as const;
}

/** The copy button, and what it says (politely) to a screen reader, hidden from sight. */
export function CopyButton({ text, label, feedback: pinned, target, copied: copiedWords, disabled, id, ...look }: CopyButtonProps) {
  const t = uiText;
  const [own, copy] = useCopy(text, target, copiedWords);
  const feedback = pinned ?? own?.feedback;
  const name = label ?? t("ui.copy");
  const failedWords = target ? t("ui.copyFailed") : t("ui.copyRefused");
  const said = feedback === "copied" ? (pinned ? copiedWords : own?.copied) ?? t("ui.copied") : feedback === "failed" ? failedWords : "";
  const note = feedback === "copied" ? said : undefined;
  // A labelled one says a refusal in its tooltip too (above): under it, among other actions, the words would cover the
  // flow (an Alert's body).
  const labelledNote = feedback ? said : undefined;
  // All three drawn on top of each other; the one that shows crossfades in with a little scale and blur, so the eye
  // follows one icon turning into the next instead of a swap (reduced motion: no transition).
  const icons = <span className="ui-copy-icons" data-show={feedback ?? "copy"}>
    <span data-icon="copy"><CopyIcon size={16} /></span><span data-icon="copied"><CheckIcon size={16} /></span><span data-icon="failed"><WarningIcon size={16} /></span>
  </span>;
  const press = (event: MouseEvent<HTMLElement>) => copy(event.currentTarget);
  const live = <span className="ui-copy-live" role="status">{said}</span>;
  if (look.labelled) {
    // Its name is in sight: no tooltip says it again. Copied or refused, the tooltip opens only to say so (Tooltip
    // `note`), and is off again after, so hovering it never opens an empty one.
    return <span className="ui-copy-labelled">
      <Tooltip action enabled={!!labelledNote} content={labelledNote} note={labelledNote}>
        <Button variant={look.variant} tone={look.tone} size={look.size ?? "sm"} id={id} disabled={disabled} data-state={feedback ?? undefined} onClick={press}>
          {icons}{name}
        </Button>
      </Tooltip>
      {live}
    </span>;
  }
  return <>
    {/* Its tooltip is its name; copied, it says Copied in its place, open while the ✓ shows (Tooltip `note`). */}
    <Tooltip action content={name} note={note}>
      <IconButton tooltip={false} size="sm" variant="tonal" className="ui-copy-button" id={id} disabled={disabled} data-state={feedback ?? undefined} label={name} onClick={press}>
        {icons}
      </IconButton>
    </Tooltip>
    {/* Failed, it says what to do in words by the button, not only as a warning sign. */}
    {feedback === "failed" && <span className="ui-copy-failed" aria-hidden="true">{said}</span>}
    {live}
  </>;
}
