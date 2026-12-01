import { Fragment, memo, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DialogSurface } from "../../components/ui/Dialog";
import { OverlayPortalProvider, Tooltip } from "../../components/ui/Tooltip";
import { StatusDot } from "../../components/ui/StatusDot";
import { AdvancedIcon, ArrowLeftIcon, RestoreIcon, BackIcon, CallSettingsIcon, CheckIcon, CrashReportsIcon, DeveloperIcon, FloatingCardIcon, GeneralIcon, IntegrationsIcon, MachinesIcon, ShortcutsIcon, PermissionsIcon, TranscriptionIcon, VoicesIcon, ThisComputerIcon, OtherMachineIcon, UpdateIcon, WarningIcon } from "../../components/ui/Icons";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Select } from "../../components/ui/Select";
import { LanguagePicker } from "../../components/ui/LanguagePicker";
import { Group, Row, Section } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { currentEntry, useIndicator } from "../../components/ui/indicator";
import { MediaDuckRow } from "./MediaDuckRow";
import { ThinkingSoundRows } from "./ThinkingSoundRows";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import { readThemePreference, setThemePreference, type ThemePreference } from "../../lib/theme";
import { MachineList, MachineNav, machineName, ThisComputerSettings, useMachinesSummary } from "../room/MachineList";
import { useThisComputerSection } from "../../state/this-computer";
import { ProviderKeys } from "./ProviderKeys";
import { IdleUnloadChoice, SlotPane, TurnChoices, useVoiceReadiness } from "./VoiceSettings";
import { catalogueShown } from "./ModelSetup";
import { DeleteUnusedChoice, DownloadedModels } from "./DownloadedModels";
import { DangerZone } from "./DangerZone";
import { AudioDeviceRows } from "../call/AudioDevices";
import { DeviceNameField } from "./DeviceNameField";
import { FloatingCardSettings, useFloatingCardSection } from "./FloatingCardSettings";
import { host } from "../../host";
import { PermissionsSettings } from "./PermissionsSettings";
import { useMicrophoneAccess } from "../permissions/permission-view";
import { listsMediaPermissions, neededPermission, useMediaDuck } from "../permissions/media-permissions";
import type { MicrophoneAccess, MicrophoneSnapshot } from "../../services/microphone-access";
import { ShortcutsSettings, useShortcutsSection } from "./ShortcutsSettings";
import { NewAtEnd, NewOnIcon, useHighlights } from "../highlights/highlights";
import { useSeeUpdates, useUpdateMark } from "../updates/update-mark";
import { machineStatus, type MachineStatus } from "./machine-status";
import { MachineEntryCopy, MachineEntryState, StateOnIcon, machineEntryName } from "./MachineState";
import { Alert } from "../../components/ui/Alert";
import { Switch } from "../../components/ui/Switch";
import { readCallPreferences, subscribeCallPreferences, writeCallPreferences, SPEAKING_STYLE_OPTIONS, type CallPreferences, type PresenceSound } from "../../services/call-preferences";
import { languageName, translator, uiLanguage, UI_LANGUAGES, type MessageKey, type Translate } from "../../i18n/translator";
import { ErrorBoundary } from "../../app/ErrorBoundary";
import { remoteProviders } from "../../services/voice-settings.js";
import { useDialogFocusReturn } from "../../lib/focus-return";
import { motionOf, SettingsLevelsProvider, useSectionShown, useSettingsLevelsOf } from "./settings-levels";
import { MenuRow } from "./SettingsMenu";
import { turnTuningDevEnabled } from "./TurnTuningDev";
import { DEVELOPER_OPTIONS_TITLE, DeveloperOptions } from "./DeveloperOptions";
import { isNightlyBuild, useDeveloperMode, useDeveloperModeGesture } from "./developer-mode";
import { UpdatesSettings, useUpdatesSection } from "./UpdatesSettings";
import { CrashReportsSettings, useCrashReportsSection } from "../crash-reports/CrashReportsSettings";
import "./settings.css";

/* Settings: a screen of their own, its sections beside its content on a desktop; on a phone a menu of them, each
 * section a page of its own under it (settings-levels.tsx). The runtime opens and closes it by its ids
 * (#language-settings, #settings-close) and says what fails under its header (#settings-error, the store's
 * `settingsError`), whatever shows; which section shows is the store's `settingsSection`, which the runtime also sets
 * (no machine yet, an agent waiting). There is no Save: every setting applies as it changes. */

