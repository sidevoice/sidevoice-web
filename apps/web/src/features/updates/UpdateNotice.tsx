import { useContext, useEffect, useId, useLayoutEffect, useReducer, useRef, useState, type RefObject } from "react";
import { Truncate } from "../../components/ui/Truncate";
import { Button } from "../../components/ui/Button";
import { UpdateIcon } from "../../components/ui/Icons";
import { Alert } from "../../components/ui/Alert";
import { returnFocus } from "../../lib/focus-return";
import { NARROW_QUERY, useMedia } from "../../state/call-layout";
import { RoomStoreContext } from "../../state/room-store";
import { updaterFailure } from "../settings/error-message";
import { translator, type Translate } from "../../i18n/translator";
import { openSettings } from "../settings/open-settings";
import { UPDATE_PLACE, useUpdates } from "./useUpdates";
import type { UpdaterStatus } from "../../host";
import "./updates.css";

/* Where the room says an update waits, on a desktop (a phone has none: its page picks up a new version when next
 * opened): a slim bar hanging from the window's top, over nothing of the stage (decided: the update-notice variant is gone, and a
 * value still stored for it changes nothing). It says this
 * computer's most pressing update and its action, then × — the desktop app's (manual: Version 0.4.0 available · Download once a check found one;
 * either mode, while it downloads: Sidevoice 0.4.0 · Downloading… · Cancel; automatic: nothing otherwise, it downloads by itself; once downloaded: Sidevoice 0.4.0 is ready · Restart to
 * update; nothing while the person's own check runs: appUpdateShown), the page's (Reload). Only this computer's: a
 * machine elsewhere that is out of date has its page's notice in Settings, never the room's. This computer's service is
 * updated by the app itself, in the background: it has no notice of its own. Restarting is only ever the
 * person's press. × hides it until a newer version, until the app says none waits, or until the app restarts. Never the
 * voice's colour, which is the agents' waiting. */

type Notice =
  | { key: string; kind: "app"; status: UpdaterStatus }
  | { key: string; kind: "web" };

/** This computer's updates waiting, most pressing first, with what acting on each takes: the app's, then the page's.
 *  A remote machine's is not one of them: Settings › Updates says it, in its row. */
function useNotices() {
  const t = translator();
  const { items, app, appUpdate } = useUpdates();
  const notices: Notice[] = [];
  if (app) notices.push({ key: `app:${app.state}:${app.version ?? ""}`, kind: "app", status: app });
  if (items.some((item) => item.kind === "web")) notices.push({ key: "web", kind: "web" });
  return { notices, appUpdate, t };
}
type Notices = ReturnType<typeof useNotices>;

/** What a notice says: the app's update with its version (available, ready), the page's new version. */
function noticeText(notice: Notice, t: Translate) {
  if (notice.kind === "app") {
    const { state, version } = notice.status;
    if (state === "ready") return version ? t("updates.notice.ready", { version }) : t("updates.notice.readyOne");
    if (state === "downloading") return version ? t("updates.row.downloading", { version }) : t("updates.row.downloadingOne");
    return version ? t("updates.available", { version }) : t("updates.availableOne");
  }
  return t("updates.web");
}

/** A download or an install that failed, as the app says it; a failed check is Updates' to say. */
const appFailure = (status: UpdaterStatus) => status.error && status.error.code !== "update-check-failed" ? status.error : null;

/** An update's action: its words, what it does, where it lands instead when it is done in Settings › Updates
 *  (`land`), and whether it backs out of what is under way (`back`: Cancel download). */
type Action = { label: string; run: () => Promise<unknown> | void; land?: string; aria?: string; back?: boolean };

/** What acting on `notice` takes where it is said: the app's Restart to update (ready) or Download (manual, or a
 *  download that failed, as Retry download), the page's Reload; else See updates, landing on the app's row. */
function noticeAction(notice: Notice, data: Notices, store: Parameters<typeof openSettings>[1]): Action {
  const { appUpdate, t } = data;
  if (notice.kind === "app") {
    const { state, error } = notice.status;
    if (state === "downloading") return { label: t("updates.action.cancelDownload"), run: () => appUpdate.cancel(), back: true };
    const downloadFailed = error?.code === "update-download-failed";
    if (state === "ready" && appUpdate.can.restart) return { label: t("updates.notice.restart"), run: () => appUpdate.restart() };
    if (state === "available" && appUpdate.can.download && (appUpdate.mode === "manual" || downloadFailed || appUpdate.cancelled)) return {
      label: t(downloadFailed ? "updates.action.retryDownload" : "updates.action.download"), run: () => appUpdate.download() };
  } else if (notice.kind === "web") return { label: t("updates.reload"), aria: t("updates.reloadNamed"), run: () => window.sidevoiceActions?.reloadToUpdate?.() };
  const place = UPDATE_PLACE.app;
  return { label: t("settings.updates.see"), run: () => openSettings({ section: "updates", focus: place }, store), land: place };
}

/** A notice's action, run where it is said: busy while it runs, what failed (its own call's, or the app's download or
 *  install), cleared as the app moves on. */
function useNoticeAct(notice: Notice, data: Notices) {
  const store = useContext(RoomStoreContext);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const action = noticeAction(notice, data, store);
  // What the app says next replaces what this said of its last call.
  const state = notice.kind === "app" ? notice.status.state : null;
  useEffect(() => { setFailure(null); }, [state]);
  async function act() {
    if (busy) return;
    setFailure(null);
    if (action.land) { action.run(); return; }
    setBusy(true);
    try { await action.run(); } catch (reason) { setFailure(reason); } finally { setBusy(false); }
  }
  return { action, busy, error: failure ?? (notice.kind === "app" ? appFailure(notice.status) : null), act };
}

