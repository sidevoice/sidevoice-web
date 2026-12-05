import { useContext, useEffect, useId, useState } from "react";
import { Alert, Button, ProgressBar, Segmented, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { DownloadsIcon, RefreshIcon, RestartIcon } from "@sidevoice/ui/icons";
import { host } from "../../host";
import { RoomStoreContext } from "../../state/room-store";
import { updaterFailure } from "../settings/error-message";
import { AppIcon, ServiceBadge } from "../settings/service-version";
import { translator, type Translate } from "../../i18n/translator";
import { UPDATE_PLACE, useAppUpdate } from "./useUpdates";
import type { UpdateMode, UpdaterStatus } from "../../host";
import "./updates.css";

/** Whether the app's update, as `status` says it, has a button in its row: Download (an update available, as the app
 *  says it: whichever mode, so a download the app stopped is never left without one), Cancel (downloading) or Restart
 *  to update (ready). */
function hasAction(status: UpdaterStatus | null, can: ReturnType<typeof useAppUpdate>["can"]) {
  if (status?.state === "ready") return can.restart;
  return status?.state === "available" && can.download;
}

/** The app on this computer, in Settings › Updates (a release's updater; none, nothing), top to bottom: Updates,
 *  automatic or manual, as the app keeps it; the app's row — its icon, its name and its version (Version 0.3.0), with Up
 *  to date once a check says so (a check went through and the app is idle), Checking… while the person's check runs —
 *  and Check for updates; then, only while a newer version waits, one line with just
 *  the new version and its one action (UPDATE_PLACE `app`, where a landing focuses): Sidevoice 0.4.0 available ·
 *  Download (a check never downloads in manual; automatic's download starts by itself), Sidevoice 0.4.0 ·
 *  Downloading… with its progress in the line and a Cancel, Sidevoice 0.4.0 ready · Restart to update, in either mode, only ever
 *  pressed by the person; a download or an install that failed, said under it, with Retry download. Each version is
 *  said once: the installed one on its line, the new one on its own. What the person's own check found shows each step;
 *  one the app found by itself shows only as `inView` has it (automatic: downloading, to cancel, and ready). The
 *  service is not part of it: the app updates it by itself, and its own card says where it stands. Each part shows where
 *  the app has the method for it. A check that finds none says so to a screen reader too. */
export function AppUpdateSettings() {
  const t = translator();
  const store = useContext(RoomStoreContext);
  const update = useAppUpdate();
  const [busy, setBusy] = useState<"check" | "download" | "cancel" | "restart" | null>(null);
  const [modeFailed, setModeFailed] = useState(false);
  // A call of this page's that failed; and whether the person's own check found nothing.
  const [failure, setFailure] = useState<unknown>(null);
  const [upToDate, setUpToDate] = useState(false);
  // The person's calls, counted: a check that fails again with the same words is said again (its alert drawn anew).
  const [calls, setCalls] = useState(0);
  const { status, mode, can, checkedAt, inView } = update;
  // What the app says next replaces what a call of this page's said.
  useEffect(() => { setFailure(null); }, [status?.state]);
  if (!update.updater) return null;

  function change(next: UpdateMode) {
    setModeFailed(false);
    void update.setMode(next).catch(() => setModeFailed(true));
  }
  async function act(action: "check" | "download" | "cancel" | "restart") {
    if (busy) return;
    setFailure(null); setUpToDate(false); setCalls((n) => n + 1);
    setBusy(action);
    try {
      if (action === "restart") { await update.restart(); return; }
      if (action === "cancel") { await update.cancel(); return; }
      const next = action === "check" ? await update.check() : await update.download();
      if (action !== "check" || !next || next.error) return;
      if (next.state === "idle") setUpToDate(true);
      // Found one with a button in its line: there, in view and focused.
      else if (hasAction(next, can)) store?.patch({ settingsFocus: UPDATE_PLACE.app });
    } catch (reason) { setFailure(reason); }
    finally { setBusy(null); }
  }
  // An update the app is fetching by itself, unasked, says nothing here — nor what failed of it; a failed check does.
  const unseen = !!status && status.state !== "idle" && !inView;
  const said = status?.error && (!unseen || status.error.code === "update-check-failed") ? status.error : null;
  const error = failure ?? said ?? null;
  const code = (error as { code?: unknown } | null)?.code;
  const found = inView;
  // A download or an install that failed is its line's to say; a check that failed, the check's.
  const rowError = found && (code === "update-download-failed" || code === "update-install-failed" || code === "update-cancel-failed") ? error : null;
  const checkError = rowError ? null : error;
  const checking = busy === "check" || update.checking;
  // Up to date once a check went through, while nothing waits and nothing failed.
  const upToDateNow = status?.state === "idle" && !status.error && checkedAt != null && !checkError;
  const installed = host().identity.build?.version || null;
  return <>
    {can.mode && mode && <div className="app-update-setting">
      <span className="app-update-setting-copy"><Text as="span" className="host-status-login-label">{t("updates.mode")}</Text>
        <Text as="span" tone="muted" className="app-update-mode-hint">{t(mode === "manual" ? "updates.mode.manualHint" : "updates.mode.automaticHint")}</Text>
        {modeFailed && <Text as="span" tone="danger" announce="assertive" className="host-status-error">{t("updates.modeFailed")}</Text>}</span>
      <Segmented size="sm" label={t("updates.mode")} value={mode} onChange={change}
        items={[{ value: "automatic", label: t("updates.mode.automatic") }, { value: "manual", label: t("updates.mode.manual") }]} />
    </div>}
    <div className="app-update-settings">
      {/* The app installed, in its row: where a landing goes while no newer one waits. */}
      <div id={found ? undefined : UPDATE_PLACE.app} className="app-update-setting app-update-installed" data-settings-row="">
        <AppIcon />
        <span className="app-update-installed-text">
          <Text as="span" size="md" tone="default" className="app-update-installed-label">{t("settings.updates.one")}</Text>
          {(installed || checking) && <Text as="span" size="sm" className="app-update-installed-description">{[installed && t("settings.updates.version", { version: installed }), checking && t("updates.checking")].filter(Boolean).join(" · ")}</Text>}
          {/* Only while nothing was found since: one the app found by itself later is not up to date. */}
          {upToDate && status?.state === "idle" && <VisuallyHidden announce="polite">{t("updates.upToDate")}</VisuallyHidden>}
        </span>
        {!checking && upToDateNow && <ServiceBadge kind="current" t={t} />}
        {can.check && <Button size="sm" variant="ghost" loading={checking} onClick={() => void act("check")}>{t("updates.check")}</Button>}
      </div>
      {!!checkError && <Alert key={`${calls}:${checkedAt ?? ""}`} tone="danger" live className="app-update-failure" failure={updaterFailure(checkError, { t })} />}
      {/* A newer version, once found. */}
      {found && <AppUpdateRow status={found} can={can} busy={busy} error={rowError} act={(action) => void act(action)} t={t} />}
    </div>
  </>;
}

/** The new version's line: Sidevoice 0.4.0 available; Sidevoice 0.4.0 · Downloading… (manual's after Download, or
 *  automatic's, what the person's check found: it downloads by itself); Sidevoice 0.4.0 ready. Where the app says no
 *  number for it, what it can. */
function rowWords(status: UpdaterStatus, moving: boolean, t: Translate) {
  const version = status.version ?? "";
  if (status.state === "ready") return version ? t("updates.row.ready", { version }) : t("updates.row.readyOne");
  if (moving) return version ? t("updates.row.downloading", { version }) : t("updates.row.downloadingOne");
  return version ? t("updates.row.available", { version }) : t("updates.row.availableOne");
}

/** The app's update once found, on one line with its one action: Sidevoice 0.4.0 available · Download (or Retry
 *  download), its words its description; Sidevoice 0.4.0 · Downloading… with its progress in the line and a Cancel,
 *  after which it is available again, with its Download, in either mode; Sidevoice 0.4.0 ready · Restart to update; what failed under it. The line is where a
 *  landing goes. */
function AppUpdateRow({ status, can, busy, error, act, t }: { status: UpdaterStatus;
  can: ReturnType<typeof useAppUpdate>["can"]; busy: "check" | "download" | "cancel" | "restart" | null; error: unknown;
  act: (action: "download" | "cancel" | "restart") => void;
  t: Translate }) {
  const downloadFailed = (error as { code?: unknown } | null)?.code === "update-download-failed" || status.error?.code === "update-download-failed";
  const progress = status.progress == null ? null : Math.max(0, Math.min(1, status.progress));
  const copyId = useId();
  const moving = status.state === "downloading";
  const button = status.state === "ready" ? can.restart && <Button size="sm" variant="primary" loading={busy === "restart"} aria-describedby={copyId}
      onClick={() => act("restart")}><RestartIcon />{t("updates.action.restartAll")}</Button>
    : status.state === "available" && hasAction(status, can) ? <Button size="sm" variant="primary" loading={busy === "download"}
        aria-describedby={copyId} onClick={() => act("download")}>{downloadFailed ? <RefreshIcon /> : <DownloadsIcon />}{t(downloadFailed ? "updates.action.retryDownload" : "updates.action.download")}</Button>
      : status.state === "downloading" ? <Button size="sm" variant="secondary" loading={busy === "cancel"} aria-describedby={copyId}
        onClick={() => act("cancel")}>{t("updates.action.cancelDownload")}</Button>
      : null;
  const copy = rowWords(status, moving, t);
  // Downloading, its words are the bar's label, its percentage the bar's value (ProgressBar), Cancel beside them. A percentage,
  // not bytes: the app's updater reports a fraction alone (UpdaterStatus.progress), nothing measurable to say.
  return (
    <div id={UPDATE_PLACE.app} className="update-action-row" data-settings-row="" data-state={status.state}>
      <div className="update-action">
        {moving ? <ProgressBar className="app-update-progress" labelId={copyId} label={copy} value={progress} />
          : <Text as="span" weight="medium" id={copyId} className="update-action-copy">{copy}</Text>}
        {button}
      </div>
      {!!error && <Alert tone="danger" live className="app-update-error" failure={updaterFailure(error, { t })} />}
    </div>
  );
}
