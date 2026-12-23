import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ForwardedRef, type PropsWithChildren, type ReactNode, type RefObject } from "react";
import { IconButton } from "./IconButton";
import { cn } from "../lib/cn";
import { useDialogFocusReturn } from "../lib/focus-return";
import { CloseIcon } from "../icons/Icons";
import { OverlayPortalProvider } from "./Tooltip";
import { uiText } from "../text";

/* A dialog, and the full-screen page that is the same thing on a bigger stage (Settings, the first-run setup): a head
 * with its title and close, a body that alone scrolls, and a footer that stays in sight. `DialogSurface` is that
 * frame without the modal around it — what the catalogue shows, and what both kinds wear. */

interface SurfaceProps extends PropsWithChildren {
  titleId: string;
  title: ReactNode;
  eyebrow?: ReactNode;
  /** What it is about in a line, first in its body (and read out with the title as it opens, unless `descriptionId` names
   *  something else): its id is the title's with `-description`. */
  description?: ReactNode;
  /** Something before the title: the brand's mark, a back button. */
  leading?: ReactNode;
  footer?: ReactNode;
  /** What the footer says at its start, before its buttons (a key being tested): a polite live region in the small muted size,
   *  there (empty) from the start so that a change is read out, and taking no room while it is empty. */
  status?: ReactNode;
  closeId?: string;
  /** No close button when absent (a step that must be finished), unless `closeable`: a close whose click the runtime
   *  binds itself, by `closeId`. */
  onClose?: () => void;
  closeable?: boolean;
  /** The body's own layout takes the whole space (a nav beside the content): no padding of its own. */
  flush?: boolean;
  /** The text of the close button, for the title when it is not plain text. */
  closeLabel?: string;
  /** Focus can be put on the title (never by Tab): a page whose content changes under the one header says where it is. */
  titleFocusable?: boolean;
}

/** The id of a dialog's line of description (`description`). */
const descriptionOf = (titleId: string) => titleId + "-description";

export function DialogSurface({ titleId, title, eyebrow, description, leading, footer, status, closeId, onClose, closeable = false, flush = false, closeLabel, titleFocusable = false, children }: SurfaceProps) {
  const t = uiText;
  return (
    <div className="ui-dialog-surface">
      <header className="ui-dialog-head">
        {leading}
        <div className="ui-dialog-titles">
          {eyebrow && <span className="ui-dialog-eyebrow">{eyebrow}</span>}
          <h2 className="ui-dialog-title" id={titleId} tabIndex={titleFocusable ? -1 : undefined}>{title}</h2>
        </div>
        {/* A close bound outside React (`closeable`, no `onClose`) keeps the handler set on it: its tooltip gives React no press. */}
        {(onClose || closeable) && <IconButton id={closeId} className="ui-dialog-close" label={closeLabel ?? (typeof title === "string" ? t("ui.closeNamed", { name: title }) : t("ui.close"))}
          onClick={onClose} boundClick={!onClose}><CloseIcon /></IconButton>}
      </header>
      <div className={cn("ui-dialog-body", flush && "ui-dialog-body--flush")}>
        {description && <p className="ui-dialog-description" id={descriptionOf(titleId)}>{description}</p>}
        {children}
      </div>
      {(footer || status !== undefined) && <footer className="ui-dialog-foot">
        {status !== undefined && <p className="ui-dialog-reason ui-dialog-status" role="status">{status}</p>}
        {footer}
      </footer>}
    </div>
  );
}

/** A surface drawn in place rather than in a modal (the catalogue's specimens), with the card a small dialog is: its
 *  width, corner and shadow. */
export function DialogInPlace({ children }: { children: ReactNode }) {
  return <div className="ui-confirm-surface">{children}</div>;
}

interface DialogBase extends SurfaceProps {
  id?: string;
  /** Its name when its title is not (a page whose title says the level it shows rather than the page): read in place of the
   *  title. */
  label?: string;
  /** `dialog`: a card over the page; `page`: the whole screen. Below 640px both are the whole screen. */
  layout?: "dialog" | "page";
  /** A page with a plane at its start side (Settings' sections): from 768px its head stands over that plane alone, in its
   *  colour, and the page beside it starts at the top. */
  sideHead?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  /** `alertdialog`: a question that interrupts what the person was doing (a destructive action's confirmation), read out
   *  with what it says (`descriptionId`). */
  role?: "dialog" | "alertdialog";
  /** The id of what it says besides its title (a question's consequence): read out with the title as it opens. */
  descriptionId?: string;
}

/** Shown or not, as React says. */
type Controlled = {
  open: boolean;
  /** What takes the focus as it opens (the field to type in, a question's Cancel) rather than the first thing in it. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** A press on the scrim around it closes it as its close would: for a question that a press outside only calls off.
   *  Never where it has no close. */
  closeOnScrim?: boolean;
};
/** `open="external"`: a script outside React opens and closes it, by its `id` (`showModal()`, `close()`), and Escape is the
 *  browser's own close request: it is always drawn, closed or not, and nothing here opens it, closes it or holds its close
 *  requests back. What it gets focus on, and whether a press around it closes it, are that script's. */
type External = { open: "external"; initialFocus?: never; closeOnScrim?: never };

type DialogProps = DialogBase & (Controlled | External);

/** The longest of a computed transition list ("0.15s, 150ms"), in ms. */
function longest(durations: string) {
  return Math.max(0, ...durations.split(",").map((value) => parseFloat(value) * (/ms\s*$/.test(value) ? 1 : 1000)).filter(Number.isFinite));
}

