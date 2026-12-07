import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { ChevronIcon } from "../icons/Icons";

/* The quieter of a disclosure's two triggers (decided 2026-12-03): a quiet link — muted words underlined in a hairline, the
 * chevron after them turning to point up while what it opens shows, as DisclosureButton's does. The test is what it opens:
 * only something to read — help, an explanation — that changes nothing here and that nothing here waits on: how to do
 * something elsewhere ("How do I get a code?"; "Don't see yours? Connect it by hand", for an agent the page does not list, so
 * nothing on it watches for the change), why something is so, what is sent, a failure's raw Details. Where what it opens lets
 * the person change something here (a field, a choice, advanced settings), or is this place's own action done another way that
 * the place watches for and shows when it is done (a row's "I'll do it myself"), it is a DisclosureButton. One exception,
 * named there: a state chip that opens its reasons keeps its chip. What it opens is a DisclosurePanel; `controls` is the
 * panel's id (useDisclosure wires both). Pressing it is the caller's (`onClick`). */
export const DisclosureLink = forwardRef<HTMLButtonElement, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { open: boolean; controls: string }>(
  function DisclosureLink({ open, controls, className, children, ...props }, ref) {
    return (
      <button ref={ref} type="button" {...props} className={cn("ui-disclosure ui-disclosure-link", className)} aria-expanded={open} aria-controls={controls}>
        {children}<ChevronIcon size={14} className="ui-disclosure-chevron" />
      </button>
    );
  });
