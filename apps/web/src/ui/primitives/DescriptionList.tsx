import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import { CheckIcon } from "../icons/Icons";
import { StatusDot } from "./StatusDot";
import { hasDot, type Status } from "./status";

export type DescriptionListProps = HTMLAttributes<HTMLDListElement> & {
  /** "columns" (default): each term beside its value, the terms' column as wide as the longest, in the small size — a sheet of
   *  facts (a model's, an agent's, a connection's). "stacked": each term over its value, as a small muted heading — a recap
   *  of what will be sent or set, where the values are long. "details": rows of what something runs on — an icon in a neutral
   *  tile, a small name over its value, and where it stands at the end, a dot and a word. "line": the facts of one thing on
   *  one line, a dot between them, each term read but not drawn; an item marked `data-end` goes to the line's end (its
   *  state). */
  layout?: "columns" | "stacked" | "details" | "line";
};

/* Terms and their values (M1 §4 DescriptionList): a <dl>, read as a list of so many items, each term with what it describes.
 * Its items are DescriptionItems. Look: styles/components.css. */
export function DescriptionList({ layout = "columns", className, ...props }: DescriptionListProps) {
  return <dl {...props} className={cn("ui-dl", className)} data-layout={layout} />;
}

export type DescriptionItemProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "translate"> & {
  term: ReactNode;
  /** The value. */
  children: ReactNode;
  /** "no" for a value that is a name or a code, never to be translated by the browser (a model, an address). */
  translate?: "yes" | "no";
  /** "details" only: the row's icon, in its tile. It says nothing the term does not. */
  icon?: ReactNode;
  /** "details" only: where it stands, at the row's end: its word, and the dot of what it means (ui/primitives/status.ts;
   *  "pending" has none). `className` marks the word for whatever reads the page. */
  state?: { status: Status; label: ReactNode; className?: string };
  /** "details" only: at the row's end, a row that needs no word: done (a check) or not there yet (a neutral dash, never red
   *  and never a check). The value says which in words. `className` marks it for whatever reads or moves the page. */
  mark?: { kind: "done" | "missing"; className?: string };
  /** "details" only: what goes under the value — why, how far, what can be done. */
  extra?: ReactNode;
};

/* One term and its value. In columns and stacked its box lays out nothing (the list's grid places both): it only groups the
 * pair. In details it is the row. */
export function DescriptionItem({ term, children, translate, icon, state, mark, extra, className, ...props }: DescriptionItemProps) {
  return (
    <div {...props} className={cn("ui-dl-item", className)}>
      <dt className="ui-dl-term">{icon && <span className="ui-dl-icon" aria-hidden="true">{icon}</span>}{term}</dt>
      <dd className="ui-dl-value" translate={translate}>{children}</dd>
      {state && <dd className="ui-dl-state" data-status={state.status}>
        {hasDot(state.status) && <StatusDot kind={state.status} />}
        <span className={cn("ui-dl-state-label", state.className)}>{state.label}</span>
      </dd>}
      {mark && <dd className="ui-dl-mark" aria-hidden="true"><span className={mark.className} data-mark={mark.kind}>{mark.kind === "done" ? <CheckIcon size={12} /> : "–"}</span></dd>}
      {extra && <dd className="ui-dl-extra">{extra}</dd>}
    </div>
  );
}
