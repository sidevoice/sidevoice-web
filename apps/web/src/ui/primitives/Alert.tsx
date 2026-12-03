import { isValidElement, useRef, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { returnFocus } from "../lib/focus-return";
import { uiText } from "../text";
import { DisclosureLink } from "./DisclosureLink";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";
import { IconButton } from "./IconButton";
import { CheckIcon, CloseIcon, InfoIcon, WarningIcon } from "../icons/Icons";

export type AlertTone = "neutral" | "accent" | "positive" | "warning" | "danger";
/** inline: a box in the page's flow, where what it says is (default) — a screen-wide notice is one too, at the top of the
 *  content. quiet: an icon and a sentence, no fill and no ring, for a hint in a dense place (logs, a model's facts). */
export type AlertPlacement = "inline" | "quiet";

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
  /** What its × does besides: put the dismissal away somewhere that outlives it (a notice seen, an error cleared from the
   *  room's store) and take the alert away — given, the caller hides it; not given, it hides itself until its cause
   *  changes. Never whether there is a ×: there always is one. */
  onDismiss?: () => void;
  /** The ×'s name (by default "Close notice"). */
  dismissLabel?: string;
  /** What stays in its place once its × has put it away by itself (no `onDismiss`), until its cause changes: the way back
   *  where the alert's action is the only one there is (a failed download's Retry, a crashed panel's Reload), so the ×
   *  never strands anyone — never its words. Focus lost with the × goes to it. */
  remains?: ReactNode;
  as?: "div" | "aside" | "section";
};

/** What was raw about a failure, closed behind "Details": never the headline, never translated. A disclosure like every
 *  other, opened by the quiet link (DisclosureLink: help that changes nothing) into its DisclosurePanel, the raw text kept in
 *  the page while shut. An Alert's own part (a Field's
 *  error with Details is an Alert too, Field.tsx); nothing else draws it. */
function FailureDetails({ details }: { details?: string }) {
  const t = uiText;
  const { buttonProps, panelProps } = useDisclosure();
  if (!details) return null;
  return (
    <div className="ui-failure-details">
      <DisclosureLink {...buttonProps}>{t("ui.details")}</DisclosureLink>
      <DisclosurePanel {...panelProps} keepMounted><pre translate="no">{details}</pre></DisclosurePanel>
    </div>
  );
}

/** A surface an alert may be said in, which focus must not leave: a dialog, a popover (Radix gives its content this role). */
const SURFACE = "dialog[open], [role=dialog], [role=alertdialog]";
const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

/** The words of a node — its strings and numbers, through its elements' children — to tell one cause from another. */
function wordsOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return String(node);
  if (isValidElement<{ children?: ReactNode }>(node)) return wordsOf(node.props.children);
  if (typeof node === "object" && Symbol.iterator in node) return Array.from(node as Iterable<ReactNode>, wordsOf).join("");
  return "";
}

/* One message primitive (ds-polish/alert.md; R2 §13): an icon, a title, a body, its Details, at most one action, and its ×.
 * The icon and a hue ring carry the tone — no coloured stripe; red is for errors only, amber for what needs attention.
 * The icon, the action and the × sit on the first line, whatever follows it: each in a box as tall as that line (the
 * title's, else the body's), or as the action where it is taller, the text's first line centred in it (styles/components.css).
 * Every alert has its × (operator, 2026-12-01: "every Alert, always"), in every tone and placement, and nothing turns it
 * off. Put away, it stays away until its cause changes — its tone, or its words (title, body, a failure's sentence, its
 * Details) — and then it comes back: `onDismiss` for a caller that keeps the dismissal itself (and so hides it), else the
 * alert keeps it, for as long as it is mounted (a caller whose cause changes without its words — the same failure, again —
 * gives it a new `key`). Where its action is the only way back, `remains` keeps that action in its place once it is put away.
 * `live` for a failure that just happened (read out at once); a standing notice is not. A failure's raw text is
 * `details` (or `failure.details`): closed behind "Details" under the rest, never the title. `footer`: what goes under
 * the words, in the message's own column (a command to copy). Put away by its ×, focus lost with it goes on to the
 * dialog or popover it was said in, else to the page's main region, rather than to nothing (lib/focus-return.ts). */
export function Alert({ tone = "accent", placement = "inline", title, children, failure, details, action, footer, live = false, icon, onDismiss, dismissLabel, remains, as = "div", className, ...props }:
  AlertOwn & Omit<ComponentPropsWithRef<"div">, keyof AlertOwn>) {
  const t = uiText;
  const Tone = tone === "positive" ? CheckIcon : tone === "accent" || tone === "neutral" ? InfoIcon : WarningIcon;
  const Tag = as as "div";
  const body = failure ? <>{failure.text}{failure.said && <span className="ui-alert-said" translate="no"> {failure.said}</span>}</> : children;
  const raw = details ?? failure?.details;
  // Its cause, as far as the alert can tell: put away, it stays away while this is the same, and comes back once it is not.
  const cause = [tone, wordsOf(title), wordsOf(body), raw ?? ""].join("\u0000");
  const [put, setPut] = useState<string | null>(null);
  const rest = useRef<HTMLDivElement>(null);
  if (put !== null && put !== cause) setPut(null);
  if (put !== null && put === cause) return remains ? <div ref={rest} className="ui-alert-remains">{remains}</div> : null;
  const dismiss = <IconButton size="xs" label={dismissLabel ?? t("ui.closeNotice")} className="ui-alert-dismiss" onClick={(event) => {
    // The dialog or popover it is said in, if any: focus stays in there (focus put outside a popover closes it).
    const surface = event.currentTarget.closest<HTMLElement>(SURFACE);
    if (onDismiss) onDismiss(); else setPut(cause);
    // Gone with its × (or made inert), the focus it held is lost to the page's body: it goes on to that surface (itself,
    // else its first control), else to the page's main region.
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const back = rest.current?.querySelector<HTMLElement>(FOCUSABLE);
      if (back) back.focus();
      else returnFocus(surface, surface?.querySelector(FOCUSABLE));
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
      <div className="ui-alert-end">
        {action && <div className="ui-alert-action">{action}</div>}
        {dismiss}
      </div>
    </Tag>
  );
}