/** Each section in the nav's order, its icon drawn at the size asked (the nav's, by default; a phone's row, 20px). */
const SECTIONS: ({ id: string; icon: (size?: number) => ReactNode } & ({ label: MessageKey } | { text: string }))[] = [
  { id: "general", label: "settings.section.general", icon: (size) => <GeneralIcon size={size} /> },
  { id: "transcription", label: "settings.section.transcription", icon: (size) => <TranscriptionIcon size={size} /> },
  { id: "voice", label: "settings.section.voice", icon: (size) => <VoicesIcon size={size} /> },
  { id: "call", label: "settings.section.call", icon: (size) => <CallSettingsIcon size={size} /> },
  { id: "floating-card", label: "settings.section.floatingCard", icon: (size) => <FloatingCardIcon size={size} /> },
  // What the call needs this device to allow (the microphone), next to where its devices are chosen.
  { id: "permissions", label: "settings.section.permissions", icon: (size) => <PermissionsIcon size={size} /> },
  // The keys for the microphone: in the desktop app, or wherever there is a keyboard (ShortcutsSettings).
  { id: "shortcuts", label: "settings.section.shortcuts", icon: (size) => <ShortcutsIcon size={size} /> },
  // The keys the voice's models use, right after them; this device and the other machines then side by side (2026-10-16).
  { id: "providers", label: "settings.section.providers", icon: (size) => <IntegrationsIcon size={size} /> },
  { id: "this-computer", label: "settings.section.thisDevice", icon: (size = 18) => <ThisComputerIcon size={size} /> },
  { id: "machines", label: "settings.section.machines", icon: (size) => <MachinesIcon size={size} /> },
  // Everything that updates: in the desktop app, or wherever a machine is behind (UpdatesSettings).
  { id: "updates", label: "settings.section.updates", icon: (size) => <UpdateIcon size={size} /> },
  // What happens when something fails and the logs, where the app sends crash reports (CrashReportsSettings).
  { id: "crash-reports", label: "settings.section.crashReports", icon: (size) => <CrashReportsIcon size={size} /> },
  { id: "advanced", label: "settings.section.advanced", icon: (size) => <AdvancedIcon size={size} /> },
  // Below Advanced, English-only and outside the catalogues: for a nightly with developer mode on (DeveloperOptions).
  { id: "developer", text: DEVELOPER_OPTIONS_TITLE, icon: (size) => <DeveloperIcon size={size} /> },
];

/** What a place asked for (`settingsFocus`) can focus: a control that takes it now. */
const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";

export function Appearance({ t }: { t: Translate }) {
  const [theme, setTheme] = useState<ThemePreference>(readThemePreference);
  const choose = (next: ThemePreference) => { setTheme(next); setThemePreference(next); };
  return <Segmented size="sm" label={t("settings.appearance")} value={theme} onChange={choose} items={[
    { value: "system", label: t("settings.appearance.system") }, { value: "light", label: t("settings.appearance.light") }, { value: "dark", label: t("settings.appearance.dark") },
  ]} />;
}

function GeneralSettings({ t }: { t: Translate }) {
  // The runtime keeps it (saved as it is chosen, said to the call); this shows it and asks for a change.
  const language = useRoomStore((state) => state.facts.uiLanguage);
  return <Section id="general" title={t("settings.section.general")} description={t("settings.general.description")}>
    <Group>
      <Row label={t("settings.appearance")} description={t("settings.appearance.hint")}><Appearance t={t} /></Row>
      <Row label={t("settings.deviceName")} description={t("settings.deviceName.hint")} htmlFor="device-name"><DeviceNameField id="device-name" /></Row>
      <Row label={t("settings.general.languageLabel")} description={t("settings.general.languageHint")} htmlFor="ui-language">
        <LanguagePicker id="ui-language" value={language} onValueChange={(next) => window.sidevoiceActions?.setInterfaceLanguage?.(next)}
          options={[{ value: "", label: t("settings.general.languageAuto") }, ...UI_LANGUAGES.map((value) => ({ value, label: languageName(value), lang: value }))]} />
      </Row>
    </Group>
  </Section>;
}

function SlotSection({ id, t }: { id: "transcription" | "voice"; t: Translate }) {
  return <Section id={id} title={t(id === "transcription" ? "settings.section.transcription" : "settings.section.voice")}
    description={t(id === "transcription" ? "settings.transcription.description" : "settings.voice.description")}>
    <SlotPane task={id === "transcription" ? "stt" : "tts"} />
  </Section>;
}

/** The call's own behaviour: when your turn ends (kept on Save), the sound while the agent works (when, which, how loud,
 *  how often, and a try of it) and the screen during a call (this device's, applied at once). */
