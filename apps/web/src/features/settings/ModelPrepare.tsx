import { useEffect, useId, useState, type ReactNode } from "react";
import { Alert, Badge, Button, ProgressBar, RowPart, RowStack, Text } from "@sidevoice/ui/primitives";
import { DownloadsIcon, RefreshIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import type { ModelBuild } from "@sidevoice/engine";
import { sizeText } from "./ModelSetup";
import { ModelSheet } from "./model-facts";
import "./model-prepare.css";

/* A chosen model made ready on this device, the same block wherever a model is chosen (the first-run setup, Settings):
 * the pickers on top, a line about the choice, then where it stands — to download (its size, said before anything is
 * fetched), downloading (how far, and cancel), being checked and loaded, ready (and its try, all of it in the block),
 * failed (why, and retry). The work in between is one ProgressBar through its steps: the download's bytes of the size
 * (paused once nothing arrives), then the check and the load, each its label over a segment that moves. The status area
 * keeps its height across states, so nothing below it jumps.
 *
 * It only draws a state; what moves it on is the caller's. In Settings a model chosen before it is ready waits, the one in
 * use staying (`pending` says so) and switching once it is; the first-run setup's Continue waits for it. */

export type PrepareStatus = "absent" | "queued" | "downloading" | "verifying" | "loading" | "ready" | "failed";

/** How long a download may show no new bytes before it reads as stalled. The engine gives up on its own after a minute
 * without bytes (sidevoice-engine's download-failed), so this comes first. */
export const STALL_AFTER_MS = 15_000;

/** True once a running download's `fraction` has not moved for STALL_AFTER_MS. Any movement, or the download ending,
 * clears it. */
export function useStalled(running: boolean, fraction: number | null): boolean {
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    if (!running) return;
    const timer = setTimeout(() => setStalled(true), STALL_AFTER_MS);
    return () => clearTimeout(timer);
  }, [running, fraction]);
  return stalled;
}

/** The work in between, as one bar through its steps: the download's bytes of the size where the size is known, else how much
 *  of it; then the check and the load, each its label over a segment that moves. Nothing that arrives for a while holds it
 *  (paused, in the attention colour, saying so). The same wherever a model is made ready: the model's block, the
 *  first-run setup's rows. */
export function PrepareBar({ status, size = null, fraction = null, announce = "enclosing", className }: {
  status: "downloading" | "verifying" | "loading"; size?: number | null; fraction?: number | null; announce?: boolean | "enclosing"; className?: string;
}) {
  const t = translator();
  const downloading = status === "downloading";
  const stalled = useStalled(downloading, fraction);
  return <ProgressBar className={className}
    label={t(downloading ? "voice.prepare.downloading" : status === "verifying" ? "voice.prepare.verifying" : "voice.prepare.loading")}
    value={downloading && fraction != null ? (size ? fraction * size : fraction) : null} max={downloading && size ? size : 1} units={size ? "bytes" : "percent"}
    state={downloading && stalled ? "paused" : "active"} stateText={downloading && stalled ? t("voice.prepare.stalled") : undefined}
    announce={announce} />;
}

/** A download that failed: what it is, why (and what was raw about it, behind Details), and Retry, the only way to download
 *  it again: put away by its ×, the alert leaves it in its place. */
export function PrepareFailure({ model, error, details, onRetry, retryId }: { model: string; error?: string; details?: string; onRetry?: () => void; retryId?: string }) {
  const t = translator();
  const retry = <Button variant="secondary" size="sm" id={retryId} onClick={onRetry}><RefreshIcon />{t("voice.prepare.retry")}</Button>;
  return <Alert tone="danger" live className="model-prepare-alert" title={t("voice.prepare.failed", { model })} details={details}
    action={retry} remains={retry}>{error}</Alert>;
}

export interface ModelPrepareProps {
  /** A line under the status: here, that the model in use stays until this one is ready ("Will switch when ready"). */
  pending?: string;
  /** How it runs (ModelRuntime): after the model is chosen and before its download, since it changes what is downloaded. */
  runtime?: ReactNode;
  /** None while no model is chosen (or the chosen one is not listed): the pickers and their note alone. */
  status: PrepareStatus | null;
  /** The model's name, for what is said about it. */
  model: string;
  /** The family and model pickers; disabled by the block while a download runs. */
  pickers?: (locked: boolean) => ReactNode;
  /** A line about the choice: a note on it (why it does not run here, its quality). */
  meta?: ReactNode;
  /** The languages it supports (ModelLanguages), when it lists some: on the line about the choice, or the spec sheet's
   *  Languages row. */
  languages?: ReactNode;
  /** That it does not speak the language in use, in a region of its own that stays as models are chosen, so choosing
   *  one says it: under the line, hidden with it while a download runs; or at the end of the spec sheet's Languages row. */
  notice?: ReactNode;
  /** Bytes to download, when known; none for a provider's model. */
  size?: number | null;
  /** The build of this device's model it runs as (ModelSetup's `build`): what it takes and where it runs, in its spec
   *  sheet (model-facts.tsx). None for a provider's model, or one with nothing that runs here: it has no sheet. */
  build?: ModelBuild | null;
  /** How far the download is, 0–1; none while not known. */
  fraction?: number | null;
  /** Why it failed, in one sentence; and what was raw about it, behind Details (error-message.ts). */
  error?: string;
  errorDetails?: string;
  /** What a ready model offers beside its state: its try. */
  readyAction?: ReactNode;
  /** Under a ready model's state, in the block: how its try goes and how it went. */
  readyPanel?: ReactNode;
  onDownload?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  id?: string;
  /** Its actions' ids: `<prefix>-download`, `-cancel`, `-retry`. */
  actionIds?: string;
}

