import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { DownloadsIcon, RefreshIcon, SettingsIcon, StopIcon, UpdateIcon } from "../../components/ui/Icons";
import { Notification, NotificationRegion, useNotificationPresence } from "../../components/ui/Notification";
import { useVariant } from "../../lib/variants";
import { NARROW_QUERY, useMedia } from "../../state/call-layout";
import { RoomStoreContext } from "../../state/room-store";
import { updaterFailure } from "../settings/error-message";
import { translator, type MessageKey, type Translate } from "../../i18n/translator";
import { openSettings } from "../settings/open-settings";
import { UPDATE_PLACE, useUpdates } from "./useUpdates";
import type { UpdaterStatus } from "../../host";
import "./updates.css";

/* Where the room says an update waits, on a desktop (a phone has none: its page picks up a new version when next opened —
 * where it would hang there is the catalogue's to show, a Decision for the human). It says this computer's most pressing
 * update and its action, then × — the desktop app's (manual: Version 0.4.0 available · Download once a check found one;
 * either mode, while it downloads: Sidevoice 0.4.0 · Downloading… · Cancel download; automatic: nothing otherwise, it
 * downloads by itself; once downloaded: Sidevoice 0.4.0 is ready · Restart to update; nothing while the person's own check
 * runs: appUpdateShown), the page's (Reload). Only this computer's: a machine elsewhere that is out of date has its page's
 * notice in Settings, never the room's. This computer's service is updated by the app itself, in the background: it has no
 * notice of its own. Restarting is only ever the person's press. × hides it until a newer version, until the app says none
 * waits, or until the app restarts. Never the voice's colour, which is the agents' waiting.
 *
 * How it says it is an open A/B (V1, operator 2026-12-01): A, a Notification (components/ui/Notification.tsx) hanging under
 * the conversation's title over the tile's top edge, where the pill was — it floats, the stage never moves for it; B, a
 * plain inline info Alert at the top of the room's content with the room's other notices (App.tsx .room-notices), which
 * pushes the stage down as they do. The app picks one by the variant `update-notice-look` (lib/variants: this page's
 * storage, as the playground's VARIANTS panel sets it), A by default: ready for an A/B in the app. The catalogue picks one
 * with its toolbar's "Update notice" switch, or a story with UpdateNoticeOptions. Once one is chosen the variant goes, and
 * so does the look that lost. (The variant `update-notice` was another one, decided in 2026-10: a value still stored for it
 * changes nothing.) */

export const UPDATE_NOTICE_LOOKS = ["notification", "alert"] as const;
export type UpdateNoticeLook = (typeof UPDATE_NOTICE_LOOKS)[number];
type Options = { look?: UpdateNoticeLook; phone?: boolean };
const OptionsContext = createContext<Options>({});

/** The catalogue's say over the room's update notice, over the app's: the look its toolbar or a story picked, and `phone`,
 *  to show where it would hang on a phone (which shows none today). The app uses neither; nested, the inner one wins. */
export function UpdateNoticeOptions({ look, phone, children }: Options & { children: ReactNode }) {
  const outer = useContext(OptionsContext);
  const value = useMemo(() => ({ look: look ?? outer.look, phone: phone ?? outer.phone }), [look, phone, outer.look, outer.phone]);
  return <OptionsContext.Provider value={value}>{children}</OptionsContext.Provider>;
}

/** The look of the room's update notice: what the catalogue says, else the app's variant `update-notice-look`, else A. */
export function useUpdateNoticeLook(): UpdateNoticeLook {
  const picked = useVariant("update-notice-look", UPDATE_NOTICE_LOOKS);
  return useContext(OptionsContext).look ?? picked;
}

export type Notice =
  | { key: string; kind: "app"; status: UpdaterStatus }
  | { key: string; kind: "web" };

/** This computer's updates waiting, most pressing first, with what acting on each takes: the app's, then the page's.
 *  A remote machine's is not one of them: Settings › Updates says it, in its row. */
