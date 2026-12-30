import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { CheckIcon, ExternalLinkIcon, OpenPageIcon } from "../icons/Icons";
import { uiText } from "../text";
import { VisuallyHidden } from "./VisuallyHidden";
import { useRadioGroupDisabled, useRadioItem } from "./radio-item";

/* A surface that groups things (ds-polish/card-dialog.md): a hue hairline ring and the lightest shadow; in Grafito a lighter
 * surface, a white hairline and a top highlight instead of a shadow. */
export function Card({ className, padded = true, ...props }: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={cn("ui-card", padded && "ui-card--padded", className)} {...props} />;
}

/* A whole card that is one choice of a few (inside a RadioGroup, or a `role="radiogroup"`): chosen, the selected
 * fill of a list's row and a menu's violet check inside its corner, so the choice never rests on colour alone. `compact`: a 40px
 * radio row for a popover's list (a radio dot at its start, a `count` at its end). It is chosen by its own `selected` and
 * `onSelect`, or, given a `value` instead, by the RadioGroup it is in (its `value` and `onValueChange`; a `value` outside a group
 * chooses nothing). A disabled group disables it either way. */
/** `picture`: what the choice looks like, drawn over its words. With it the card is a tile: no box of its own (it stands on
 *  a group's card, and a box never holds another), its selected ring round the picture. */
/** `check`: how the mark arrives, inside the corner either way — "float" (default) pops up into its place; "inset" only grows
 *  in it. */
type Chosen = { selected: boolean; onSelect: () => void; value?: never } | { value: string; selected?: never; onSelect?: never };
export type ChoiceCardProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onSelect" | "value"> & Chosen & { compact?: boolean; count?: number; check?: "float" | "inset"; picture?: ReactNode };
export function ChoiceCard({ selected, onSelect, value, compact = false, count, check = "float", picture, disabled, className, children, ...props }: ChoiceCardProps) {
  const item = useRadioItem(value);
  const groupDisabled = useRadioGroupDisabled();
  const chosen = item ? item.checked : !!selected;
  return (
    <button type="button" role="radio" aria-checked={chosen} className={cn("ui-card ui-card--interactive ui-choice", compact ? "ui-choice--compact" : picture ? "ui-choice--tile" : "ui-card--padded", className)} data-selected={chosen || undefined} data-check={compact ? undefined : check}
      disabled={disabled || groupDisabled || undefined} onClick={item ? () => { if (!item.checked) item.select(); } : onSelect} {...props}>
      {compact ? <span className="ui-choice-radio" aria-hidden /> : <span className="ui-card-check" aria-hidden><CheckIcon /></span>}
      {picture && <span className="ui-choice-picture">{picture}</span>}
      {compact ? <span className="ui-choice-label">{children}</span> : children}
      {compact && count !== undefined && <span className="ui-choice-count">{count}</span>}
    </button>
  );
}

/* A settings section: its title and what it is for, then its groups. Without a title it has no heading (a page whose own
 * content names it: a machine's page, headed by the machine's name), and with nothing for its head no head at all. */
export function Section({ title, description, actions, id, className, children }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; id?: string; className?: string; children: ReactNode }) {
  const headingId = id && title ? id + "-title" : undefined;
  return (
    <section className={cn("ui-section", className)} id={id} aria-labelledby={headingId}>
      {(title || description || actions) && <header className="ui-section-head">
        <div>
          {title && <h2 className="ui-section-title" id={headingId}>{title}</h2>}
          {description && <p className="ui-section-description">{description}</p>}
        </div>
        {actions && <div className="ui-section-actions">{actions}</div>}
      </header>}
      <div className="ui-section-body">{children}</div>
    </section>
  );
}

/* A group of rows on one card, with an optional title above it (`actions` at the title's end: a search over the group's
 * list), and under the title a `note` (an Alert) that says something about the whole group. A `titleId` names the group
 * as a region. */
export function Group({ title, titleId, actions, note, className, children }: { title?: ReactNode; titleId?: string; actions?: ReactNode; note?: ReactNode; className?: string; children: ReactNode }) {
  const heading = title && <h3 className="ui-group-title" id={titleId}>{title}</h3>;
  return (
    <div className={cn("ui-group", className)} role={titleId ? "region" : undefined} aria-labelledby={titleId}>
      {actions ? <header className="ui-group-head">{heading}{actions}</header> : heading}
      {note}
      <div className="ui-group-card">{children}</div>
    </div>
  );
}

