import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "../lib/cn";
import type { TextSize } from "./Text";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** The size a level takes when it says none: one step of the scale down per level. */
const LEVEL_SIZE: Record<HeadingLevel, TextSize> = { 1: "2xl", 2: "xl", 3: "lg", 4: "md", 5: "sm", 6: "xs" };

export type HeadingProps = HTMLAttributes<HTMLHeadingElement> & {
  /** Where it sits in the page's outline (h1–h6): what assistive technology lists and jumps by. Never chosen for its look. */
  level: HeadingLevel;
  /** Its look, a step of the type scale, apart from its level (a step's title is an h2 drawn at 2xl). Without it, its level's:
   *  2xl, xl, lg, md, sm, xs for h1 to h6. */
  size?: TextSize;
  /** Focus is moved to it (a step's title as the step changes, a list's heading once its last item is gone), so a screen
   *  reader reads where the person now is: reachable by script, not by Tab, and no ring (it is read, not pressed). */
  focusTarget?: boolean;
};

/* A heading (M1 §4 Heading): its level is its place in the outline, its size its look, chosen apart. Semibold in the theme's
 * text, but where its size says more (lg, xl and 2xl carry their own weight; sm is muted and xs subtle). Look: base.css (the
 * scale) and styles/components.css. */
export const Heading = forwardRef<HTMLHeadingElement, HeadingProps>(function Heading({ level, size, focusTarget = false, className, ...props }, ref) {
  const Tag = `h${level}` as "h2";
  return <Tag ref={ref} tabIndex={focusTarget ? -1 : undefined} {...props} className={cn("ui-heading", `sv-text-${size ?? LEVEL_SIZE[level]}`, className)} />;
});