function useNotices() {
  const { items, app, appUpdate } = useUpdates();
  const notices: Notice[] = [];
  if (app) notices.push({ key: `app:${app.state}:${app.version ?? ""}`, kind: "app", status: app });
  if (items.some((item) => item.kind === "web")) notices.push({ key: "web", kind: "web" });
  return { notices, appUpdate };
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

/** What acting on an update takes where it is said: the app's Download (manual, or a download the person cancelled) or
 *  Retry download (one that failed), Cancel download while it downloads, Restart to update once it is ready; the page's
 *  Reload; else See updates, landing on the app's row in Settings › Updates. */
export type NoticeActionKind = "download" | "retry" | "cancel" | "restart" | "reload" | "see";

/** Each action's words and icon (the notice's one action carries its icon: Restart, Reload and Retry the Retry-type one),
 *  and whether it backs out of what is under way (`back`: Cancel download, a neutral ghost; every other one secondary — a
 *  notice never outranks the screen under it). `aria`: a fuller name where its words lean on the notice's. */
const ACTIONS: Record<NoticeActionKind, { label: MessageKey; aria?: MessageKey; Icon: ComponentType<{ size?: number }>; back?: boolean }> = {
  download: { label: "updates.action.download", Icon: DownloadsIcon },
  retry: { label: "updates.action.retryDownload", Icon: RefreshIcon },
  cancel: { label: "updates.action.cancelDownload", Icon: StopIcon, back: true },
  restart: { label: "updates.notice.restart", Icon: RefreshIcon },
  reload: { label: "updates.reload", aria: "updates.reloadNamed", Icon: RefreshIcon },
  see: { label: "settings.updates.see", Icon: SettingsIcon },
};

/** What acting on `notice` takes where it is said, as the app can do it. */
function actionKind(notice: Notice, appUpdate: Notices["appUpdate"]): NoticeActionKind {
  if (notice.kind === "web") return "reload";
  const { state, error } = notice.status;
  if (state === "downloading") return "cancel";
  const downloadFailed = error?.code === "update-download-failed";
  if (state === "ready" && appUpdate.can.restart) return "restart";
  if (state === "available" && appUpdate.can.download && (appUpdate.mode === "manual" || downloadFailed || appUpdate.cancelled)) return downloadFailed ? "retry" : "download";
  return "see";
}

/** A notice's action, run where it is said: busy while it runs, what failed (its own call's, or the app's download or
 *  install), cleared as the app moves on or another update is said. See updates lands in Settings, busy with nothing.
 *  Busy is the action under way, by name: only its own button turns busy, so a Cancel download the app offers while a
 *  Download it was asked for has not answered yet (an app may answer once it is done) can be pressed, and the page's Reload,
 *  shown once × hid the app's update, is never left busy with the app's call. What failed is the update's it was said of
 *  (its key: its kind, state and version). */
function useNoticeAct(notice: Notice | null, kind: NoticeActionKind | null, data: Notices) {
  const store = useContext(RoomStoreContext);
  const [busy, setBusy] = useState<NoticeActionKind | null>(null);
  const [failure, setFailure] = useState<{ of: string; reason: unknown } | null>(null);
  // What the app says next replaces what this said of its last call.
  const key = notice?.key ?? null;
  useEffect(() => { setFailure(null); }, [key]);
  const { appUpdate } = data;
  async function act() {
    if (!kind || !notice || busy === kind) return;
    const own = kind, of = notice.key;
    setFailure(null);
    if (own === "see") { openSettings({ section: "updates", focus: UPDATE_PLACE.app }, store); return; }
    setBusy(own);
    try {
      if (own === "cancel") await appUpdate.cancel();
      else if (own === "restart") await appUpdate.restart();
      else if (own === "reload") window.sidevoiceActions?.reloadToUpdate?.();
      else await appUpdate.download();
    } catch (reason) { setFailure({ of, reason }); } finally { setBusy((now) => (now === own ? null : now)); }
  }
  const said = failure && failure.of === key ? failure.reason : null;
  return { busy: busy !== null && busy === kind, error: said ?? (notice?.kind === "app" ? appFailure(notice.status) : null), act };
}

/** What the room draws of one update (`notice`; null while none is said, the place kept), in `look`:
 *  - A, "notification": the Notification in its region, its words on one line cut short before its action (two lines
 *    across the stage where `narrow`, a phone's width), what failed hanging under it, raised over the stage as it is.
 *  - B, "alert": an inline info Alert in a polite region of its own, what failed under it, as the room's other notices.
 *  Its one action (`action`), and × (`onHide`). `box`: the place it is drawn in, what failed included (focus in either as
 *  it goes moves on). UpdateNotice draws it with this computer's updates; the catalogue's A/B board with each state. */
export function UpdateNoticeView({ look, narrow = false, notice, action, busy = false, error = null, leaving = false, box, onAct, onHide }: {
  look: UpdateNoticeLook; narrow?: boolean; notice: Notice | null; action: NoticeActionKind | null; busy?: boolean; error?: unknown;
  leaving?: boolean; box?: RefObject<HTMLDivElement | null>; onAct?: () => void; onHide?: () => void }) {
  const t = translator();
  const textId = useId();
  const words = notice ? noticeText(notice, t) : "";
  const spec = action ? ACTIONS[action] : null;
  // Its action reads the notice's words as its description, unless its own name already says them (Reload Sidevoice).
  const button = spec && <Button size="sm" variant={spec.back ? "ghost" : "secondary"} tone={spec.back ? "neutral" : undefined} loading={busy}
    aria-label={spec.aria && t(spec.aria)} aria-describedby={spec.aria ? undefined : textId} onClick={onAct}><spec.Icon />{t(spec.label)}</Button>;
  // What failed of it: a danger Alert, read out at once, outside the polite region (one region, one way of being read);
  // going with the notice, out of reach as it does.
  const failure = notice && !!error && <Alert tone="danger" live className="update-notice-error" failure={updaterFailure(error, { t })}
    data-leaving={leaving || undefined} inert={leaving || undefined} />;
  // B's polite region is in the page a commit before what it says, as A's (NotificationRegion): one that arrives with its
  // words is not reliably read out.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (look === "alert") return (
    <div ref={box} className="update-notice-alerts">
      <div role="status" className="update-notice-live">
        {ready && notice && <Alert tone="accent" className="update-notice" data-kind={notice.kind} data-leaving={leaving || undefined} inert={leaving || undefined}
          icon={<UpdateIcon className="update-notice-icon" />} title={<span id={textId}>{words}</span>} action={button}
          onDismiss={onHide} dismissLabel={t("updates.notice.hide")} />}
      </div>
      {failure}
    </div>
  );
  return (
    <div ref={box} className="update-notice-stack" data-narrow={narrow || undefined}>
      <NotificationRegion>
        {notice && <Notification className="update-notice" data-kind={notice.kind} leaving={leaving} lines={narrow ? 2 : 1}
          icon={<UpdateIcon size={16} className="update-notice-icon" />} messageId={textId} action={button}
          onDismiss={onHide} dismissLabel={t("updates.notice.hide")}>{words}</Notification>}
      </NotificationRegion>
      {failure}
    </div>
  );
}

