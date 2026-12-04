import { cn } from "../lib/cn";

export type SpinnerProps = {
  /** In the line, beside the words that say what is waited for (a status line, a row's state). Without it, centred over
   *  the box it is in (which must be positioned): a busy Button's. */
  inline?: boolean;
  /** Its name, where it stands alone with no words beside it to say what is waited for. Without it the spinner is hidden from
   *  assistive technology: the words beside it say the wait (and a live region already in the page, a Text with `announce`,
   *  says them as they change). */
  label?: string;
  className?: string;
};

/* Something is being waited for (M1 §4 Spinner): a 16px ring in the current colour with a gap, turning on a loop of its own
 * (a rhythm, not a transition: styles/components.css `.ui-spinner`). It says nothing by itself: the words beside it do. A
 * busy Button draws its own (Button `loading`), shown only once the wait has lasted. */
export function Spinner({ inline = false, label, className }: SpinnerProps) {
  return <span className={cn("ui-spinner", inline && "ui-spinner--inline", className)} role={label ? "img" : undefined} aria-label={label}
    aria-hidden={label ? undefined : true} />;
}
