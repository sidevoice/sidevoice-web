import { Children, forwardRef, isValidElement, useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";
import { Spinner } from "./Spinner";

/* The one button (styles/components.css), its content — a label, an icon, both — always centred. There is no default look: every call
 * site names its role, so a main action can't end up white by omission.
 *   primary    the region's most likely next step; one per region (a dialog's footer, a page's, a step, an empty state).
 *   tonal      an affirmative action repeated per row or inside a dense card (Connect on each provider, Install, Try it).
 *   secondary  a supporting action beside a primary, and any notice's action (an Alert's: Retry, Replace key). And every
 *              Cancel (operator, 2026-12-03: a ghost Cancel does not read as a button): first in a dialog's footer or a confirm
 *              row (ConfirmDialog's, the skip confirm's Go back), and alone while something runs — Cancel download in the
 *              update notice and in Settings › Updates, a model's Cancel while it downloads, Cancel while this computer
 *              installs, Cancel on the person's turn being sent. Its words alone.
 *   ghost      tertiary: Close, Back, Dismiss, Skip for now (tone neutral), quiet helpers in place (accent: View log, Copy details).
 *   danger     only the confirming step of a destructive action; the entry that opens it is ghost or secondary + tone danger.
 *              Both lead with the action's icon (Unlink, Delete, Stop, Restore).
 *   link       inline text inside a sentence.
 * A loading button keeps its width and, once the wait has lasted 150ms, shows a spinner over its faded label (kept: it is
 * still the button's name), so nothing around it moves and a quick action shows none; a spinner shown stays 400ms at least,
 * for the eye only (the wait is over: a press counts again).
 *
 * Its icon (operator, 2026-12-01: "almost every primary action carries an icon"). The icon says what the button does, so an
 * action wears the same one in every role it takes — Connect is a link as a row's tonal and as a dialog's primary — before
 * its words; an arrow that goes on (Continue, Enter Sidevoice) comes after them. Which buttons carry one:
 *   primary    always, except an acknowledgement that only puts away what is open (Got it, Done): an icon would promise
 *              something done. "Got it" in a popover follows its popover's decision, not this list.
 *   tonal      always: it is its row's affirmative action.
 *   danger     always, entry and confirm (Unlink, Delete, Stop, Restore).
 *   a retry    always, in any role: Retry, Try again after a failure, Check again, Reconnect, Reload, New code (Refresh).
 *   secondary, ghost · accent   only when the action is one of the list below (Start in a notice keeps its play); a
 *              supporting action or a helper is its words alone (Reinstall, View log, Open System Settings). Connect
 *              without encryption, in its warning, stays words alone too: an icon would push the risky choice.
 *   Cancel (secondary), ghost · neutral (Close, Skip for now, Continue without trying) and link: never — Back's chevron
 *              aside. Stop's square is a run's end (a try, the service), not a cancel.
 * Which icon (@sidevoice/ui/icons, each named for its meaning; the meaning decides where words repeat): Continue, Enter →
 * ArrowRight (after); Try, and a try run again (Try again, Speak again, Play again) → Try, its Stop → Stop; Start → Start,
 * Stop → Stop; Restart, Restart now, Restart to update → Restart; Download → Downloads; Use agents on / Prepare this
 * computer → Install; Connect (a key, an agent, the pairing's own), Add the key, Pair again (a machine paired before) →
 * Link; Allow → Allow; Save → Save; Add, Pair a device, Connect to a machine (a new one) → Add; Replace key → ReplaceKey;
 * Update (an agent's entry) → Update; Open its settings → Settings; Choose a conversation → Conversations; Scan QR code, Scan
 * (the camera, the pairing code) → ScanCode; Type the code (its other way) → Keyboard. A new action
 * names its icon here first. An icon alone is IconButton, never this. The
 * catalogue's Product/Button roles › Rules draws all of it; design-system/button-icons.test.ts holds the app to it. */
const buttonVariants = cva("ui-button", {
  variants: {
    variant: {
      primary: "ui-button--primary",
      tonal: "ui-button--tonal",
      secondary: "ui-button--secondary",
      ghost: "ui-button--ghost",
      danger: "ui-button--danger",
      link: "ui-button--link",
    },
    /** A ghost's colour: the accent's (default), plain (close, back, skip), or a destructive entry point's (ghost or secondary). */
    tone: { accent: "", neutral: "ui-button--neutral", danger: "ui-button--danger-text" },
    size: {
      sm: "ui-button--sm",
      md: "ui-button--md",
      lg: "ui-button--lg",
      icon: "ui-button--icon",
      "icon-sm": "ui-button--icon ui-button--sm",
    },
    block: { true: "ui-button--block" },
  },
  defaultVariants: { size: "md" },
});

type Variants = VariantProps<typeof buttonVariants>;
export type ButtonVariant = NonNullable<Variants["variant"]>;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Omit<Variants, "variant"> & {
  /** The button's role in its region: required, see above. */
  variant: ButtonVariant;
  /** Busy: the button keeps its size, says so to assistive tech and cannot be pressed again. */
  loading?: boolean;
  /** Disabled for a reason shown on the page: the id of the text that says why. The button stays reachable, reads
   *  that text as its description, and a press calls `onBlocked` (to take the person to what blocks it) instead. */
  blockedBy?: string;
  onBlocked?: () => void;
  /** A primary that waits for the person (the setup's Continue until the microphone is allowed): its own colour, faded —
   *  waiting, not broken. It shows only while the button cannot be pressed. */
  waiting?: boolean;
};

/** The spinner shows only once a wait has lasted SPINNER_AFTER_MS, so a quick action never flashes one (R1 §2.7: a show delay
 *  of 150–300ms), and once shown stays SPINNER_MIN_MS at least, counted from when it showed, so it never blinks. Loading again
 *  while it is still held keeps it, not a second one. The hold is the eye's alone: the button is busy only while it loads. */
export const SPINNER_AFTER_MS = 150;
export const SPINNER_MIN_MS = 400;
function useSpinner(loading: boolean) {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  useEffect(() => {
    if (loading) {
      if (shown) return;
      const timer = setTimeout(() => { shownAt.current = Date.now(); setShown(true); }, SPINNER_AFTER_MS);
      return () => clearTimeout(timer);
    }
    if (!shown) return;
    // Clamped: a clock set back meanwhile must not hold it longer than the minimum.
    const left = Math.min(SPINNER_MIN_MS, SPINNER_MIN_MS - (Date.now() - shownAt.current));
    if (left <= 0) { setShown(false); return; }
    const timer = setTimeout(() => setShown(false), left);
    return () => clearTimeout(timer);
  }, [loading, shown]);
  return shown;
}

/** Its words with an icon after them and none before (Continue →). The stylesheet gives an icon's side 2px less padding, but it
 *  sees elements, not words: that lone icon would read as a leading one. */
function iconAfterWords(children: ReactNode) {
  const parts = Children.toArray(children);
  const words = (part: unknown) => typeof part === "string" || typeof part === "number";
  return parts.length > 1 && words(parts[0]) && isValidElement(parts[parts.length - 1]);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, tone, size, block, loading = false, waiting = false, blockedBy, onBlocked, className, type = "button", disabled, onClick, children, ...props }, ref) {
  const spinning = useSpinner(loading);
  const blocked = !!disabled && !!blockedBy;
  const unavailable = loading || blocked;
  // Only a button with something to do takes a click handler: a runtime may wire one itself (`onclick`), and React
  // would replace it on a render.
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    if (unavailable) { event.preventDefault(); if (blocked) onBlocked?.(); return; }
    onClick?.(event);
  };
  return (
    <button ref={ref} type={type} {...props} className={cn(buttonVariants({ variant, tone, size, block }), className)}
      disabled={disabled && !blocked} aria-disabled={unavailable || undefined}
      aria-describedby={blocked ? blockedBy : props["aria-describedby"]} aria-busy={loading || undefined} data-loading={spinning || undefined}
      data-icon-end={iconAfterWords(children) || undefined} data-waiting={waiting || undefined}
      onClick={onClick || unavailable ? click : undefined}>
      {/* In from the press, unseen until it shows (data-loading): an in-flow spinner (a caller's) takes its room once, at the start. */}
      {(loading || spinning) && <Spinner />}
      <span className="ui-button-content">{children}</span>
    </button>
  );
});