function CallSettings({ t, microphone }: { t: Translate; microphone: MicrophoneSnapshot | null }) {
  const store = useContext(RoomStoreContext);
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const ready = useRoomStore((state) => catalogueShown(state.facts.voiceCatalogue));
  // Every section is drawn, one shown: another section shown (or, on a phone, the list of them, or Settings closed)
  // stops a try of the end of turn here.
  const shown = useSectionShown("call");
  const [prefs, setPrefs] = useState(readCallPreferences);
  useEffect(() => subscribeCallPreferences(() => setPrefs(readCallPreferences())), []);
  const set = (patch: Partial<CallPreferences>) => setPrefs(writeCallPreferences(patch));
  const awake = host().presence.screenAwake;
  const presence: { value: PresenceSound; label: MessageKey }[] = [
    { value: "off", label: "settings.call.presence.off" }, { value: "hidden", label: "settings.call.presence.hidden" }, { value: "always", label: "settings.call.presence.always" },
  ];
  return <Section id="call" title={t("settings.section.call")} description={t("settings.call.description")}>
    <RestartNote t={t} />
    {/* The microphone not allowed: a call can't hear you. The way to allow it is in Permissions. */}
    {microphone && (microphone.state === "prompt" || microphone.state === "requesting" || microphone.state === "denied" || microphone.state === "missing") &&
      <Alert tone="warning" title={t("settings.call.micNotAllowed")} action={<Button type="button" variant="secondary" size="sm" onClick={() => store?.patch({ settingsSection: "permissions", settingsLevel: "page" })}>{t("settings.call.openPermissions")}</Button>} />}
    {/* The microphone and the speaker, as the call's own panel chooses them. */}
    <AudioDeviceRows />
    {ready && draft ? <TurnChoices draft={draft} active={shown} /> : <p className="muted" role="status">{t("voice.loading")}</p>}
    <Group title={t("settings.call.working")}>
      <Row label={t("settings.call.presence")} description={t(prefs.presence === "off" ? "settings.call.presence.offHint" : prefs.presence === "hidden" ? "settings.call.presence.hiddenHint" : "settings.call.presence.alwaysHint")}>
        <Segmented size="sm" label={t("settings.call.presence")} value={prefs.presence} onChange={(value) => set({ presence: value })}
          items={presence.map((option) => ({ value: option.value, label: t(option.label) }))} />
      </Row>
      <ThinkingSoundRows t={t} sound={prefs.sound} gainDb={prefs.soundGainDb} intervalScale={prefs.soundIntervalScale} disabled={prefs.presence === "off"} active={shown} onChange={set} />
    </Group>
    <MediaDuckRow t={t} openPermissions={() => store?.patch({ settingsSection: "permissions", settingsLevel: "page" })} />
    {/* Only where it can hold: a browser with a Screen Wake Lock, or a phone's app; not the desktop app, nor a browser without one. */}
    <Group title={t("settings.call.device")}>
      <Row label={t("settings.call.speaking")} description={t(SPEAKING_STYLE_OPTIONS.find((option) => option.value === prefs.speakingStyle)!.description)}>
        <Segmented size="sm" label={t("settings.call.speaking")} value={prefs.speakingStyle} onChange={(speakingStyle) => set({ speakingStyle })}
          items={SPEAKING_STYLE_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))} />
      </Row>
      {awake?.supported && <Row label={t("settings.call.keepAwake")} description={t("settings.call.keepAwakeHint")}>
        <Switch checked={prefs.keepAwake} onChange={(keepAwake) => set({ keepAwake })} aria-label={t("settings.call.keepAwake")} />
      </Row>}
    </Group>
  </Section>;
}

/** What switching between Smart and Silence does during a call: the voice restarts for a moment (a source or a model
 *  changes without a cut — the new one takes over once it is ready). Said only while a call is on, in Call. */
function RestartNote({ t }: { t: Translate }) {
  const inCall = useRoomStore((state) => !!(state.facts.ws || state.facts.reconnecting));
  return inCall ? <Alert tone="warning" title={t("settings.restart.title")}>{t("voice.restartNote")}</Alert> : null;
}

/** For diagnosis and the engine's internals: models' memory, this device's settings, the build. */
function AdvancedSettings({ t }: { t: Translate }) {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const build = (window as unknown as { sidevoiceBuildId?: string }).sidevoiceBuildId ?? "dev";
  // Ten taps on the build turn a nightly's developer mode on or off (developer-mode.ts), on every platform.
  const developer = useDeveloperModeGesture();
  return <Section id="advanced" title={t("settings.section.advanced")} description={t("settings.advanced.description")}>
    {draft && <Group title={t("settings.advanced.models")}><IdleUnloadChoice draft={draft} /><DeleteUnusedChoice /><DownloadedModels /></Group>}
    <Group title={t("settings.general.device")}>
      <ResetSettingsRow t={t} />
      <Row label={t("settings.general.build")}>
        {isNightlyBuild()
          ? <button type="button" className="settings-build settings-build-gesture" {...developer.props}><code id="build-id">{build}</code></button>
          : <code id="build-id" className="settings-build">{build}</code>}
        {developer.note && <><span className="settings-build-note settings-build" aria-hidden>{developer.note}</span><span role="status" className="sr-only">{developer.note}</span></>}
      </Row>
    </Group>
    {/* Last, in red: deleting Sidevoice's data or Sidevoice itself. */}
    <DangerZone />
  </Section>;
}

