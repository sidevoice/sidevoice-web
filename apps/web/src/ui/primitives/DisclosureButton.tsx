import { forwardRef } from "react";
import { cn } from "../lib/cn";
import { Button, type ButtonProps } from "./Button";
import { ChevronIcon } from "../icons/Icons";

/* The louder of a disclosure's two triggers (decided 2026-12-03): a small ghost button, its chevron at the end turning to point
 * up while what it opens shows, on the panel's own time, landing on the snappy spring (styles/components.css, --ui-chevron-in /
 * -out). The test is what it opens: secondary options that change something here — a field (a machine's address), a choice (how
 * a model runs: advanced options) — or this place's own action done another way, which the place watches for and shows when it
 * is done (a row's or a step's "I'll do it myself": the steps by hand, the row waiting on them). Help and explanations that
 * change nothing here and that nothing here waits on (how to do something elsewhere, why, what is sent, a failure's Details)
 * open from the quiet link instead (DisclosureLink). One exception: a state chip that opens its reasons (an agent's readiness)
 * is this button with the chip for its face — the chip is the state, seen first, and stays a chip (a decision for the human).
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
