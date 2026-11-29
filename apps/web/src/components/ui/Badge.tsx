import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { StatusDot } from "./StatusDot";

export type BadgeTone = "neutral" | "accent" | "positive" | "warning" | "danger" | "voice";
export type BadgeAppearance = "soft" | "outline" | "solid" | "glass";
export type BadgeSize = "xs" | "sm" | "md" | "stage";

export type BadgeProps = ComponentPropsWithRef<"span"> & {
  tone?: BadgeTone;
  /** soft: a tinted fill (default); outline: a hairline in its own colour and a 6% wash (a row's status beside its name);
   *  solid: the tone's fill (a count on an icon); glass: the call stage's translucent label. */
  appearance?: BadgeAppearance;
  /** 16 / 20 / 24 px, or em-based on the stage. xs only for dense lists (the logs). */
  size?: BadgeSize;
  dot?: boolean;
  icon?: ReactNode;
  /** A count instead of a word: tabular, a circle while it is one digit. */
  count?: number;
  /** Long labels (a machine's hardware, a version) wrap instead of running out of their row. */
  wrap?: boolean;
  /** Dense columns line up (the logs' piece names): the badge never narrower than this. */
  minWidth?: string;
};

/* A word or a count that says a status (ds-polish/badge.md). Never a control: what is pressed is a Chip; a mark with no
 * word is a StatusDot. The word carries the meaning and the colour repeats it. */
export function Badge({ tone = "neutral", appearance = "soft", size = "md", dot = false, icon, count, wrap = false, minWidth, className, style, children, ...props }: BadgeProps) {
  const isCount = count !== undefined;
  return (
    <span className={cn("ui-badge", className)} data-tone={tone} data-appearance={appearance} data-size={size}
      data-count={isCount ? (String(count).length > 1 ? "many" : "one") : undefined} data-wrap={wrap || undefined} data-icon={icon ? "" : undefined}
      style={minWidth ? { ...style, minWidth } : style} {...props}>
      {dot && <StatusDot kind="current" size="xs" className="ui-badge-dot" />}
      {icon}
      {isCount ? count : children}
    </span>
  );
}