/** The dialog element, to the caller's ref as well as this one's. */
function useBothRefs(ref: ForwardedRef<HTMLDialogElement>) {
  const [node, setNode] = useState<HTMLDialogElement | null>(null);
  const set = useCallback((element: HTMLDialogElement | null) => {
    setNode(element);
    if (typeof ref === "function") ref(element); else if (ref) ref.current = element;
  }, [ref]);
  return [node, set] as const;
}

export const Dialog = forwardRef<HTMLDialogElement, DialogProps>(function Dialog(props, ref) {
  return props.open === "external" ? <ExternalDialog {...props} ref={ref} /> : <ControlledDialog {...props} ref={ref} />;
});

/** Opened and closed outside React (`open="external"`): its frame always drawn, the browser's own close requests left alone. */
const ExternalDialog = forwardRef<HTMLDialogElement, DialogBase & External>(function ExternalDialog({ open: _external, initialFocus: _focus, closeOnScrim: _scrim, id, layout = "dialog", sideHead, size = "md", className, label, onClose, role, descriptionId, ...surface }, ref) {
  const [node, setNode] = useBothRefs(ref);
  // Closed, or gone while open: focus back on what opened it (focus-return.ts).
  useDialogFocusReturn(node);
  return (
    <dialog ref={setNode} id={id} className={cn("ui-dialog", className)} data-layout={layout} data-side-head={sideHead || undefined} data-size={size} aria-labelledby={label ? undefined : surface.titleId} aria-label={label}
      role={role === "alertdialog" ? role : undefined} aria-describedby={descriptionId ?? (surface.description ? descriptionOf(surface.titleId) : undefined)}>
      <OverlayPortalProvider container={node}><DialogSurface {...surface} onClose={onClose} /></OverlayPortalProvider>
    </dialog>
  );
});

const ControlledDialog = forwardRef<HTMLDialogElement, DialogBase & Controlled>(function ControlledDialog({ id, open, layout = "dialog", sideHead, size = "md", className, label, onClose, initialFocus, role, descriptionId, closeOnScrim = false, ...surface }, ref) {
  const [node, setNode] = useBothRefs(ref);
  // Drawn while open, and as it closes for as long as its way out lasts (styles/components.css: the card fades and shrinks as the scrim
  // fades), with what it said last: what it was about may be gone already (the device revoked). Where nothing moves (no
  // transition: reduced to none, a test's DOM) it goes with the close.
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  const said = useRef({ surface, onClose });
  useLayoutEffect(() => { if (open) said.current = { surface, onClose }; });
  // Where the press on the scrim started: a press that began in the card and ended outside it (selecting its text) is not one.
  const pressed = useRef<EventTarget | null>(null);
  // When it opened: the second press of a double one on what opened it lands on the scrim, and is not a press on it.
  const openedAt = useRef(0);
  // Closed, or gone while open: focus back on what opened it (focus-return.ts).
  useDialogFocusReturn(node);
  useEffect(() => {
    if (!node) return;
    // Where a browser has no modal dialog (an old engine, a test's DOM), it is shown open all the same.
    if (open && !node.open) {
      typeof node.showModal === "function" ? node.showModal() : node.setAttribute("open", "");
      openedAt.current = performance.now();
      initialFocus?.current?.focus();
    }
    // Closed by the browser first (a close request it doesn't let be put off): nothing left to fade.
    if (!open && !node.open) { setDrawn(false); return; }
    if (!open && node.open) {
      typeof node.close === "function" ? node.close() : node.removeAttribute("open");
      // Only a card has a way out of its own (a page goes as it is): it stays while the dialog's own transition lasts.
      const leaving = layout === "dialog" ? longest(getComputedStyle(node).transitionDuration || "0s") : 0;
      if (!leaving) { setDrawn(false); return; }
      const timer = window.setTimeout(() => setDrawn(false), leaving);
      return () => window.clearTimeout(timer);
    }
  }, [node, open]);
  return (
    <dialog ref={setNode} id={id} className={cn("ui-dialog", className)} data-layout={layout} data-side-head={sideHead || undefined} data-size={size} aria-labelledby={label ? undefined : surface.titleId} aria-label={label}
      role={role === "alertdialog" ? role : undefined} aria-describedby={descriptionId ?? (surface.description ? descriptionOf(surface.titleId) : undefined)}
      // Closing, it is drawn a moment more but no longer pressed: its footer is the one it had, a second press on it a
      // second confirm.
      inert={!open || undefined}
      // Its own: a cancel doesn't bubble, but React carries it up through a portal to a dialog this one is drawn from
      // (the setup, which would put itself off).
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose?.(); }}
      // Escape is this dialog's: React would carry its key up through a portal to whatever drew it (the setup, which
      // stops every Escape at the key, and with it this dialog's own close). With no close (a step to finish, something
      // under way that can't be called off), it is stopped at the key: a browser closes a modal anyway after a few
      // cancelled Escapes.
      onKeyDown={(event) => { if (event.key !== "Escape") return; event.stopPropagation(); if (!onClose) event.preventDefault(); }}
      // The scrim is the dialog itself around its card: a press that starts and ends there.
      onPointerDown={(event) => { pressed.current = event.target; }}
      onClick={(event) => {
        const scrim = event.target === event.currentTarget && pressed.current === event.currentTarget;
        pressed.current = null;
        // A pointer's press just after it opened is the second half of the press that opened it (a key's has no detail).
        const settling = event.detail > 0 && performance.now() - openedAt.current < 300;
        if (scrim && closeOnScrim && open && !settling) onClose?.();
      }}>
      <OverlayPortalProvider container={node}>
        {(open || drawn) && (open ? <DialogSurface {...surface} onClose={onClose} /> : <DialogSurface {...said.current.surface} onClose={said.current.onClose} />)}
      </OverlayPortalProvider>
    </dialog>
  );
});