/** Every setting of this device back to its default: asked first, in its question (operator, ask C option 1), then
 *  done by the runtime, which says so in the row's note. */
function ResetSettingsRow({ t }: { t: Translate }) {
  const [asking, setAsking] = useState(false);
  return <Row label={t("settings.general.reset")} description={<>{t("settings.general.deviceHint")} <span id="reset-settings-note" role="status" /></>}>
    <Button id="reset-settings" variant="secondary" tone="danger" size="sm" aria-label={t("settings.general.reset")} aria-haspopup="dialog"
      onClick={() => setAsking(true)}><RestoreIcon />{t("settings.general.resetShort")}</Button>
    <ConfirmDialog open={asking} className="reset-settings-dialog" title={t("settings.general.resetTitle")} confirm={t("settings.general.resetShort")}
      icon={<RestoreIcon />} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); window.sidevoiceActions?.resetSettings?.(); }}>
      <p>{t("settings.general.resetConsequence")}</p>
    </ConfirmDialog>
  </Row>;
}

/** "Saved", for a moment after a setting is kept: settings apply as they change, with no Save to press. */
function SavedNote({ at, t }: { at: number; t: Translate }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!at) return;
    setShown(true);
    const timer = window.setTimeout(() => setShown(false), 2000);
    return () => window.clearTimeout(timer);
  }, [at]);
  return <span className="settings-saved" role="status">{shown ? <><CheckIcon size={14} />{t("settings.saved")}</> : null}</span>;
}

/** A section's page shown for another (a desktop's): the one left fades out where it stood (`scrolled`: how far it was
 *  scrolled; the content now starts at its top), and the new one fades in sliding 8px from the way the nav moved (down the
 *  list: from below). Both in one grid cell, so nothing jumps. Only attributes here, and the one left keeps its `hidden`:
 *  settings.css draws the switch only where motion is allowed and not on a phone (whose levels slide), and elsewhere the
 *  page swaps at once, as it always has. A machine shown under Machines is the same page: it only fades in. Undone by the
 *  next switch; a page left while it was still coming in (`flight.entering`) goes at once rather than fading from full. */
function switchPane(box: HTMLElement, from: string, to: string, scrolled: number, flight: { entering: string | null }) {
  const order = (id: string) => SECTIONS.findIndex((section) => section.id === id);
  const out = from === to || flight.entering === from ? null : box.querySelector<HTMLElement>("#pane-" + from);
  const into = box.querySelector<HTMLElement>("#pane-" + to);
  if (!into) return;
  flight.entering = to;
  into.dataset.pane = "in";
  into.dataset.way = from === to || order(to) >= order(from) ? "forward" : "back";
  if (out) {
    out.dataset.pane = "out";
    out.style.setProperty("--pane-shift", -scrolled + "px");
    out.setAttribute("inert", "");
  }
  const done = () => {
    delete into.dataset.pane;
    delete into.dataset.way;
    if (!out) return;
    delete out.dataset.pane;
    out.style.removeProperty("--pane-shift");
    out.removeAttribute("inert");
  };
  const timer = window.setTimeout(() => { flight.entering = null; done(); }, 260);
  return () => { window.clearTimeout(timer); done(); };
}

function Pane({ id, current, children }: { id: string; current: string; children: ReactNode }) {
  // A section that fails to draw says so in its own place; the other sections stay. Not a tab panel: the sections are a
  // navigation, not tabs; the section in it is named by its own heading.
  return <div id={"pane-" + id} className="settings-pane" hidden={id !== current}><ErrorBoundary area={"settings:" + id}>{children}</ErrorBoundary></div>;
}

/** Every section's page, one shown. Drawn again only when what they are given changes, not with Settings' header and
 *  levels: going up a level or opening a list redrew every section of Settings with it (sidevoice-web: a phone's Back
 *  took a second). */
