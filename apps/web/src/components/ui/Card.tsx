import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { CheckIcon } from "./Icons";

/* A surface that groups things (ds-polish/card-dialog.md): a hue hairline ring and the lightest shadow; in Grafito a lighter
 * surface, a white hairline and a top highlight instead of a shadow. */
export function Card({ className, padded = true, ...props }: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={cn("ui-card", padded && "ui-card--padded", className)} {...props} />;
}

/* A whole card that is one choice of a few (inside a `role="radiogroup"`): selected, a 1.5px accent ring on the accent's
 * tint and a check badge that scales in at its corner, so the choice never rests on colour alone. `compact`: a 40px
 * radio row for a popover's list (a radio dot at its start, a `count` at its end). */
export function ChoiceCard({ selected, onSelect, compact = false, count, className, children, ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> & { selected: boolean; onSelect: () => void; compact?: boolean; count?: number }) {
  return (
    <button type="button" role="radio" aria-checked={selected} className={cn("ui-card ui-card--interactive ui-choice", compact ? "ui-choice--compact" : "ui-card--padded", className)} data-selected={selected || undefined}
      onClick={onSelect} {...props}>
      {compact ? <span className="ui-choice-radio" aria-hidden /> : <span className="ui-card-check" aria-hidden><CheckIcon /></span>}
      {compact ? <span className="ui-choice-label">{children}</span> : children}
      {compact && count !== undefined && <span className="ui-choice-count">{count}</span>}
    </button>
  );
}

/* A settings section: its title and what it is for, then its groups. */
export function Section({ title, description, actions, id, className, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; id?: string; className?: string; children: ReactNode }) {
  const headingId = id ? id + "-title" : undefined;
  return (
    <section className={cn("ui-section", className)} id={id} aria-labelledby={headingId}>
      <header className="ui-section-head">
        <div>
          <h2 className="ui-section-title" id={headingId}>{title}</h2>
          {description && <p className="ui-section-description">{description}</p>}
        </div>
        {actions && <div className="ui-section-actions">{actions}</div>}
      </header>
      <div className="ui-section-body">{children}</div>
    </section>
  );
}

/* A group of rows on one card, with an optional title above it, and under the title a `note` (an Alert) that says
 * something about the whole group. */
export function Group({ title, note, className, children }: { title?: ReactNode; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("ui-group", className)}>
      {title && <h3 className="ui-group-title">{title}</h3>}
      {note}
      <div className="ui-group-card">{children}</div>
    </div>
  );
}

/* One row of a group: what it sets (and a line about it) beside its control; stacked when the group is narrow. A
 * `block` row puts a whole block (a model's preparation, a list) under its label. A `disabled` row is one that cannot act
 * now (another setting turns it off): its words in the disabled ink, its control disabled by its owner. */
export function Row({ label, description, htmlFor, block = false, disabled = false, children, className }: { label: ReactNode; description?: ReactNode; htmlFor?: string; block?: boolean; disabled?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("ui-row", block && "ui-row--block", className)} data-disabled={disabled || undefined}>
      <div className="ui-row-text">
        {htmlFor ? <label className="ui-row-label" htmlFor={htmlFor}>{label}</label> : <span className="ui-row-label">{label}</span>}
        {description && <p className="ui-row-description">{description}</p>}
      </div>
      {children && <div className="ui-row-control">{children}</div>}
    </div>
  );
}
