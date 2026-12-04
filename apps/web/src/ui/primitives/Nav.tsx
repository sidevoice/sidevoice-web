import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { currentEntry, useIndicator } from "./indicator";

export type NavProps = Omit<HTMLAttributes<HTMLElement>, "aria-label"> & {
  /** What it navigates ("Settings sections"): its name for assistive technology, which lists it among the page's landmarks. */
  label: string;
  /** One shape behind the current entry that slides to the next one (default). Without it the current entry fills itself:
   *  for a list with no current entry to slide between (a phone's menu, where every entry opens a page). */
  indicator?: boolean;
  /** What is current now, as any value that changes with it (a section's id, with the machine shown under it): a change
   *  glides the indicator to the new current entry. A place it takes for any other reason (the first, a layout change) it
   *  takes at once. Without it, the Nav watches which entry says it is current as it draws, and glides when that changes. */
  currentKey?: unknown;
};

/* A page's sections, listed beside its content (M1 §4 Nav): a <nav> landmark whose entries are NavItems. The current one says
 * so (aria-current) and wears the indicator — an accent-soft pill with the accent's mark at its start — which glides to the
 * next current entry on the snappy spring, stretching toward it as it goes (indicator.ts), down into an indented sub-entry
 * too; under reduced motion it jumps. Its entries may be grouped in anything (a machine's sub-list), and anything else may
 * sit among them. Look and motion: styles/components.css. */
export const Nav = forwardRef<HTMLElement, NavProps>(function Nav({ label, indicator = true, currentKey, className, children, ...props }, ref) {
  const nav = useRef<HTMLElement>(null);
  useImperativeHandle(ref, () => nav.current as HTMLElement, []);
  // Without a key of the caller's, a new current entry drawn is the key: counted, as the entry is found after each draw.
  const [moves, setMoves] = useState(0);
  const shown = useRef<HTMLElement | null | undefined>(undefined);
  useLayoutEffect(() => {
    if (currentKey !== undefined) return;
    const entry = currentEntry(nav.current);
    if (shown.current !== undefined && entry !== shown.current) setMoves((count) => count + 1);
    shown.current = entry;
  });
  useIndicator(nav, () => (indicator ? currentEntry(nav.current) : null), currentKey ?? moves, ".ui-nav-item");
  return (
    <nav ref={nav} aria-label={label} {...props} className={cn("ui-nav", className)}>
      {indicator && <span className="ui-nav-indicator" aria-hidden />}
      {children}
    </nav>
  );
});

export type NavItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** 18px, in one column with the other entries' icons. */
  icon?: ReactNode;
  /** The current entry: `true` where it is the page shown; "parent" where what is shown is one of its sub-entries (Machines,
   *  while a machine's page shows), so the indicator goes to that sub-entry and this one still says it holds it. */
  current?: boolean | "parent";
  /** A sub-entry under its parent (a machine under Machines): shorter, in the small size. */
  sub?: boolean;
  /** Marks after the label that never give way to it (a dot, a badge, a "new" mark); the label gives way first, with an
   *  ellipsis. */
  end?: ReactNode;
};

/* One entry of a Nav: its icon, its label, its marks; a button that shows its section (the caller's `onClick`). An entry never
 * grows past its column. Not current, an `aria-current` of the caller's stays (a step, a location). */
export const NavItem = forwardRef<HTMLButtonElement, NavItemProps>(function NavItem({ icon, current = false, sub = false, end, type = "button", className, children, ...props }, ref) {
  return (
    <button ref={ref} type={type} {...props} className={cn("ui-nav-item", sub && "ui-nav-item--sub", className)}
      aria-current={current === "parent" ? "true" : current ? "page" : props["aria-current"]}>
      {icon}<span>{children}</span>{end}
    </button>
  );
});