const SettingsPanes = memo(function SettingsPanes({ current, language, microphone, access, floatingCardShown, permissionsShown, shortcutsShown, ownComputer, updatesShown, crashReportsShown, developerShown }: {
  current: string; language: string; microphone: MicrophoneSnapshot | null; access: MicrophoneAccess | null; floatingCardShown: boolean; permissionsShown: boolean;
  shortcutsShown: boolean; ownComputer: boolean; updatesShown: boolean; crashReportsShown: boolean; developerShown: boolean;
}) {
  const t = translator(language);
  return <div className="settings-column">
    <Pane id="general" current={current}><GeneralSettings t={t} /></Pane>
    <Pane id="transcription" current={current}><SlotSection id="transcription" t={t} /></Pane>
    <Pane id="voice" current={current}><SlotSection id="voice" t={t} /></Pane>
    <Pane id="call" current={current}><CallSettings t={t} microphone={microphone} /></Pane>
    {floatingCardShown && <Pane id="floating-card" current={current}><FloatingCardSettings t={t} /></Pane>}
    {permissionsShown && <Pane id="permissions" current={current}><PermissionsSettings t={t} access={access} microphone={microphone} /></Pane>}
    {shortcutsShown && <Pane id="shortcuts" current={current}><ShortcutsSettings t={t} /></Pane>}
    <Pane id="providers" current={current}><ProviderKeys /></Pane>
    {ownComputer && <Pane id="this-computer" current={current}><ThisComputerSettings /></Pane>}
    <Pane id="machines" current={current}><MachineList /></Pane>
    {updatesShown && <Pane id="updates" current={current}><UpdatesSettings /></Pane>}
    {crashReportsShown && <Pane id="crash-reports" current={current}><CrashReportsSettings t={t} /></Pane>}
    <Pane id="advanced" current={current}><AdvancedSettings t={t} /></Pane>
    {developerShown && <Pane id="developer" current={current}><DeveloperOptions t={t} /></Pane>}
  </div>;
});

/** What a section's row in a phone's menu says under its name, where the section has one state that says whether it is
 *  set up and working: the model chosen, This device's service (as its entry words it), the providers connected, the
 *  machines. Blank while it is not known yet (the catalogue loading or failed); none for a section of preferences. */
function useSummaries(t: Translate, thisDevice: MachineStatus | null): Record<string, ReactNode> {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  const keys = useRoomStore((state) => state.facts.providerKeys);
  const machines = useMachinesSummary();
  const known = catalogueShown(catalogue);
  // The model's id, as the slot's own model list names it.
  const model = (task: "stt" | "tts") => !known ? "" : draft?.[task].model || t("settings.summary.noModel");
  const connected = remoteProviders(catalogue.catalogs).filter((provider: { id: string }) => keys[provider.id] === true).map((provider: { name: string }) => provider.name);
  return {
    transcription: model("stt"), voice: model("tts"), "this-computer": <MachineEntryState status={thisDevice} />,
    providers: !known ? "" : connected.length ? connected.join(", ") : t("settings.summary.providersNone"),
    machines,
  };
}

/** What failed while Settings was open (the store's `settingsError`): an Alert, its sentence, what was raw about it behind
 *  Details, and a × that puts it away. The live region stays in the page, so what appears in it is read out at once. */
function SettingsError() {
  const error = useRoomStore((state) => state.facts.settingsError);
  const store = useContext(RoomStoreContext);
  return <div id="settings-error" className="settings-error" role="alert">
    {error && <Alert tone="danger" failure={error} onDismiss={() => store?.patch({ settingsError: null })} />}
  </div>;
}