/** One update, said on one line, its words cut short before its action, which reads them as its description; what
 *  failed under it, over the room too. */
function NoticeLine({ notice, data }: { notice: Notice; data: Notices }) {
  const { t } = data;
  const { action, busy, error, act } = useNoticeAct(notice, data);
  const textId = useId();
  const text = noticeText(notice, t);
  return <div className="update-notice-line" data-kind={notice.kind}>
    <Truncate><p id={textId} className="update-notice-text">{text}</p></Truncate>
    {/* A notice never outranks the screen under it: its action is secondary, and backing out is neutral. */}
    <Button size="sm" variant={action.back ? "ghost" : "secondary"} tone={action.back ? "neutral" : undefined} loading={busy} aria-label={action.aria} aria-describedby={action.aria ? undefined : textId}
      onClick={() => void act()}>{action.label}</Button>
    {!!error && <Alert tone="danger" live className="update-notice-error" failure={updaterFailure(error, { t })} />}
  </div>;
}

/** The notice, hanging under the conversation's title over the tile's top edge (operator, 2026-10-19: of the title,
 *  the canvas's top and the conversations' foot, the title); a desktop's only. It floats: it never moves the stage. Never
 *  on the floating card. */
export function UpdateNotice() {
  const narrow = useMedia(NARROW_QUERY);
  if (narrow) return null;
  return <div className="update-anchor"><NoticeShown /></div>;
}

/** The most pressing update that × did not hide (hidden, the next one waiting shows): its icon, its line, then ×. It comes and goes softly (none under reduced
 *  motion); going while focus is in it — hidden, or acted on — focus goes to the room's main region. Not a live region: a
 *  standing notice. */
function NoticeShown() {
  const data = useNotices();
  const { t } = data;
  const [hidden, hideNotice, forget] = useHidden();
  // The app saying none waits (idle: installed, or gone) spends what × hid of its update: what it finds next shows.
  const appIdle = data.appUpdate.status?.state === "idle";
  useEffect(() => { if (appIdle) forget("app"); }, [appIdle]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLElement>(null);
  const lead = data.notices.find((each) => !hidden.includes(hideKey(each))) ?? null;
  const { notice, leaving } = useLeaving(lead, box);
  if (!notice) return null;
  return <Alert as="aside" placement="toast" ref={box as RefObject<HTMLDivElement>} className="update-notice" data-kind={notice.kind} data-leaving={leaving || undefined} inert={leaving}
    aria-label={t("updates.title")} icon={<UpdateIcon size={16} className="update-notice-icon" />}
    onDismiss={() => hideNotice(notice)} dismissLabel={t("updates.notice.hide")}>
    <NoticeLine key={notice.kind} notice={notice} data={data} />
  </Alert>;
}

/** How long a notice takes to go. */
const LEAVE_MS = 150;
const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

/** `shown`, or the one just gone while it leaves (`leaving`, LEAVE_MS; at once under reduced motion). */
function useLeaving(shown: Notice | null, box: RefObject<HTMLElement | null>) {
  const last = useRef<Notice | null>(null);
  const [, gone] = useReducer((n: number) => n + 1, 0);
  if (shown) last.current = shown;
  const leaving = !shown && last.current !== null;
  useLayoutEffect(() => {
    if (!leaving) return;
    if (box.current?.contains(document.activeElement)) returnFocus();
    const timer = setTimeout(() => { last.current = null; gone(); }, reducedMotion() ? 0 : LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving, box]);
  return { notice: shown ?? last.current, leaving };
}

/** The updates hidden by the notice's ×, this window's — an app restarted starts over — each until a newer version of
 *  it is found, or (`forget`) until none of its kind waits; every place that shows the notice hears it at once. The
 *  update stays in Settings › Updates. */
const HIDDEN_KEY = "sidevoice.update-notice-hidden";
function readHidden(): string[] {
  try { const kept: unknown = JSON.parse(sessionStorage.getItem(HIDDEN_KEY) || "[]"); return Array.isArray(kept) ? kept.filter((key) => typeof key === "string") : []; }
  catch { return []; }
}
/** What a hidden notice waits for: a version newer than this one (its state moving on — downloaded, ready — is not). */
const hideKey = (notice: Notice) => notice.kind === "app" ? `app:${notice.status.version ?? ""}` : notice.key;
const hiddenListeners = new Set<() => void>();
function useHidden(): [string[], (notice: Notice) => void, (kind: Notice["kind"]) => void] {
  const [hidden, setHidden] = useState(readHidden);
  useEffect(() => { const heard = () => setHidden(readHidden()); hiddenListeners.add(heard); return () => { hiddenListeners.delete(heard); }; }, []);
  const keep = (next: string[]) => {
    try { sessionStorage.setItem(HIDDEN_KEY, JSON.stringify(next)); } catch { /* This view only. */ }
    setHidden(next); hiddenListeners.forEach((heard) => heard());
  };
  const others = (kind: string) => readHidden().filter((key) => key.split(":")[0] !== kind);
  // An older version of the same update hidden before is no longer kept: only what waits now.
  const hide = (notice: Notice) => keep([...others(hideKey(notice).split(":")[0]), hideKey(notice)]);
  const forget = (kind: Notice["kind"]) => { if (others(kind).length !== readHidden().length) keep(others(kind)); };
  return [hidden, hide, forget];
}