export function ModelPrepare({ pending, runtime, status, model, pickers, meta, languages, notice, size = null, build = null, fraction = null, error, errorDetails, readyAction, readyPanel, onDownload, onCancel, onRetry, id, actionIds }: ModelPrepareProps) {
  const actionId = (name: string) => actionIds ? actionIds + "-" + name : undefined;
  const t = translator();
  const hintId = useId();
  const sized = size ? sizeText(size) : "";
  const locked = status === "downloading";
  // A model of this device that runs here has a spec sheet (sidevoice-web#340): Advanced under the pickers, then one
  // card with its languages, hardware, sizes and state, and at its foot what to do about it. Any other keeps the line
  // about the choice, and a status row with its size beside the state.
  const sheet = !!build;
  const note = (ready: boolean): ReactNode => ready
    ? <span className="model-prepare-note">{sized ? t("voice.prepare.onDevice", { size: sized }) : t("voice.prepare.noDownload")}</span>
    : sized && <span className="model-prepare-note">{sized}</span>;
  // The pieces both layouts show: what to do, how far the work is, and a failure.
  const download = <Button variant="primary" size="sm" id={actionId("download")} onClick={onDownload}><DownloadsIcon />{t("voice.prepare.download")}</Button>;
  const cancel = <Button size="sm" variant="secondary" id={actionId("cancel")} onClick={onCancel}>{t("voice.prepare.cancel")}</Button>;
  const working = locked || status === "verifying" || status === "loading";
  // Inside the status row's live region (or the sheet's Status row), which says each step: the bar adds its quarters and its
  // stall there, one region speaking.
  const bar = working && <PrepareBar className="model-prepare-bar" status={status} size={size} fraction={fraction} />;
  const failed = <PrepareFailure model={model} error={error} details={errorDetails} onRetry={onRetry} retryId={actionId("retry")} />;
  // In the sheet: its state — the bar while it works; a failed download is still not downloaded — and what to do about
  // it, at its foot.
  const sheetState = status === "ready" ? <Badge appearance="plain" status="connected">{t("voice.prepare.badge.ready")}</Badge>
    : working ? bar
    : <Badge appearance="plain" status="disconnected">{t(status === "queued" ? "voice.prepare.badge.queued" : "voice.prepare.badge.absent")}</Badge>;
  const sheetFooter = status === "absent" ? download
    : status === "downloading" ? cancel
    : status === "failed" ? failed
    : status === "ready" ? readyAction : null;
  return (
    <RowStack className="model-prepare" id={id} data-status={status}>
      {pickers && <RowStack className="model-prepare-pickers" aria-describedby={locked ? hintId : undefined}>{pickers(locked)}</RowStack>}
      {locked && pickers && <RowPart joined className="model-prepare-meta"><Text size="sm" id={hintId}>{t("voice.prepare.lockedHint")}</Text></RowPart>}
      {sheet ? <>
        {runtime}
        {/* The note and the sheet stay while a download runs: the pickers' hint is a line of its own. A note is not a
            language: it is a line of its own, above the sheet. */}
        {meta && <RowPart joined={!runtime} className="model-prepare-meta"><Text size="sm">{meta}</Text></RowPart>}
        {status && <ModelSheet joined={!runtime || !!meta} build={build!} languages={languages} notice={notice} installed={status === "ready"} state={sheetState} footer={sheetFooter} t={t} />}
      </> : <>
        {!locked && (meta || languages) && <RowPart joined className="model-prepare-meta"><Text size="sm">{meta}{meta && languages && " · "}{languages}</Text></RowPart>}
        {/* In a part of its own, so what follows is divided from what is above; hidden while it has nothing to say. */}
        {!locked && notice && <RowPart joined className="model-prepare-notice-part">{notice}</RowPart>}
        {runtime}
      </>}
      {!sheet && status && <RowPart joined={!runtime} className="model-prepare-status" role={status === "failed" ? undefined : "status"} aria-live="polite">
        {status === "absent" && <>
          <div className="model-prepare-state"><Badge appearance="plain" status="disconnected">{t("voice.prepare.badge.absent")}</Badge>{note(false)}</div>
          {download}
        </>}
        {/* Asked for already, by the setup: it starts when the download before it ends, so there is nothing to start. */}
        {status === "queued" && <div className="model-prepare-state"><Badge appearance="plain" status="disconnected">{t("voice.prepare.badge.queued")}</Badge>{note(false)}</div>}
        {bar}
        {locked && cancel}
        {status === "ready" && <>
          <div className="model-prepare-state">
            {note(true)}
            <Badge appearance="plain" status="connected">{t("voice.prepare.badge.ready")}</Badge>
          </div>
          {readyAction}
        </>}
        {status === "failed" && failed}
      </RowPart>}
      {status === "ready" && readyPanel && <RowPart>{readyPanel}</RowPart>}
      {pending && status !== "ready" && <RowPart joined><Text className="model-prepare-pending" size="sm" announce="polite">{pending}</Text></RowPart>}
    </RowStack>
  );
}
