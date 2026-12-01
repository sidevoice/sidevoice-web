import { useContext, useEffect, useId, useState, type ReactNode } from "react";
import { DisclosureButton } from "../../components/ui/DisclosureButton";
import { DisclosurePanel } from "../../components/ui/DisclosurePanel";
import { Group, Section } from "../../components/ui/Card";
import { CheckIcon } from "../../components/ui/Icons";
import { Alert } from "../../components/ui/Alert";
import { Segmented } from "../../components/ui/Segmented";
import type { CrashReportsMode } from "../../host";
import { chooseCrashReports, useCrashReports, useCrashReportsOffered } from "../../services/crash-reports";
import type { Translate } from "../../i18n/translator";
import { RoomStoreContext } from "../../state/room-store";
import { LogsViewer } from "./LogsViewer";
import { ReportPreview } from "./ReportPreview";
import "./crash-reports.css";

/* Settings → Crash reports. Where something fails, Sidevoice sends a report, on by default and never asked about; the one
 * setting says so and lets the person stop it ("Send automatically", "Don't send"), with "See what is sent" under its words.
 * Under it, the logs: what Sidevoice writes down while it works, on this device and on each machine, opening in this very
 * panel ("See logs"), with the line of advice for when something does not work. Each opens like the agents' "I'll do it
 * myself": a ghost button under the row's words, its DisclosurePanel under the row, the row's whole width.
 *
 * Only where the app sends crash reports (it offers `host().crashReports`, possibly after the page loaded): a browser sends
 * none, so offers no choice. The setting is the app's: this shows what the app says, and none is claimed until it has said. */

export function useCrashReportsSection(): boolean {
  return useCrashReportsOffered();
}

/** A row of a group whose words carry a disclosure (the agents' DisclosureButton), and what it opens in its panel below
 *  the row's whole width. `control` is the row's own, at its end. */
function DisclosureRow({ label, description, note, toggle, open, onToggle, panel, control, block }: {
  label: ReactNode; description: ReactNode; note?: ReactNode; toggle: ReactNode; open: boolean; onToggle: () => void; panel: ReactNode; control?: ReactNode; block?: boolean;
}) {
  const panelId = useId();
  return (
    <div className={block ? "ui-row ui-row--block crash-row" : "ui-row crash-row"}>
      <div className="ui-row-text">
        <span className="ui-row-label">{label}</span>
        <p className="ui-row-description">{description}</p>
        {note}
        <DisclosureButton className="crash-disclosure" open={open} controls={panelId} onClick={onToggle}>{toggle}</DisclosureButton>
      </div>
      {control && <div className="ui-row-control">{control}</div>}
      <DisclosurePanel id={panelId} className="crash-row-panel" open={open}>{panel}</DisclosurePanel>
    </div>
  );
}

export function CrashReportsSettings({ t }: { t: Translate }) {
  const store = useContext(RoomStoreContext);
  const { mode } = useCrashReports();
  const known = mode !== null;
  const [open, setOpen] = useState({ report: false, logs: false });
  const [saved, setSaved] = useState<CrashReportsMode | null>(null);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), 2000);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const choose = async (next: CrashReportsMode) => {
    if (next === mode) return;
    store?.patch({ settingsError: null });
    // Seen at once; given back, with the reason, when the app did not take it.
    if (await chooseCrashReports(next)) setSaved(next);
    else store?.patch({ settingsError: { text: t("crashReports.applyFailed") } });
  };
  return (
    <Section id="crash-reports" title={t("settings.section.crashReports")} description={t("crashReports.description")}
      actions={<span className="settings-saved" role="status">{saved && <><CheckIcon size={14} />{t("settings.saved")}<span className="sr-only">. {t(`crashReports.saved.${saved}`)}</span></>}</span>}>
      <Group>
        <DisclosureRow label={t("crashReports.label")} description={mode ? t(`crashReports.mode.${mode}.hint`) : ""}
          toggle={t("crashReports.report.toggle")} open={open.report} onToggle={() => setOpen((value) => ({ ...value, report: !value.report }))}
          control={<Segmented<CrashReportsMode | ""> size="sm" label={t("crashReports.label")} value={mode ?? ""} onChange={(next) => { if (next) void choose(next); }}
            items={[{ value: "auto", label: t("crashReports.mode.auto"), disabled: !known }, { value: "never", label: t("crashReports.mode.never"), disabled: !known }]} />}
          panel={<ReportPreview t={t} mode={mode} />} />
        <DisclosureRow block label={t("logs.label")} description={t("logs.description")}
          note={<Alert placement="quiet" className="logs-note crash-tip">{t("crashReports.tip")}</Alert>}
          toggle={t("logs.toggle")} open={open.logs} onToggle={() => setOpen((value) => ({ ...value, logs: !value.logs }))} panel={<LogsViewer />} />
      </Group>
    </Section>
  );
}
