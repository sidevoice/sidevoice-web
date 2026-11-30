import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";
import { Dialog, DialogSurface } from "./Dialog";
import { cn } from "../../lib/cn";
import { translator } from "../../i18n/translator";

/* The question before a destructive action, always the same and always in a modal (operator, 2026-11-30: every
 * confirmation of something destructive is a pop-up, never a line under the row): the question as its title, with what
 * it acts on ("Forget NUC?"); what follows, in a line or two (what is lost, whether it comes back); then Cancel — first,
 * quiet, and where the focus starts — and the action itself, in danger and led by its icon (Unlink, Delete, Stop,
 * Restore). Escape, a press on the scrim and Cancel call it off; focus goes back to what opened it (Dialog). It is read out
 * as an alert dialog, title and consequence together.
 *
 * Drawn always, opened by `open`, so it fades out as it closes; drawn in the page's body, above whatever opened it (a
 * dialog of its own, Settings). While the action runs (`busy`) it stays open: the action shows it is under way, Cancel,
 * Escape and the scrim wait; what went wrong is said in it (its children) for the caller to keep it open.
 * `ConfirmSurface` is the same question drawn in place, without the modal: what the catalogue shows side by side. */

interface ConfirmContent {
  /** The question, with what it acts on: "Forget NUC?". */
  title: ReactNode;
  /** What follows, in a line or two: what is lost, whether it comes back, what stays. */
  children: ReactNode;
  /** The action, named as it was where it started ("Disconnect", "Revoke Phone"), never "OK". */
  confirm: ReactNode;
  /** Its icon, which every destructive action carries: Unlink, Delete, Stop, Restore. */
  icon: ReactNode;
  onConfirm(): void;
  onCancel(): void;
  /** The action under way: it spins, and nothing calls it off meanwhile. */
  busy?: boolean;
  /** What it is doing meanwhile, at the footer's start, said as it changes ("Disconnecting…"). */
  status?: ReactNode;
  /** The action can't run now (during a call): it stays in sight, disabled; what says why is the caller's. */
  confirmDisabled?: boolean;
  /** Cancel's own words where they say more ("Keep it"); "Cancel" by default. */
  cancelLabel?: ReactNode;
}

export interface ConfirmDialogProps extends ConfirmContent {
  open: boolean;
  id?: string;
  className?: string;
}

/** The footer, the same in the modal and in place: what it is doing, Cancel, the action. */
function Actions({ confirm, icon, onConfirm, onCancel, busy = false, status, confirmDisabled = false, cancelLabel, cancel }: Omit<ConfirmContent, "title" | "children"> & { cancel?: RefObject<HTMLButtonElement | null> }) {
  const t = translator();
  return <>
    {status !== undefined && <p className="ui-dialog-reason" role="status">{busy ? status : ""}</p>}
    <Button ref={cancel} variant="ghost" tone="neutral" disabled={busy} onClick={onCancel}>{cancelLabel ?? t("ui.cancel")}</Button>
    <Button variant="danger" loading={busy} disabled={confirmDisabled} onClick={onConfirm}>{icon}{confirm}</Button>
  </>;
}

export function ConfirmDialog({ open, id, className, title, children, ...actions }: ConfirmDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  return createPortal(
    <Dialog open={open} id={id} size="sm" role="alertdialog" className={cn("ui-confirm", className)} titleId={titleId} title={title}
      descriptionId={bodyId} initialFocus={cancel} onClose={actions.busy ? undefined : actions.onCancel} closeOnScrim
      footer={<Actions {...actions} cancel={cancel} />}>
      <div id={bodyId} className="ui-confirm-body">{children}</div>
    </Dialog>, document.body);
}

/** The question drawn in place, as its modal draws it (no scrim, no focus moved): the catalogue's specimens. */
export function ConfirmSurface({ title, children, ...actions }: ConfirmContent) {
  const titleId = useId();
  return <div className="ui-confirm ui-confirm-surface" data-size="sm">
    <DialogSurface titleId={titleId} title={title} onClose={actions.busy ? undefined : actions.onCancel} footer={<Actions {...actions} />}>
      <div className="ui-confirm-body">{children}</div>
    </DialogSurface>
  </div>;
}
