import { forwardRef } from "react";
import { Button, type ButtonProps } from "./Button";
import { Tooltip } from "./Tooltip";
import { cn } from "../lib/cn";

/* A button that is only an icon (ds-polish/icon-button.md). Its label is required and is both its accessible name and its
 * tooltip, so the two can never say different things, and no native `title` is needed. Sizes 24/32/40/48 (36/44 on
 * touch for sm/md; xs reaches 44 through an invisible hit area), and inline, 22 and growing with the text, for one that stands among
 * what is said (a turn's ×: as heavy as a voice's lines, in the accent's ink, quiet until pointed at); square at a quarter of its height or a circle for what
 * floats or sits on a turn. Variants are the Button's; a bare icon is tertiary (ghost, neutral) unless it says otherwise. */
export type IconButtonSize = "xs" | "sm" | "md" | "lg" | "inline";

export type IconButtonProps = Omit<ButtonProps, "variant" | "size" | "block" | "aria-label" | "title"> & {
  /** What it does, in a few words: the accessible name and the tooltip. */
  label: string;
  variant?: ButtonProps["variant"];
  size?: IconButtonSize;
  shape?: "square" | "circle";
  /** Floats over content (a jump to the latest line): a menu's shadow and a hairline. */
  elevated?: boolean;
  /** On: a toggle that is on, or a control whose panel is open — the selected fill inside a violet ring (with tone danger, a
   *  muted microphone's soft red, ink and ring), never a button's role. Say the state as well (aria-pressed, aria-expanded). */
  on?: boolean;
  /** Leave the tooltip out where the label already shows beside it. */
  tooltip?: boolean;
  /** Its press is heard by a handler set on it outside React, as its `onclick`: no `onClick` here, and
   *  its tooltip hears the press without giving React a handler that would reset that one (Tooltip `boundClick`). */
  boundClick?: boolean;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = "ghost", tone, size = "md", shape = "square", elevated = false, on = false, tooltip = true, boundClick = false, className, children, ...props }, ref) {
  const button = (
    <Button ref={ref} variant={variant} tone={tone ?? (variant === "ghost" ? "neutral" : undefined)} size={size === "md" || size === "lg" ? "icon" : "icon-sm"}
      aria-label={label} className={cn("ui-icon-button", `ui-icon-button--${size}`, shape === "circle" && "ui-icon-button--circle",
        elevated && "ui-icon-button--elevated", on && "ui-icon-button--on", className)} {...props}>
      {children}
    </Button>
  );
  return tooltip ? <Tooltip action boundClick={boundClick} content={label}>{button}</Tooltip> : button;
});
