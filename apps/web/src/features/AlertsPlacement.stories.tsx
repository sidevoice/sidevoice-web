import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Alert, type AlertTone } from "../components/ui/Alert";
import { Button } from "../components/ui/Button";
import { RefreshIcon, SettingsIcon, SidevoiceMark, UpdateIcon } from "../components/ui/Icons";
import { translator, type Translate } from "../i18n/translator";
import { failureDetails } from "./crash-reports/ServiceFailureNotices";
import type { ServiceFailure } from "./crash-reports/service-failures";
import { hostStatusText } from "./settings/local-host-status";
import "./crash-reports/crash-reports.css";
import "./AlertsPlacement.css";

/* Decided (operator, 2026-11-30: "inline existe, banner no existe"): every room notice is an inline Alert with a ×, stacked
 * at the top of the room's content (App.tsx .room-notices), at a phone's width and a desktop's. The board was Now × Inline;
 * the banner placement is gone, so only Inline is left. The alerts are the Alert primitive with each notice's own tone,
 * words, action and details, as its component draws them (StorageBlockedBanner, LocalHostBanner, ServiceFailureNotices,
 * CrashReportsNotice, UpdateNotice), not the store-driven components themselves.
 * - The update notice is still the toast in the product (UpdateNotice, a desktop's only) until it becomes its own
 *   Notification (unit V1, which A/Bs it against a plain inline info Alert): drawn here inline, as proposed.
 * The board's captions are the catalogue's, not the product's: they are not in the message catalogues. */

type Kind = "storage" | "host" | "failure" | "crash" | "update" | "downloading";
type Size = "phone" | "desktop";

/** App.tsx's order, the update last (it is the stage's, below the notices). */
const ORDER: Kind[] = ["storage", "host", "failure", "crash", "update", "downloading"];
const VERSION = "0.4.0";
const FAILURE: ServiceFailure = { id: "story", piece: "connector", machine: null, code: "connector.process_exited", at: Date.UTC(2026, 10, 30, 9, 41, 7), version: "0.3.2", exit: { code: 137 } };
/** Stands where the link goes in the crash notice's sentence (CrashReportsNotice). */
const LINK = "\u0001";
const noop = () => {};

type Spec = { tone: AlertTone; title: ReactNode; body?: ReactNode; details?: string; action?: ReactNode; live?: boolean; icon?: ReactNode;
  /** The update's own × label; every other notice the Alert's ("Close notice"). */ dismissLabel?: string };

/** What each notice says and offers, as its component draws it. */
function spec(kind: Kind, t: Translate): Spec {
  switch (kind) {
    case "storage": return { tone: "warning", live: true, title: t("storage.blockedTitle"), body: t("storage.blocked") };
    case "host": return { tone: "danger",
      title: t("noMachine.retryBanner", { cause: hostStatusText({ state: "backoff", attempts: 3, limit: 5 }, t, { command: false }) }),
      action: <Button variant="secondary" size="sm"><RefreshIcon />{t("hosts.retry")}</Button> };
    case "failure": return { tone: "danger", live: true, title: t("serviceFailure.connector.here"), details: failureDetails(FAILURE, t) };
    case "crash": {
      const [before, after] = t("crashReports.notice", { settings: LINK }).split(LINK);
      return { tone: "accent",
        title: <>{before}<button type="button" className="crash-link">{t("crashReports.notice.settings")}</button>{after}</> };
    }
    case "update":
    case "downloading": {
      const { text, label } = updateLine(kind, t);
      return { tone: "accent", dismissLabel: t("updates.notice.hide"), icon: <UpdateIcon />, title: text,
        action: <Button variant="secondary" size="sm">{label}</Button> };
    }
  }
}

/** The update notice's line: a manual update found (Download), or downloading (Cancel download). */
function updateLine(kind: "update" | "downloading", t: Translate) {
  return kind === "update"
    ? { text: t("updates.available", { version: VERSION }), label: t("updates.action.download") }
    : { text: t("updates.row.downloading", { version: VERSION }), label: t("updates.action.cancelDownload") };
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

/** The room with `kinds` said: a stack at the content's top. */
function Frame({ size, kinds }: { size: Size; kinds: Kind[] }) {
  const t = translator();
  const shown = ORDER.filter((kind) => kinds.includes(kind));
  return (
    <div className="ap-frame" data-size={size}>
      {size === "phone" && <PhoneHeader />}
      <div className="ap-body">
        {size === "desktop" && <Sidebar />}
        <main className="ap-main">
          <div className="ap-stack">{shown.map((kind) => <Inline key={kind} kind={kind} t={t} />)}</div>
          {size === "desktop" && <div className="ap-title"><Line width={180} /></div>}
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
    note: "A service failure has Details and a ×, and no Retry (the service has already restarted when it is said). The danger alert with a Retry is this computer unavailable (LocalHostBanner).",
    rows: [
      { size: "phone", kinds: ["failure"], label: "service failure" }, { size: "desktop", kinds: ["failure"], label: "service failure" },
      { size: "phone", kinds: ["host"], label: "this computer unavailable" }, { size: "desktop", kinds: ["host"], label: "this computer unavailable" },
    ] },
  { key: "update", title: "2 · The update notice",
    note: "Still the toast in the product, a desktop's only, until V1 (Notification vs a plain inline info Alert). Shown inline on the phone too, to see it fit.",
    rows: [
      { size: "phone", kinds: ["update"], label: "available" }, { size: "desktop", kinds: ["update"], label: "available" },
      { size: "desktop", kinds: ["downloading"], label: "downloading" },
    ] },
  { key: "stack", title: "3 · Several at once",
    note: "Storage blocked, this computer unavailable, crash reports and an update, each with its ×.",
    rows: [{ size: "phone", kinds: ["storage", "host", "crash", "update"] }, { size: "desktop", kinds: ["storage", "host", "crash", "update"] }] },
];

const WIDTH: Record<Size, string> = { phone: "Phone · 390", desktop: "Desktop · 1100" };

const meta = {
  title: "Product/Alerts placement",
  tags: ["!autodocs"],
  globals: { theme: "light" },
  // A desktop frame at its own width: the frame scrolls sideways rather than squeezing it.
  parameters: { catalogue: { width: 1160 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Each case inline, at a phone's width and a desktop's. */
export const Board: Story = {
  name: "Inline",
  render: () => (
    <div className="ap">
      {CASES.map(({ key, title, note, rows }) => (
        <section key={key} className="ap-case" data-case={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          {rows.map(({ size, kinds, label }) => (
            <div key={`${size}-${kinds.join("-")}`} className="ap-row">
              <h4>{WIDTH[size]}{label && ` · ${label}`}</h4>
              <div className="ap-col"><Frame size={size} kinds={kinds} /></div>
            </div>
          ))}
        </section>
      ))}
    </div>
  ),
};
