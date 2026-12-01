import { forwardRef } from "react";
import { cn } from "../../lib/cn";
import { Button, type ButtonProps } from "./Button";
import { ChevronIcon } from "./Icons";

/* What shows or hides something under it — a how-to, steps, a field, a preview — in a DisclosurePanel ("I'll do it
 * myself", on an agent's row and when preparing this computer; "How do I get a code?"; "See logs"): a small ghost button,
 * its chevron at the end turning to point up while what it opens shows, on the panel's own time and curve (ui.css).
 * `controls`: the panel's id (useDisclosure wires both). Pressing it is the caller's (`onClick`), so a tooltip around it
 * still hears the press. */
export const DisclosureButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, "variant" | "size"> & { open: boolean; controls: string }>(
  function DisclosureButton({ open, controls, className, children, ...props }, ref) {
    return (
      <Button ref={ref} variant="ghost" size="sm" {...props} className={cn("ui-disclosure", className)} aria-expanded={open} aria-controls={controls}>
        {children}<ChevronIcon size={14} className="ui-disclosure-chevron" />
      </Button>
    );
  });
