import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

/* The one button (styles/components.css), its content — a label, an icon, both — always centred. There is no default look: every call
 * site names its role, so a main action can't end up white by omission.
 *   primary    the region's most likely next step; one per region (a dialog's footer, a page's, a step, an empty state).
 *   tonal      an affirmative action repeated per row or inside a dense card (Connect on each provider, Install, Try it).
 *   secondary  a supporting action beside a primary, and any notice's action (an Alert's: Retry, Replace key).
 *   ghost      tertiary: Cancel, Close, Back, Dismiss (tone neutral), quiet helpers in place (accent: View log, Copy details).
 *   danger     only the confirming step of a destructive action; the entry that opens it is ghost or secondary + tone danger.
 *              Both lead with the action's icon (Unlink, Delete, Stop, Restore).
 *   link       inline text inside a sentence.
 * A loading button keeps its width and shows a spinner over its hidden label, so nothing around it moves.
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
 *   ghost · neutral (Cancel, Close, Skip for now, Continue without trying) and link: never — Back's chevron aside (the
 *              update notice's Cancel download still wears Stop: its notice's own decision, not this list).
 * Which icon (@sidevoice/ui/icons, each named for its meaning; the meaning decides where words repeat): Continue, Enter →
 * ArrowRight (after); Try, and a try run again (Try again, Speak again, Play again) → Try, its Stop → Stop; Start → Start,
 * Stop → Stop; Restart, Restart now, Restart to update → Restart; Download → Downloads; Use agents on / Prepare this
 * computer → Install; Connect (a key, an agent, the pairing's own), Add the key, Pair again (a machine paired before) →
 * Link; Allow → Allow; Save → Save; Add, Pair a device, Connect to a machine (a new one) → Add; Replace key → ReplaceKey;
 * Update (an agent's entry) → Update; Open its settings → Settings; Choose a conversation → Conversations. A new action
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
    /** A ghost's colour: the accent's (default), plain (close, back, cancel), or a destructive entry point's (ghost or secondary). */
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
};

/** A spinner that appeared stays at least 400 ms, so a fast request doesn't flash it. */
const MIN_SPINNER_MS = 400;
function useHeldSpinner(loading: boolean) {
  const [held, setHeld] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (loading) { since.current = Date.now(); setHeld(true); return; }
    const left = MIN_SPINNER_MS - (Date.now() - since.current);
    if (left <= 0) { setHeld(false); return; }
    const timer = setTimeout(() => setHeld(false), left);
    return () => clearTimeout(timer);
  }, [loading]);
  return loading || held;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, tone, size, block, loading = false, blockedBy, onBlocked, className, type = "button", disabled, onClick, children, ...props }, ref) {
  const spinning = useHeldSpinner(loading);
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
      onClick={onClick || unavailable ? click : undefined}>
      {spinning && <span className="ui-spinner" aria-hidden />}
      <span className="ui-button-content">{children}</span>
    </button>
  );
});
