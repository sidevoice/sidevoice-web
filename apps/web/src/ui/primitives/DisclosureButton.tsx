import { forwardRef } from "react";
import { cn } from "../lib/cn";
import { Button, type ButtonProps } from "./Button";
import { ChevronIcon } from "../icons/Icons";

/* The louder of a disclosure's two triggers (decided 2026-12-03): what shows or hides, in a DisclosurePanel, secondary options
 * that change something — a field (a machine's address), a choice (how a model runs: advanced options), the steps to do a step
 * by hand ("I'll do it myself") — a small ghost button, its chevron at the end turning to point up while what it opens shows,
 * on the panel's own time, landing on the snappy spring (styles/components.css, --ui-chevron-in / -out). Help and
 * explanations that change nothing (how, why, what is sent, a failure's Details) open from the quiet link instead
 * (DisclosureLink). A state chip that opens its reasons (an agent's readiness) is this button with the chip for its face.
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
