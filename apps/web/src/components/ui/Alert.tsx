import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { ErrorDetails } from "./ErrorText";
import { IconButton } from "./IconButton";
import { CheckIcon, CloseIcon, InfoIcon, WarningIcon } from "./Icons";

export type AlertTone = "neutral" | "accent" | "positive" | "warning" | "danger";
/** inline: a box in the page's flow (default). banner: full width under the header, only its bottom edge. toast: a raised
 *  pill floating over the page (an update waiting). quiet: an icon and a sentence, no fill, no ring. */
export type AlertPlacement = "inline" | "banner" | "toast" | "quiet";

type AlertOwn = {
  tone?: AlertTone;
  placement?: AlertPlacement;
  title?: ReactNode;
  children?: ReactNode;
  details?: string;
  action?: ReactNode;
  footer?: ReactNode;
  live?: boolean;
  /** Its own icon instead of the tone's (an update's, on a toast). */
  icon?: ReactNode;
  /** A × at its top end (an IconButton xs), named `dismissLabel`. */
  onDismiss?: () => void;
  dismissLabel?: string;
  as?: "div" | "aside" | "section";
};

/* One message primitive in four placements (ds-polish/alert.md): an icon, a title, a line of why, and at most one action.
 * The icon and a hue ring carry the tone — no coloured stripe. `live` for a failure that just happened (read out at once);
 * a standing notice is not. A failure's raw text, when it has any, is `details`: closed behind "Details" under the rest
 * (ErrorText.tsx), never the title. `footer`: what goes under the words, in the message's own column (a command to copy). */
export function Alert({ tone = "accent", placement = "inline", title, children, details, action, footer, live = false, icon, onDismiss, dismissLabel, as = "div", className, ...props }:
  AlertOwn & Omit<ComponentPropsWithRef<"div">, keyof AlertOwn>) {
  const Tone = tone === "positive" ? CheckIcon : tone === "accent" || tone === "neutral" ? InfoIcon : WarningIcon;
  const Tag = as as "div";
  const dismiss = onDismiss && <IconButton size="xs" label={dismissLabel ?? ""} className="ui-alert-dismiss" onClick={onDismiss}><CloseIcon /></IconButton>;
  return (
    <Tag className={cn("ui-alert", className)} data-tone={tone} data-placement={placement} role={live ? "alert" : undefined} {...props}>
      {icon ?? <Tone />}
      <div className="ui-alert-content">
        {title && <p className="ui-alert-title">{title}</p>}
        {children && <div className="ui-alert-body">{children}</div>}
        <ErrorDetails details={details} />
        {footer && <div className="ui-alert-footer">{footer}</div>}
      </div>
      {action ? <div className="ui-alert-action">{action}</div> : !dismiss && placement !== "quiet" ? <span /> : null}
      {dismiss}
    </Tag>
  );
}
