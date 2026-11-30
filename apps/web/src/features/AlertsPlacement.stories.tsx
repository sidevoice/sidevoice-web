import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Alert, type AlertTone } from "../components/ui/Alert";
import { Button } from "../components/ui/Button";
import { RefreshIcon, SettingsIcon, SidevoiceMark, UpdateIcon } from "../components/ui/Icons";
import { translator, type Translate } from "../i18n/translator";
import { failureDetails } from "./crash-reports/ServiceFailureNotices";
import type { ServiceFailure } from "./crash-reports/service-failures";
import { hostStatusText } from "./settings/local-host-status";
import "./settings/banners.css";
import "./crash-reports/crash-reports.css";
import "./updates/updates.css";
import "./AlertsPlacement.css";

/* The open question: drop the Alert placements banner and toast and say every room notice inline, with a ×. Each case is
 * drawn twice in a mock room, side by side: Now (as App.tsx and CallStage.tsx place them today) and Inline (the same
 * alerts, placement="inline", each with a ×, stacked at the top of the room's content), at a phone's width and a desktop's.
 * The alerts are the Alert primitive with each notice's own tone, words, action and details, as its component draws
 * them (StorageBlockedBanner, LocalHostBanner, ServiceFailureNotices, CrashReportsNotice, UpdateNotice), not the
 * store-driven components themselves. Where they hang today:
 * - The banners are full bleed under the room's header, in App.tsx's order; StorageBlockedBanner is above the room shell,
 *   so on a phone it sits above the header. A desktop's room has no header (room.css): its banners top the window, over
 *   the conversations' column and the stage.
 * - The update notice is a desktop's only (UpdateNotice draws nothing under NARROW_QUERY): a toast hanging under the
 *   stage's title over the tile's top edge (updates.css), drawn here with its own classes.
 * The board's captions are the catalogue's, not the product's: they are not in the message catalogues. */

type Kind = "storage" | "host" | "failure" | "crash" | "update" | "downloading";
type Size = "phone" | "desktop";
type Layout = "now" | "inline";

/** App.tsx's order, the update last (it is the stage's, below the banners). */
const ORDER: Kind[] = ["storage", "host", "failure", "crash", "update", "downloading"];
const isUpdate = (kind: Kind) => kind === "update" || kind === "downloading";
const VERSION = "0.4.0";
const FAILURE: ServiceFailure = { id: "story", piece: "connector", machine: null, code: "connector.process_exited", at: Date.UTC(2026, 10, 30, 9, 41, 7), version: "0.3.2", exit: { code: 137 } };
/** Stands where the link goes in the crash notice's sentence (CrashReportsNotice). */
const LINK = "\u0001";
const noop = () => {};

type Spec = { tone: AlertTone; title: ReactNode; body?: ReactNode; details?: string; action?: ReactNode; live?: boolean; icon?: ReactNode;
  /** The product's own × (Now); Inline gives every alert one. */ closes?: boolean; dismissLabel: string };

/** What each notice says and offers, as its component draws it. */
function spec(kind: Kind, t: Translate): Spec {
  const close = t("crashReports.notice.close");
  switch (kind) {
    case "storage": return { tone: "warning", live: true, title: t("storage.blockedTitle"), body: t("storage.blocked"), dismissLabel: close };
    case "host": return { tone: "danger", dismissLabel: close,
      title: t("noMachine.retryBanner", { cause: hostStatusText({ state: "backoff", attempts: 3, limit: 5 }, t, { command: false }) }),
      action: <Button variant="secondary" size="sm"><RefreshIcon />{t("hosts.retry")}</Button> };
    case "failure": return { tone: "danger", live: true, closes: true, dismissLabel: close, title: t("serviceFailure.connector.here"), details: failureDetails(FAILURE, t) };
    case "crash": {
      const [before, after] = t("crashReports.notice", { settings: LINK }).split(LINK);
      return { tone: "accent", closes: true, dismissLabel: close,
        title: <>{before}<button type="button" className="crash-link">{t("crashReports.notice.settings")}</button>{after}</> };
    }
    case "update":
    case "downloading": {
      const { text, label } = updateLine(kind, t);
      return { tone: "accent", closes: true, dismissLabel: t("updates.notice.hide"), icon: <UpdateIcon />, title: text,
        action: <Button variant="primary" size="sm">{label}</Button> };
    }
  }
}

/** The update notice's line: a manual update found (Download), or downloading (Cancel download). */
function updateLine(kind: "update" | "downloading", t: Translate) {
  return kind === "update"
    ? { text: t("updates.available", { version: VERSION }), label: t("updates.action.download") }
    : { text: t("updates.row.downloading", { version: VERSION }), label: t("updates.action.cancelDownload") };
}

function Banner({ kind, t }: { kind: Kind; t: Translate }) {
  const { tone, title, body, details, action, live, closes, dismissLabel } = spec(kind, t);
  return <div className="room-banner">
    <Alert tone={tone} placement="banner" live={live} className={kind === "failure" || kind === "crash" ? "crash-notice" : undefined}
      title={title} details={details} action={action} onDismiss={closes ? noop : undefined} dismissLabel={closes ? dismissLabel : undefined}>{body}</Alert>
  </div>;
}

/** UpdateNotice's toast, with its own classes: the zero-height anchor, the pill, its line and its ×. */
function Toast({ kind, t }: { kind: "update" | "downloading"; t: Translate }) {
  const { text, label } = updateLine(kind, t);
  return <div className="update-anchor">
    <Alert as="aside" placement="toast" className="update-notice" aria-label={t("updates.title")} icon={<UpdateIcon size={16} className="update-notice-icon" />}
      onDismiss={noop} dismissLabel={t("updates.notice.hide")}>
      <div className="update-notice-line"><p className="update-notice-text" title={text}>{text}</p><Button size="sm" variant="primary">{label}</Button></div>
    </Alert>
  </div>;
}

