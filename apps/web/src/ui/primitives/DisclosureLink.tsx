import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { ChevronIcon } from "../icons/Icons";

/* The quieter of a disclosure's two triggers (decided 2026-12-03): a quiet link — muted words underlined in a hairline, the
 * chevron after them turning to point up while what it opens shows, as DisclosureButton's does — for help and explanations that
 * change nothing: how to do something elsewhere ("Don't see yours? Connect it by hand", "How do I get a code?"), why something
 * is so, what is sent, a failure's raw Details. Secondary options that change something (a field, a choice, advanced settings,
 * the steps to do the step by hand) open from a DisclosureButton instead. What it opens is a DisclosurePanel; `controls` is the
 * panel's id (useDisclosure wires both). Pressing it is the caller's (`onClick`). */
export const DisclosureLink = forwardRef<HTMLButtonElement, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { open: boolean; controls: string }>(
  function DisclosureLink({ open, controls, className, children, ...props }, ref) {
    return (
      <button ref={ref} type="button" {...props} className={cn("ui-disclosure ui-disclosure-link", className)} aria-expanded={open} aria-controls={controls}>
        {children}<ChevronIcon size={14} className="ui-disclosure-chevron" />
      </button>
    );
  });