export function SettingsDialog() {
  const t = translator();
  const store = useContext(RoomStoreContext);
  const current = useRoomStore((state) => state.facts.settingsSection) || "general";
  // This computer as a section of its own, where this device can host.
  const ownComputer = useThisComputerSection();
  const content = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  // The runtime closes it (#settings-close, Escape): focus back on what opened it, else on a Settings button
  // (aria-controls), never on whatever follows (focus-return.ts).
  useDialogFocusReturn(dialog);
  const { levels, said } = useSettingsLevelsOf(dialog, { nav, content });
  const { phone, level, motion } = levels;
  const machine = useRoomStore((state) => state.facts.machinesView?.machine ?? null);
  // A section changed (or a machine within Machines) starts at its top, not where the last one was scrolled to, and the
  // page switches with a short crossfade (switchPane), only once Settings is up: not as it opens (the place asked for is
  // set just after it is shown), nor while it is closed. Before it is painted. How far the page was scrolled is the last
  // scroll seen: by now the new page has been laid out, and a shorter one has already clamped it. A phone's levels keep and
  // restore their own scroll, and slide.
  const shownPane = useRef<string | null>(null);
  const settled = useRef(false);
  const scrolled = useRef(0);
  const flight = useRef<{ entering: string | null }>({ entering: null });
  useLayoutEffect(() => {
    const from = shownPane.current;
    shownPane.current = current;
    const box = content.current;
    if (phone || !box) return;
    const was = scrolled.current;
    box.scrollTo?.({ top: 0 });
    return from !== null && settled.current ? switchPane(box, from, current, was, flight.current) : undefined;
  }, [current, machine]); // eslint-disable-line react-hooks/exhaustive-deps
  const waits = useVoiceReadiness();
  const news = useHighlights();
  const updateMark = useUpdateMark();
  // The Updates section in view marks the app's update seen: open (not closed behind), and its page shown on a phone.
  const [opened, setOpened] = useState(false);
  // Settings is up a frame after it opened (a page switched before then is the place it opened at: no crossfade).
  useEffect(() => {
    if (!dialog) return;
    let frame = 0;
    const read = () => {
      setOpened(dialog.open);
      cancelAnimationFrame(frame);
      settled.current = false;
      if (dialog.open) frame = requestAnimationFrame(() => { settled.current = true; });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [dialog]);
  useSeeUpdates(opened && current === "updates" && (!phone || level > 1));
  // This device's state, as its section's entry says it (only shown where the app reads its service).
  const localMachine = useRoomStore((state) => state.machines.find((item) => item.local) ?? null);
  const localStatus = useRoomStore((state) => state.facts.localHostStatus);
  const thisDevice = machineStatus(localMachine, localStatus, true, t);
  const summaries = useSummaries(t, thisDevice);
  const savedAt = useRoomStore((state) => state.facts.settingsSavedAt);
  const focus = useRoomStore((state) => state.facts.settingsFocus);
  // A place asked for, once its section is drawn (it may come later: an update found as the app answers): in view, lit
  // for a moment, and focused — a control itself (This device's rename, an update's Download), else the first one in it
  // (a remote machine's update row: its command's Copy). Its row is what is lit: a setting's, an update's, or itself.
  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    const find = () => {
      const place = document.getElementById(focus);
      if (!place && ++tries < 20) { timer = window.setTimeout(find, 100); return; }
      store?.patch({ settingsFocus: null });
      if (!place) return;
      const control = place.matches(FOCUSABLE) ? place : place.querySelector<HTMLElement>(FOCUSABLE);
      const row = place.closest<HTMLElement>(".ui-row, [data-settings-row]") ?? place;
      row.scrollIntoView?.({ block: "center" });
      control?.focus({ preventScroll: true });
      row.classList.add("settings-highlight");
      window.setTimeout(() => row.classList.remove("settings-highlight"), 2400);
    };
    let timer = window.setTimeout(find, 0);
    return () => window.clearTimeout(timer);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // This device's page shown on a phone when this device stops having it (no longer able to host): the list, its title.
  useEffect(() => {
    if (phone && level === 2 && current === "this-computer" && !ownComputer) levels.back({ instantly: true, focus: "title" });
  }, [phone, level, current, ownComputer]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (section: string) => store?.patch({ settingsSection: section });
  // Updates: in the desktop app, or wherever a machine is behind.
  const updatesShown = useUpdatesSection();
  // Crash reports: where the app sends them, never in a browser.
  const crashReportsShown = useCrashReportsSection();
  // Shortcuts: in the desktop app, or wherever there is a keyboard; never on a phone.
  const shortcutsShown = useShortcutsSection();
  // The microphone's reader, one for Permissions and Call's link to it. Permissions is drawn only where there is
  // something to ask: the microphone (not in an app that asks for itself when its call opens, nor a page with no
  // microphone), or a permission the app's media handling needs (Call's row links there too).
  const mic = useMicrophoneAccess();
  const media = useMediaDuck();
  const mediaListed = listsMediaPermissions(media.status);
  const permissionsShown = mic.microphone?.state !== "none" || mediaListed;
  // Left only once it is known there is nothing to show: the media permissions are read after the dialog opens.
  const mediaKnown = media.known;
  const floatingCardShown = useFloatingCardSection();
  // Developer options: developer mode on (a nightly), or the turn-tuning flag a browser or a playground sets by hand.
  const developerMode = useDeveloperMode();
  const developerShown = developerMode || turnTuningDevEnabled();
  const sections = SECTIONS.filter((section) => (section.id !== "this-computer" || ownComputer) && (section.id !== "updates" || updatesShown)
    && (section.id !== "shortcuts" || shortcutsShown) && (section.id !== "permissions" || permissionsShown)
    && (section.id !== "floating-card" || floatingCardShown) && (section.id !== "crash-reports" || crashReportsShown) && (section.id !== "developer" || developerShown));
  // Updates shown as the last machine behind is updated (a browser, a phone), or Shortcuts as the mouse or trackpad
  // goes (a tablet's keyboard taken off): General.
  useEffect(() => {
    if ((current === "updates" && !updatesShown) || (current === "shortcuts" && !shortcutsShown) || (current === "crash-reports" && !crashReportsShown) || (current === "permissions" && !permissionsShown && mediaKnown)) show("general");
  }, [current, updatesShown, shortcutsShown, crashReportsShown, permissionsShown, mediaKnown]); // eslint-disable-line react-hooks/exhaustive-deps
  // Developer mode turned off from its own page: General, with the focus on its entry rather than lost with the page.
  useEffect(() => {
    if (current !== "developer" || developerShown) return;
    show("general");
    document.getElementById("settings-general")?.focus?.();
  }, [current, developerShown]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (id: string) => {
    const section = SECTIONS.find((entry) => entry.id === id);
    return ownComputer && id === "machines" ? t("settings.section.remoteMachines") : section && "text" in section ? section.text : t(section && "label" in section ? section.label : "settings.title");
  };
  // This device's icon wears its connected dot, as a machine's does.
  const icon = (id: string, size?: number) => ownComputer && id === "machines" ? <OtherMachineIcon size={size ?? 18} />
    : id === "this-computer" ? <StateOnIcon icon={SECTIONS.find((section) => section.id === id)!.icon(size)} status={thisDevice} />
      : SECTIONS.find((section) => section.id === id)!.icon(size);
  // How many new things are under a section (its mark, VARIANTS `section-new`).
  const isNew = (id: string) => news.filter((item) => item.section === id).length;
  // The app's update, unseen: its mark is the Updates entry's, said in words to assistive tech.
  const updated = (id: string) => id === "updates" && updateMark;
  // What needs attention wears the one warning dot the app uses (the stage's title has it too; operator, 2026-10-16):
  // a model chosen but not ready, the microphone not allowed, or a permission the media choice needs not allowed (not one
  // the system can't say: operator, 2026-11-05); said in words on hover and to assistive tech.
  const micBlocked = ["prompt", "requesting", "denied", "missing"].includes(mic.microphone?.state ?? "");
  const mediaBlocked = neededPermission(media.status) !== null;
  const attention = (id: string): MessageKey | null => (id === "transcription" && waits.stt) || (id === "voice" && waits.tts) || (id === "call" && waits.turn)
    ? "settings.section.waiting" : id === "permissions" && micBlocked ? "settings.call.micNotAllowed"
      : id === "permissions" && mediaBlocked ? (media.status?.capture === "restart" ? "settings.call.mediaRestartPending" : "settings.call.mediaPermissionMissing") : null;
  const badge = (id: string) => { const why = attention(id); return why && <Tooltip content={t(why)}><StatusDot kind="attention" size="sm" ring className="ui-nav-badge settings-attention" label={t(why)} /></Tooltip>; };
  // A phone's header says where the person is: Settings on the list, the section on its page, the machine on its own.
  const shownMachine = useRoomStore((state) => state.machines.find((entry) => entry.id === machine) ?? null);
  const title = !phone || level === 1 ? t("settings.title") : level === 3 && shownMachine ? machineName(shownMachine, t) : label(current);
  const parent = level === 3 ? label("machines") : t("settings.title");
  // The current section's indicator in a desktop's nav (ui.css `.ui-nav-indicator`): it slides to the section or machine shown.
  useIndicator(nav, () => currentEntry(nav.current), `${current}/${machine}/${phone}`, ".ui-nav-item");
  // A slide between the list and a page moves them both; between Machines' list and a machine's page, only what is in it.
  const across = motion && (motion.from === 1 || motion.to === 1) ? motion : null;
  const navShown = !phone || level === 1 || !!across;
  const pageShown = !phone || level > 1 || !!across;
  return (
    <dialog ref={setDialog} id="language-settings" className="ui-dialog settings-page" data-layout="page" data-phone={phone || undefined}
      // Named Settings at every level (a deep link to Call is not "Call, dialog"); the title says the level.
      aria-labelledby={phone ? undefined : "settings-title"} aria-label={phone ? t("settings.title") : undefined}>
      <OverlayPortalProvider container={dialog}>
        <SettingsLevelsProvider value={levels}>
        <DialogSurface titleId="settings-title" flush title={title} titleFocusable={phone}
          // Leaving Settings is a back arrow before the title (the runtime binds #settings-close; Esc closes too). A
          // phone's page goes back to its list there instead: the arrow that leaves stays in the page, hidden.
          leading={<>
            {/* Each arrow's tooltip: where it goes (the page's Back: its name; the arrow that leaves: what leaving does). The
              * leaving arrow's press is the runtime's own handler: its tooltip gives React none (Tooltip `boundClick`). */}
            {phone && level > 1 && <Tooltip action content={t("settings.backTo", { page: parent })}>
              <Button variant="ghost" tone="neutral" size="icon" className="settings-back" aria-label={t("settings.backTo", { page: parent })}
                onClick={() => levels.back()}><BackIcon size={20} /></Button>
            </Tooltip>}
            <Tooltip action boundClick content={t("settings.close")}>
              <Button id="settings-close" variant="ghost" tone="neutral" size="icon" className="settings-back" hidden={phone && level > 1}
                aria-label={t("settings.leave")}><ArrowLeftIcon /></Button>
            </Tooltip>
          </>}>
          {/* No Save: every setting applies as it changes. */}
          <form id="language-form" className="settings-layout">
            {/* What fails says so here, under the header, whichever level shows. */}
            <SettingsError />
            <nav ref={nav} className="ui-nav settings-nav" aria-label={t("settings.sections")} hidden={!navShown}
              inert={motionOf(across, 1)?.startsWith("out") || undefined} data-motion={motionOf(across, 1)}>
              {/* One shape behind the current entry, sliding to the next (a desktop's; a phone's menu has no current row). */}
              {!phone && <span className="ui-nav-indicator" aria-hidden />}
              {phone ? <ul className="settings-menu">
                  {sections.map((section) => <li key={section.id}>
                    <MenuRow id={"settings-" + section.id} aria-controls={"pane-" + section.id} icon={<NewOnIcon icon={icon(section.id, 20)} isNew={isNew(section.id) || updated(section.id)} />}
                      // This device is a machine's entry too, named as one: its name, its service's state, new.
                      aria-label={section.id === "this-computer" ? machineEntryName(label(section.id), thisDevice, isNew(section.id), t) : undefined}
                      label={label(section.id)} summary={summaries[section.id]} badge={badge(section.id)} end={<><NewAtEnd isNew={isNew(section.id)} spoken={t("highlights.navNew")} />{updated(section.id) && <span className="sr-only">{t("updates.navAvailable")}</span>}</>}
                      onClick={() => levels.open(section.id)} />
                  </li>)}
                </ul>
                : sections.map((section) => {
                  // This device is a machine's entry too: its name, and its service's state under it, said in its name.
                  const device = section.id === "this-computer";
                  return <Fragment key={section.id}><button type="button" id={"settings-" + section.id} className={device ? "ui-nav-item this-device-entry" : "ui-nav-item"} aria-controls={"pane-" + section.id}
                    aria-current={section.id === current ? section.id === "machines" && machine ? "true" : "page" : undefined} aria-label={device ? machineEntryName(label(section.id), thisDevice, isNew(section.id), t) : undefined}
                    onClick={() => section.id === "machines" ? store?.patch({ settingsSection: "machines", machinesView: { machine: null } }) : show(section.id)}>
                    <NewOnIcon icon={icon(section.id)} isNew={isNew(section.id) || updated(section.id)} />
                    {device ? <MachineEntryCopy name={label(section.id)} status={thisDevice} isNew={isNew(section.id)} /> : <span>{label(section.id)}</span>}
                    {updated(section.id) && <span className="sr-only">{t("updates.navAvailable")}</span>}
                    {badge(section.id)}
                    {!device && <NewAtEnd isNew={isNew(section.id)} spoken={t("highlights.navNew")} />}
                  </button>
                  {/* Each machine under Machines, and Add a machine after them. */}
                  {section.id === "machines" && <MachineNav current={current === "machines"} />}
                  </Fragment>;
                })}
            </nav>
            <div className="settings-content" ref={content} hidden={!pageShown} onScroll={(event) => { scrolled.current = event.currentTarget.scrollTop; }} inert={motionOf(across, 2)?.startsWith("out") || undefined} data-motion={motionOf(across, 2)}>
              <SettingsPanes current={current} language={uiLanguage()} microphone={mic.microphone} access={mic.access} floatingCardShown={floatingCardShown}
                permissionsShown={permissionsShown} shortcutsShown={shortcutsShown} ownComputer={ownComputer} updatesShown={updatesShown} crashReportsShown={crashReportsShown} developerShown={developerShown} />
            </div>
            {/* Settings' own polite region (a machine forgotten), never the call's. */}
            <p className="sr-only" role="status">{said}</p>
          </form>
        </DialogSurface>
        </SettingsLevelsProvider>
      </OverlayPortalProvider>
    </dialog>
  );
}
