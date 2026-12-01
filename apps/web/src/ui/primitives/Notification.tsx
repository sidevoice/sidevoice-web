import { useEffect, useLayoutEffect, useReducer, useRef, useState, type ComponentPropsWithRef, type ComponentPropsWithoutRef, type ReactNode, type RefObject } from "react";
import { cn } from "../lib/cn";
import { returnFocus } from "../lib/focus-return";
import { translator } from "../../i18n/translator";
import { IconButton } from "./IconButton";
import { CheckIcon, CloseIcon, InfoIcon } from "../icons/Icons";
import { prefersReducedMotion } from "./menu-motion";
import { Truncate } from "./Truncate";

/* A notification (R2 §14, V1): something said outside the page's flow that the person may act on and put away — the update
 * notice, today the only one. Not an Alert: an Alert is in the flow, beside what it is about (an error is always an Alert,
 * never only a notification, which is far from its cause). A raised surface, not tinted — the popover's: white, a hairline
 * and the menu's shadow — with its icon in its tone, its words, at most one action (a secondary sm Button with its icon) and
 * a ×. A pill while it is one line; a 14px card where it may take two (a phone, `lines={2}`) or says a title over a body. It
 * comes in dropping 8px as it fades in (220ms, decelerating) and leaves 4px up as it fades out (150ms, accelerating, about
 * 70% of the way in); where the page holds still (data-motion="still"), it only fades, quicker. Under reduced motion the
 * page cuts every animation short (app.css), so it comes and goes at once.
 * Its layer is --sv-z-notification (above popovers and menus, under tooltips) where it is placed in the page's own layer;
 * placed inside the page, under its own anchor, the anchor's layer is the one that counts.
 *
 * Where it hangs is the caller's: it sits in a NotificationRegion, which the caller places and keeps in the page — the
 * landmark named "Notifications" and its polite live region, there before anything is said in it. It never takes focus,
 * and an actionable one never goes by itself (WCAG 2.2.1): it goes when its × is pressed or what it says is over
 * (useNotificationPresence holds it while it leaves, and moves on focus that was in it). */

export type NotificationTone = "accent" | "neutral" | "positive";

/** How long a notification takes to go: its way out, and the fade that is all of it where the page holds still. */
export const NOTIFICATION_LEAVE_MS = 150;
export const NOTIFICATION_LEAVE_QUIET_MS = 100;

type NotificationOwn = {
  /** Its icon's colour: accent (an update, information), neutral, positive (done). Never amber or red: a problem is an Alert. */
  tone?: NotificationTone;
  /** Its own icon instead of the tone's (an update's), drawn at 16px. */
  icon?: ReactNode;
  /** A title over its words (semibold); with one, it is a card. */
  title?: ReactNode;
  /** What it says: one line, cut short before its action (two at most with `lines={2}`); the whole of it stays in the page
   *  for assistive tech, and is the line's tooltip while it is cut short on one line (Truncate). */
  children?: ReactNode;
  /** At most one: a secondary sm Button with its icon (backing out — Cancel download — a neutral ghost). */
  action?: ReactNode;
  /** A × at its end (an IconButton xs), named `dismissLabel` (by default "Close notice"). */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** 2: its words may wrap to a second line before they are cut (a phone's width), and it is a card. */
  lines?: 1 | 2;
  /** Going: its way out, out of reach (inert). useNotificationPresence says when. */
  leaving?: boolean;
  /** The id of what it says, for its action to read as its description (`aria-describedby`). */
  messageId?: string;
};

export type NotificationProps = NotificationOwn & Omit<ComponentPropsWithRef<"div">, keyof NotificationOwn>;

export function Notification({ tone = "accent", icon, title, children, action, onDismiss, dismissLabel, lines = 1, leaving = false, messageId, className, ...props }: NotificationProps) {
  const t = translator();
  const Tone = tone === "positive" ? CheckIcon : InfoIcon;
  const card = lines === 2 || (!!title && !!children);
  return (
    <div className={cn("ui-notification", className)} data-tone={tone} data-lines={card ? 2 : 1} data-action={action ? "" : undefined}
      data-leaving={leaving || undefined} inert={leaving || undefined} {...props}>
      <span className="ui-notification-icon" aria-hidden="true">{icon ?? <Tone size={16} />}</span>
      <div className="ui-notification-message" id={messageId}>
        {title && <p className="ui-notification-title">{title}</p>}
        {children && <Truncate><p className="ui-notification-text">{children}</p></Truncate>}
      </div>
      {action && <div className="ui-notification-action">{action}</div>}
      {onDismiss && <IconButton size="xs" label={dismissLabel ?? t("ui.closeNotice")} className="ui-notification-dismiss" onClick={() => {
        onDismiss();
        // Gone with its × and nothing held it while it left (useNotificationPresence moves focus on itself): the focus it
        // held, lost to the page's body, goes on to the page's main region.
        requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) returnFocus(); });
      }}><CloseIcon /></IconButton>}
    </div>
  );
}

/** Where notifications are said: a landmark named "Notifications" (a screen reader's landmarks list and F6 reach it), and in
 *  it a polite live region (`role="status"`) that is in the page before anything is said in it — one that arrives with its
 *  words is not reliably read out, so what it holds goes in on the commit after its own. Only what is added or changed is
 *  read (`aria-atomic` false): a notification as it arrives, then the words it changes to. The caller places it (it lays out
 *  nothing of its own) and keeps it in the page while nothing is shown. */
export function NotificationRegion({ label, className, children, ...props }: { label?: string; children?: ReactNode } & Omit<ComponentPropsWithoutRef<"section">, "children">) {
  const t = translator();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <section aria-label={label ?? t("ui.notifications")} className={cn("ui-notification-region", className)} {...props}>
      <div role="status" aria-atomic="false" className="ui-notification-live">{ready ? children : null}</div>
    </section>
  );
}

/** How long it is held as it goes: at once under reduced motion (app.css cuts every animation to nothing, and an invisible
 *  notice held there would be a ghost); the fade where the page holds still otherwise (prefersReducedMotion says either);
 *  its way out else. */
function leaveMs() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return 0;
  return prefersReducedMotion() ? NOTIFICATION_LEAVE_QUIET_MS : NOTIFICATION_LEAVE_MS;
}

/** `item` while it is shown, or the one just gone while it leaves (`leaving`): NOTIFICATION_LEAVE_MS, its way out (the
 *  quicker fade where the page holds still; at once under reduced motion); `instant`, for what has no way out (an inline Alert), the moment it takes to
 *  move focus on. Focus that was in it as it goes moves on to the page's main region (lib/focus-return), never to nothing.
 *  `box`: the element it is drawn in. Another item arriving while one leaves is shown at once. */
export function useNotificationPresence<Item>(item: Item | null, box: RefObject<HTMLElement | null>, { instant = false }: { instant?: boolean } = {}) {
  const last = useRef<Item | null>(null);
  const [, gone] = useReducer((n: number) => n + 1, 0);
  if (item !== null) last.current = item;
  const leaving = item === null && last.current !== null;
  useLayoutEffect(() => {
    if (!leaving) return;
    if (box.current?.contains(document.activeElement)) returnFocus();
    const timer = setTimeout(() => { last.current = null; gone(); }, instant ? 0 : leaveMs());
    return () => clearTimeout(timer);
  }, [leaving, box, instant]);
  return { item: item ?? last.current, leaving };
}