/** The room's update notice where `place` is — "stage", under the conversation's title (CallStage), or "notices", with the
 *  room's notices at the top of its content (App.tsx) — drawn only in its look's own place: A's on the stage, B's in the
 *  notices. The stage keeps its zero-height anchor whatever the look, so it is laid out the same with either. Never on the
 *  floating card. A phone's width draws none (unless the catalogue asks where it would hang). */
export function UpdateNotice({ place = "stage" }: { place?: "stage" | "notices" }) {
  const look = useUpdateNoticeLook();
  const narrow = useMedia(NARROW_QUERY);
  const { phone } = useContext(OptionsContext);
  if (narrow && !phone) return null;
  const own = look === (place === "stage" ? "notification" : "alert");
  if (place === "notices") return own ? <NoticeLive look={look} narrow={narrow} /> : null;
  return <div className="update-anchor" data-narrow={narrow || undefined}>{own && <NoticeLive look={look} narrow={narrow} />}</div>;
}

/** The most pressing update that × did not hide (hidden, the next one waiting shows), drawn in `look`. A comes and goes
 *  softly (useNotificationPresence: a fade alone where the page holds still, at once under reduced motion); B, inline, goes
 *  at once. Going while focus is in it or in what failed of it — hidden, or acted on — focus goes to the room's main region. */
function NoticeLive({ look, narrow }: { look: UpdateNoticeLook; narrow: boolean }) {
  const data = useNotices();
  const [hidden, hideNotice, forget] = useHidden();
  // The app saying none waits (idle: installed, or gone) spends what × hid of its update: what it finds next shows.
  const appIdle = data.appUpdate.status?.state === "idle";
  useEffect(() => { if (appIdle) forget("app"); }, [appIdle]);
  const box = useRef<HTMLDivElement>(null);
  const lead = data.notices.find((each) => !hidden.includes(hideKey(each))) ?? null;
  const { item: notice, leaving } = useNotificationPresence(lead, box, { instant: look === "alert" });
  const action = notice ? actionKind(notice, data.appUpdate) : null;
  const { busy, error, act } = useNoticeAct(notice, action, data);
  return <UpdateNoticeView look={look} narrow={narrow} notice={notice} action={action} busy={busy} error={error} leaving={leaving} box={box}
    onAct={() => void act()} onHide={() => { if (notice) hideNotice(notice); }} />;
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
