import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "../lib/cn";
import { uiText } from "../text";
import { DisclosureLink } from "./DisclosureLink";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";
import { CheckIcon, InfoIcon, WarningIcon } from "../icons/Icons";

/* The Alert's look, inside the components module only (index.ts does not export it): the icon, the words, their Details, the
 * action, and what goes at the end of the first line (`end`). Two own it, and only two (Alert.test.tsx holds it):
 *   Alert       every alert, its × at the end, always (T45; operator, 2026-12-01: "every Alert, always").
 *   Field       a field's error with Details (operator, 2026-12-03): no ×, it goes once the field is corrected — the field's
 *               error, not a notice to put away. Its own drawing, not a switch on Alert: no caller can turn an Alert's × off. */

export type AlertTone = "neutral" | "accent" | "positive" | "warning" | "danger";
/** inline: a box in the page's flow, where what it says is (default) — a screen-wide notice is one too, at the top of the
 *  content. quiet: an icon and a sentence, no fill and no ring, for a hint in a dense place (logs, a model's facts). */
export type AlertPlacement = "inline" | "quiet";

/** What was raw about a failure, closed behind "Details": never the headline, never translated. A disclosure like every
 *  other, opened by the quiet link (DisclosureLink: help that changes nothing) into its DisclosurePanel, the raw text kept in
 *  the page while shut. An Alert's own part (a Field's
 *  error with Details is drawn as one too, Field.tsx); nothing else draws it. */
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

type FrameOwn = {
  tone: AlertTone;
  placement?: AlertPlacement;
  title?: ReactNode;
  body?: ReactNode;
  /** What was raw, behind Details. */
  details?: string;
  action?: ReactNode;
  footer?: ReactNode;
  live?: boolean;
  icon?: ReactNode;
  /** At the end of the first line, after the action: the Alert's ×. None, and with no action there is no end at all. */
  end?: ReactNode;
  as?: "div" | "aside" | "section";
};

export function AlertFrame({ tone, placement = "inline", title, body, details, action, footer, live = false, icon, end, as = "div", className, ...props }:
  FrameOwn & Omit<ComponentPropsWithRef<"div">, keyof FrameOwn>) {
  const Tone = tone === "positive" ? CheckIcon : tone === "accent" || tone === "neutral" ? InfoIcon : WarningIcon;
  const Tag = as as "div";
  return (
    <Tag className={cn("ui-alert", className)} data-tone={tone} data-placement={placement} data-titled={title ? "" : undefined}
      data-action={action ? "" : undefined} role={live ? "alert" : undefined} {...props}>
      <span className="ui-alert-icon" aria-hidden="true">{icon ?? <Tone />}</span>
      <div className="ui-alert-content">
        {title && <p className="ui-alert-title">{title}</p>}
        {body && <div className="ui-alert-body">{body}</div>}
        <FailureDetails details={details} />
        {footer && <div className="ui-alert-footer">{footer}</div>}
      </div>
      {(action || end) && <div className="ui-alert-end">
        {action && <div className="ui-alert-action">{action}</div>}
        {end}
      </div>}
    </Tag>
  );
}
