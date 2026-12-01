import { forwardRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { CheckIcon, CloseIcon } from "../icons/Icons";
import { Tooltip } from "./Tooltip";

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** A toggle chip: on or off (aria-pressed); a check grows in when it is on, so it never rests on colour alone. */
  pressed?: boolean;
  /** An applied filter shown as a token: in the accent, with a trailing × (`onRemove`). */
  selected?: boolean;
  /** The ×: a button of its own, named `removeLabel` ("Remove Connector"). Such a chip is a span: the × is its one control. */
  onRemove?: () => void;
  removeLabel?: string;
  icon?: ReactNode;
  /** How many: after a hairline, tabular. */
  count?: number;
  size?: "sm" | "md";
};

/* A pressable pill (ds-polish/chip.md, T30): a filter turned on or off, or one applied that comes off. A label that only says
 * something is a Badge. 28/32 high (36/40 on touch), the pill of the badges, segmented control and switch. Raised at rest as
 * the secondary Button is (a hue hairline, its whisper of depth, the control shadow), sinking when pressed; selected, flat in
 * its own hue with an inset edge, the check popping in on a spring (styles/components.css). */
export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  { pressed, selected, onRemove, removeLabel, icon, count, size = "md", className, children, onClick, ...props }, ref) {
  const parts = <>
    {pressed !== undefined && <span className="ui-chip-check" aria-hidden><CheckIcon /></span>}
    {icon}
    <span className="ui-chip-label">{children}</span>
    {count !== undefined && <span className="ui-chip-count">{count}</span>}
  </>;
  // The × is only an icon: its name is its tooltip too.
  const remove = onRemove && <Tooltip action content={removeLabel}>
    <button type="button" className="ui-chip-remove" aria-label={removeLabel} onClick={onRemove}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== "Backspace" && event.key !== "Delete") return;
        // The token-field convention: the chip goes, focus moves to the one before it (or after, for the first).
        event.preventDefault();
        const chips = [...(event.currentTarget.closest("[role=group]")?.querySelectorAll<HTMLElement>(".ui-chip-remove") ?? [])];
        const at = chips.indexOf(event.currentTarget);
        const next = chips[at - 1] ?? chips[at + 1];
        onRemove();
        requestAnimationFrame(() => next?.focus());
      }}>
      <CloseIcon />
    </button>
  </Tooltip>;
  const common = { className: cn("ui-chip", className), "data-size": size, "data-selected": selected || undefined, "data-removable": onRemove ? "" : undefined, "data-icon": icon ? "" : undefined };
  // A token that comes off: the chip itself does nothing, so it is not a button (one tab stop, the ×).
  if (onRemove) return <span {...common}>{parts}{remove}</span>;
  return <button ref={ref} type="button" {...common} aria-pressed={pressed} onClick={onClick} {...props}>{parts}</button>;
});