/* One row of a group: what it sets (and a line about it) beside its control; stacked when the group is narrow. A
 * `block` row puts a whole block (a list, a try) under its label. A `disabled` row is one that cannot act
 * now (another setting turns it off): its words in the disabled ink, its control disabled by its owner. A `wide` row gives
 * its control the field's column (336px, narrower in a narrower card), which a Select, an Input and a Slider take by themselves. An `inline` row keeps its
 * control beside its words at every width (a small action or a badge). The column is for a control whose
 * width changes (a button and the bar that comes beside it), so the row's words never move. `lead`: something before its words
 * (an app's icon), laid out by the row's caller. `more`: what follows its words in their column (a note, the trigger of a
 * disclosure); `panel`: what such a trigger opens, under the whole row (a DisclosurePanel, placed by its caller). */
export function Row({ label, description, htmlFor, block = false, wide = false, inline = false, disabled = false, lead, more, panel, children, className }: { label: ReactNode; description?: ReactNode; htmlFor?: string; block?: boolean; wide?: boolean; inline?: boolean; disabled?: boolean; lead?: ReactNode; more?: ReactNode; panel?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("ui-row", block && "ui-row--block", wide && "ui-row--wide", inline && "ui-row--inline", className)} data-disabled={disabled || undefined}>
      {lead}
      <div className="ui-row-text">
        {htmlFor ? <label className="ui-row-label" htmlFor={htmlFor}>{label}</label> : <span className="ui-row-label">{label}</span>}
        {description && <p className="ui-row-description">{description}</p>}
        {more}
      </div>
      {children && <div className="ui-row-control">{children}</div>}
      {panel}
    </div>
  );
}

/* Parts of a group's card that are rows of it, or belong to its rows: a `RowStack` keeps several together as one (a
 * model's preparation: its pickers, facts and actions), divided from what comes before it as a row is, its rows and parts
 * divided among themselves. */
export const RowStack = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function RowStack({ className, ...props }, ref) {
  return <div ref={ref} {...props} className={cn("ui-rows", className)} />;
});

/** A part that is not a setting beside a control (a line of facts, a provider with its mark and actions, a disclosure):
 *  the row's inset, its content laid out by the caller. `joined`: it says more about the row above it, so no line and no
 *  room of its own between them. */
export const RowPart = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { joined?: boolean }>(function RowPart({ joined = false, className, ...props }, ref) {
  return <div ref={ref} {...props} className={cn("ui-row-part", className)} data-joined={joined || undefined} />;
});

type ListRowOwn = {
  /** A 40px tile (a logo), a 32px avatar, or a 24px icon when compact. */
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** Badges, a meta line or an action at the end. */
  trail?: ReactNode;
  /** It navigates: a chevron at its end that nudges toward where it goes on hover. */
  chevron?: boolean;
  /** An `a` that goes somewhere outside the app, opened as a Link's `external` is: the external-link arrow in the chevron's
   *  place, and "(opens in a new tab)" to assistive technology. */
  external?: boolean;
  size?: "list" | "compact";
  selected?: boolean;
};

/* A row of a list inside a Group (ds-polish/row.md): a lead, a title over a line, a trailing part. A \`button\` or a link when
 * the whole row opens something (hover and pressed washes, no scale, focus inside); a \`div\` otherwise, whose actions are
 * its own buttons. Its divider starts where its text does. */
export function ListRow({ as = "div", lead, title, sub, trail, chevron = false, external = false, size = "list", selected = false, className, children, ...props }:
  ListRowOwn & { as?: "div" | "button" | "a" } & Omit<HTMLAttributes<HTMLElement> & ButtonHTMLAttributes<HTMLElement> & { href?: string }, "title">) {
  const Tag = as as "div";
  return (
    <Tag {...(as === "button" ? { type: "button" } : {})} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={cn("ui-list-row", className)} data-size={size} data-lead={lead ? "" : undefined} data-selected={selected || undefined} {...props}>
      {lead && <span className="ui-list-row-lead">{lead}</span>}
      <span className="ui-list-row-text">
        <span className="ui-list-row-title">{title}</span>
        {sub && <>{" "}<span className="ui-list-row-sub">{sub}</span></>}
      </span>
      {/* Spaces between the parts: its accessible name reads as words, not run together (flex lays them out apart anyway). */}
      {trail && <>{" "}<span className="ui-list-row-trail">{trail}</span></>}
      {chevron && <span className="ui-list-row-chevron" aria-hidden><OpenPageIcon /></span>}
      {external && <><span className="ui-list-row-chevron" aria-hidden><ExternalLinkIcon /></span><VisuallyHidden> {uiText("ui.newTab")}</VisuallyHidden></>}
      {children}
    </Tag>
  );
}
