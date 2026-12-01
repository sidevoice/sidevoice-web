import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { returnFocus } from "../../lib/focus-return";
import { translator } from "../../i18n/translator";
import { DisclosureButton } from "./DisclosureButton";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";
import { IconButton } from "./IconButton";
import { CheckIcon, CloseIcon, InfoIcon, WarningIcon } from "./Icons";

export type AlertTone = "neutral" | "accent" | "positive" | "warning" | "danger";
/** inline: a box in the page's flow, where what it says is (default) — a screen-wide notice is one too, at the top of the
 *  content. quiet: an icon and a sentence, no fill and no ring, for a hint in a dense place (logs, a model's facts).
 *  toast: the update notice's raised pill only, until it becomes its own Notification; nothing else uses it. */
export type AlertPlacement = "inline" | "quiet" | "toast";

/** A failure as a person reads it (AGENTS.md): a sentence in their language, never the raw text of what failed. What was
 *  raw about it — its code, the engine's or the browser's own words — is kept, closed, behind "Details", for whoever has
 *  to find out what happened; a provider's own words may follow the sentence, since that is the provider speaking. */
export interface ErrorMessage {
  /** The sentence, from a bundle: a known failure's own copy, or a generic line about what failed. */
  text: string;
  /** A provider's own words after it (why it refused a key, that it is out of credit), as it said them. */
  said?: string;
  /** What was raw about it, shown only behind "Details". */
  details?: string;
}

type AlertOwn = {
  tone?: AlertTone;
  placement?: AlertPlacement;
  title?: ReactNode;
  children?: ReactNode;
  /** A failure said by the alert: its sentence as the body, a provider's words after it, what was raw behind Details. */
  failure?: ErrorMessage | null;
  details?: string;
  /** At most one, a secondary sm Button with its icon (Retry carries RefreshIcon). */
  action?: ReactNode;
  footer?: ReactNode;
  live?: boolean;
  /** Its own icon instead of the tone's (an update's). */
  icon?: ReactNode;
  /** A × at its end (an IconButton xs), named `dismissLabel` (by default "Close notice"). */
  onDismiss?: () => void;
  dismissLabel?: string;
  as?: "div" | "aside" | "section";
};

/** What was raw about a failure, closed behind "Details": never the headline, never translated. A disclosure like every
 *  other (DisclosureButton, its DisclosurePanel), the raw text kept in the page while shut. An Alert's own part, and a
 *  Field's error's (Field.tsx); nothing else draws it. */
export function FailureDetails({ details, className }: { details?: string; className?: string }) {
  const t = translator();
  const { buttonProps, panelProps } = useDisclosure();
  if (!details) return null;
  return (
    <div className={cn("ui-failure-details", className)}>
      <DisclosureButton {...buttonProps}>{t("ui.details")}</DisclosureButton>
      <DisclosurePanel {...panelProps} keepMounted><pre translate="no">{details}</pre></DisclosurePanel>
    </div>
  );
}

/** A surface an alert may be said in, which focus must not leave: a dialog, a popover (Radix gives its content this role). */
const SURFACE = "dialog[open], [role=dialog], [role=alertdialog]";
const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

/* One message primitive (ds-polish/alert.md; R2 §13): an icon, a title, a body, its Details, at most one action and a ×.
 * The icon and a hue ring carry the tone — no coloured stripe; red is for errors only, amber for what needs attention.
 * The icon, the action and the × sit on the first line, whatever follows it: each in a box as tall as that line (the
 * title's, else the body's), or as the action where it is taller, the text's first line centred in it (ui.css).
 * `live` for a failure that just happened (read out at once); a standing notice is not. A failure's raw text is
 * `details` (or `failure.details`): closed behind "Details" under the rest, never the title. `footer`: what goes under
 * the words, in the message's own column (a command to copy). Put away by its ×, focus lost with it goes on to the
 * dialog or popover it was said in, else to the page's main region, rather than to nothing (lib/focus-return.ts). */
export function Alert({ tone = "accent", placement = "inline", title, children, failure, details, action, footer, live = false, icon, onDismiss, dismissLabel, as = "div", className, ...props }:
  AlertOwn & Omit<ComponentPropsWithRef<"div">, keyof AlertOwn>) {
  const t = translator();
  const Tone = tone === "positive" ? CheckIcon : tone === "accent" || tone === "neutral" ? InfoIcon : WarningIcon;
  const Tag = as as "div";
  const body = failure ? <>{failure.text}{failure.said && <span className="ui-alert-said" translate="no"> {failure.said}</span>}</> : children;
  const raw = details ?? failure?.details;
  const dismiss = onDismiss && <IconButton size="xs" label={dismissLabel ?? t("ui.closeNotice")} className="ui-alert-dismiss" onClick={(event) => {
    // The dialog or popover it is said in, if any: focus stays in there (focus put outside a popover closes it).
    const surface = event.currentTarget.closest<HTMLElement>(SURFACE);
    onDismiss();
    // Gone with its × (or made inert), the focus it held is lost to the page's body: it goes on to that surface (itself,
    // else its first control), else to the page's main region.
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      returnFocus(surface, surface?.querySelector(FOCUSABLE));
    });
  }}><CloseIcon /></IconButton>;
  return (
    <Tag className={cn("ui-alert", className)} data-tone={tone} data-placement={placement} data-titled={title ? "" : undefined}
      data-action={action ? "" : undefined} role={live ? "alert" : undefined} {...props}>
      <span className="ui-alert-icon" aria-hidden="true">{icon ?? <Tone />}</span>
      <div className="ui-alert-content">
        {title && <p className="ui-alert-title">{title}</p>}
        {body && <div className="ui-alert-body">{body}</div>}
        <FailureDetails details={raw} />
        {footer && <div className="ui-alert-footer">{footer}</div>}
      </div>
      {(action || dismiss) && <div className="ui-alert-end">
        {action && <div className="ui-alert-action">{action}</div>}
        {dismiss}
      </div>}
    </Tag>
  );
}