function Inline({ kind, t }: { kind: Kind; t: Translate }) {
  const { tone, title, body, details, action, live, icon, dismissLabel } = spec(kind, t);
  return <Alert tone={tone} placement="inline" live={live} icon={icon} title={title} details={details} action={action}
    onDismiss={noop} dismissLabel={dismissLabel}>{body}</Alert>;
}

const Line = ({ width }: { width?: number | string }) => <span className="ap-line" style={{ width }} />;

/** A phone's header: the conversations as avatars from the left, Settings at the right (RoomHeader). */
const PhoneHeader = () => <header className="ap-header">
  <span className="ap-avatar" data-selected="" /><span className="ap-avatar" /><span className="ap-avatar" />
  <span className="ap-gear"><SettingsIcon size={18} /></span>
</header>;

/** A desktop's conversations' column: the brand at its head, then the conversations (ConversationSidebar). */
const Sidebar = () => <aside className="ap-sidebar">
  <div className="ap-brand"><SidevoiceMark size={22} /> <span>Sidevoice</span></div>
  <div className="ap-list">
    {[0, 1, 2, 3].map((n) => <div key={n} className="ap-conv" data-selected={n === 0 || undefined}><span className="ap-avatar" /><span className="ap-lines"><Line /><Line /></span></div>)}
  </div>
</aside>;

/** The room with `kinds` said: Now (banners and the toast where they hang today), or Inline (a stack at the content's top). */
function Frame({ size, layout, kinds }: { size: Size; layout: Layout; kinds: Kind[] }) {
  const t = translator();
  const shown = ORDER.filter((kind) => kinds.includes(kind));
  const now = layout === "now";
  const banners = now ? shown.filter((kind) => !isUpdate(kind)) : [];
  const toast = now && size === "desktop" ? shown.find(isUpdate) as "update" | "downloading" | undefined : undefined;
  return (
    <div className="ap-frame" data-size={size}>
      {banners.includes("storage") && <Banner kind="storage" t={t} />}
      {size === "phone" && <PhoneHeader />}
      {banners.filter((kind) => kind !== "storage").map((kind) => <Banner key={kind} kind={kind} t={t} />)}
      <div className="ap-body">
        {size === "desktop" && <Sidebar />}
        <main className="ap-main">
          {!now && <div className="ap-stack">{shown.map((kind) => <Inline key={kind} kind={kind} t={t} />)}</div>}
          {size === "desktop" && <div className="ap-title"><Line width={180} /></div>}
          {toast && <Toast kind={toast} t={t} />}
          <div className="ap-tile"><span className="ap-avatar" /><span className="ap-bubble" /></div>
          <div className="ap-toolbar"><span /><span /><span /><span /></div>
        </main>
      </div>
    </div>
  );
}

type Row = { size: Size; kinds: Kind[]; label?: string };
const CASES: { key: string; title: string; note: string; rows: Row[] }[] = [
  { key: "alone", title: "1 · One danger alert alone",
    note: "Today's service-failure strip has Details and a ×, and no Retry (the service has already restarted when it is said). The danger strip with a Retry is this computer unavailable (LocalHostBanner), which has no × today.",
    rows: [
      { size: "phone", kinds: ["failure"], label: "service failure" }, { size: "desktop", kinds: ["failure"], label: "service failure" },
      { size: "phone", kinds: ["host"], label: "this computer unavailable" }, { size: "desktop", kinds: ["host"], label: "this computer unavailable" },
    ] },
  { key: "update", title: "2 · The update notice",
    note: "A desktop's only today: a phone's Now has none (UpdateNotice draws nothing under NARROW_QUERY). Inline shows it on the phone anyway, to see it fit.",
    rows: [
      { size: "phone", kinds: ["update"], label: "available" }, { size: "desktop", kinds: ["update"], label: "available" },
      { size: "desktop", kinds: ["downloading"], label: "downloading" },
    ] },
  { key: "stack", title: "3 · Several at once",
    note: "Storage blocked, this computer unavailable, crash reports and an update. Only the crash notice and the update have a × today.",
    rows: [{ size: "phone", kinds: ["storage", "host", "crash", "update"] }, { size: "desktop", kinds: ["storage", "host", "crash", "update"] }] },
];

const WIDTH: Record<Size, string> = { phone: "Phone · 390", desktop: "Desktop · 1100" };

const meta = {
  title: "Product/Alerts placement",
  tags: ["!autodocs"],
  globals: { theme: "light" },
  // Two desktop frames side by side: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 2300 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Each case in today's placements and inline, at a phone's width and a desktop's. */
export const Board: Story = {
  name: "Now × inline",
  render: () => (
    <div className="ap">
      {CASES.map(({ key, title, note, rows }) => (
        <section key={key} className="ap-case" data-case={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          {rows.map(({ size, kinds, label }) => (
            <div key={`${size}-${kinds.join("-")}`} className="ap-row">
              <h4>{WIDTH[size]}{label && ` · ${label}`}</h4>
              <div className="ap-col"><strong>Now</strong><Frame size={size} layout="now" kinds={kinds} /></div>
              <div className="ap-col"><strong>Inline</strong><Frame size={size} layout="inline" kinds={kinds} /></div>
            </div>
          ))}
        </section>
      ))}
    </div>
  ),
};
