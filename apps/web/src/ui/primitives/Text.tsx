import { forwardRef, type HTMLAttributes, type Ref } from "react";
import { cn } from "../lib/cn";
import { announceRole, type Announce } from "./live";
import { Truncate } from "./Truncate";

/** The type scale's steps (base.css `.sv-text-*`): 2xl 26px, xl 20, lg 17, md 15 (the body), sm 13, xs 12, each with its line. */
export type TextSize = "2xl" | "xl" | "lg" | "md" | "sm" | "xs";
export type TextTone = "default" | "muted" | "positive" | "warning" | "danger";
export type TextWeight = "regular" | "medium" | "semibold" | "bold";

export type TextProps = HTMLAttributes<HTMLElement> & {
  /** The element: a paragraph (default), a span inside a line or a control, a div around more than words; strong, em and small
   *  where the words mean it (importance, stress, a side remark), never only for their look; code for a name a machine reads
   *  inside a line (a build, a file, a setting's key), in the monospace face — a command to copy is a Snippet. */
  as?: "p" | "span" | "div" | "strong" | "em" | "small" | "code";
  /** A step of the type scale, its size and line together. Without it, the size and line of where it sits. sm is muted and xs
   *  subtle and semibold by the scale itself, unless a tone or weight says otherwise. */
  size?: TextSize;
  /** Its ink: the theme's text, the muted one, or a status's (positive, warning, danger — the word says it too, never the colour
   *  alone). Without it, its size's (above), else what it sits in. */
  tone?: TextTone;
  weight?: TextWeight;
  /** One line, cut with an ellipsis where it runs out of room, its whole words in a Tooltip while cut (Truncate). */
  truncate?: boolean;
  /** A live region: what it says is read out as it changes — politely (a status line: "Starting…", "Saved") or at once (an
   *  error that stops what the person is doing). */
  announce?: Announce;
};

/* Words drawn in the page (M1 §4 Text): every sentence, label and status line a feature draws is a Text, so its size, ink and
 * weight come from the type scale and the theme's tones, never from the feature's own CSS (which places it, never paints it).
 * A heading is a Heading; a term and its value, a DescriptionList; words for assistive technology only, VisuallyHidden. Look:
 * base.css (the scale) and styles/components.css. */
export const Text = forwardRef<HTMLElement, TextProps>(function Text({ as = "p", size, tone, weight, truncate = false, announce, className, ...props }, ref) {
  const Tag = as as "p";
  const text = <Tag ref={ref as Ref<HTMLParagraphElement>} role={announceRole(announce)} {...props} className={cn("ui-text", size && `sv-text-${size}`, className)}
    data-tone={tone} data-weight={weight} data-truncate={truncate || undefined} />;
  return truncate ? <Truncate>{text}</Truncate> : text;
});
