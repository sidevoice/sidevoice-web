import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export type DescriptionListProps = HTMLAttributes<HTMLDListElement> & {
  /** "columns" (default): each term beside its value, the terms' column as wide as the longest, in the small size — a sheet of
   *  facts (a model's, an agent's, a connection's). "stacked": each term over its value, as a small muted heading — a recap
   *  of what will be sent or set, where the values are long. */
  layout?: "columns" | "stacked";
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
};

/* One term and its value. Its box lays out nothing (the list's grid places both): it only groups the pair. */
export function DescriptionItem({ term, children, translate, className, ...props }: DescriptionItemProps) {
  return (
    <div {...props} className={cn("ui-dl-item", className)}>
      <dt className="ui-dl-term">{term}</dt>
      <dd className="ui-dl-value" translate={translate}>{children}</dd>
    </div>
  );
}
