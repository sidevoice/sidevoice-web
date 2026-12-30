import { useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Alert, Badge, Button, CopyButton, Group, hasDot, Heading, IconButton, Input, NavItem, Row, Section, Snippet, StatusDot, statusTone, Switch, Text, Tooltip, Truncate } from "@sidevoice/ui/primitives";
import { ConfirmDialog } from "@sidevoice/ui/composites";
import { AddIcon, EditIcon, LinkIcon, OtherMachineIcon, RefreshIcon, SaveIcon, StopIcon, ThisComputerIcon, UnlinkIcon } from "@sidevoice/ui/icons";
import { currentDeviceName } from "../../state/device-name";
import "./machines.css";
import { host, type LocalHostStatus } from "../../host";
import type { HostDeviceView, MachineView } from "../../state/room-types";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import { LocalHostInstallEntry, useLocalInstallOffer } from "../pairing/LocalHostInstallEntry";
import { localHostInstallController } from "../../services/local-host-install";
import { PrepareThisComputer } from "../pairing/PrepareThisComputer";
import { InstallCommandHere } from "../pairing/ConnectorSteps";
import { CONNECTOR_PAIR_DEVICE } from "../pairing/connector-commands";
import { PairDeviceDialog } from "../pairing/PairDeviceDialog";
import { useThisComputerSection } from "../../state/this-computer";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { LocalMachineRow, RemoteMachineRow } from "../settings/MachineRows";
import { AppRow, OfflineState, RunningState, ServiceCardTop, ServiceNotice, useLocalService, useRemoteService } from "../settings/service-version";
import { HostAgentsPanel } from "../settings/HostAgentsPanel";
import { MachineAddresses } from "../settings/MachineAddresses";
import { NewOnIcon, useHighlights } from "../highlights/highlights";
import { motionOf, useSettingsLevels } from "../settings/settings-levels";
import { machineStatus } from "../settings/machine-status";
import { MachineEntryCopy, MachineState, StateOnIcon, machineEntryName, machineEntryTitle } from "../settings/MachineState";
import { canRunLocalHostAction, hostCause, hostStatusText, localHostActionIcon, localHostRecovery, runLocalHostAction, safeLocalHostStatusDetails, type LocalHostAction } from "../settings/local-host-status";
import { uiLocale } from "../../i18n/locale";

function dateText(value: string | number | null | undefined) {
  if (value == null) return "";
  const date = typeof value === "number" ? new Date(value < 1e12 ? value * 1000 : value) : new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat(uiLocale(), { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** A machine's name: the one it has here, else this computer's or an unnamed machine's. */
export function machineName(machine: MachineView, t: Translate) {
  return machine.host || (machine.local ? t("hosts.thisComputer") : t("hosts.unnamed"));
}

/* The paired machines, as Settings' own navigation lists them (MachineNav): under Machines a sub-entry per machine —
 * its name on one line and its state in words on the next (machineStatus words it, here as everywhere), the whole of
 * it in its tooltip and in its name to a screen reader — and Add a machine last. Machines itself is a page of its own
 * (sidevoice-web#593): its machines as rows — the same rows as Settings › Updates', each with its name, its Sidevoice's
 * version and where that stands, a chevron to its page — and Add a machine; with none, a word and Add. The machine chosen
 * has its page in the pane (MachineList), and nothing of the section above it: its state, its service's card, its agents,
 * the devices paired with it (pairing goes from a device to the machine: Add a machine, and pair-device on the machine),
 * and forgetting it. On a phone, whose Settings is a menu of levels (settings-levels.tsx), the same overview is the
 * section's page, and a machine a page of its own under it. */

/** How many new things (agents it found) are under a machine: its entry's mark. */
function useNotice() {
  const news = useHighlights();
  return (machine: MachineView) => machine.pairingId ? news.filter((item) => item.machine === machine.pairingId).length : 0;
}

/** The machines Machines lists: every one, or, with this computer in its own section, the other machines. */
function useListedMachines() {
  const own = useThisComputerSection();
  const machines = useRoomStore((state) => state.machines);
  return own ? machines.filter((machine) => !machine.local) : machines;
}

/** What Machines' row says under its name in a phone's Settings: none yet; the one machine and its state; how many, and
 *  how many of them connected. */
export function useMachinesSummary() {
  const t = translator();
  const own = useThisComputerSection();
  const machines = useListedMachines();
  const status = useRoomStore((state) => state.facts.localHostStatus);
  if (!machines.length) return t("settings.summary.machinesNone");
  if (machines.length > 1) return t("settings.summary.machines", { n: machines.length, online: machines.filter((machine) => machine.state === "connected").length });
  return t("settings.summary.machine", { machine: machineName(machines[0], t), state: machineStatus(machines[0], status, own, t).short });
}

/** The machine whose page is shown: the one chosen; none, the overview of them all. */
function shownMachine(machines: MachineView[], picked: string | null) {
  return (picked ? machines.find((machine) => machine.id === picked) : null) ?? null;
}

/** The machines under Machines in Settings' navigation, and Add a machine after them. */
export function MachineNav({ current }: { current: boolean }) {
  const t = translator();
  // With this device in a section of its own, these are the remote machines, and said so.
  const own = useThisComputerSection();
  const machines = useListedMachines();
  const status = useRoomStore((state) => state.facts.localHostStatus);
  const picked = useRoomStore((state) => state.facts.machinesView.machine);
  const store = useContext(RoomStoreContext);
  const notice = useNotice();
  const shown = shownMachine(machines, picked);
  return (
    <div className="machine-nav">
      {machines.map((machine) => {
        const name = machineName(machine, t);
        // This computer, listed here only where it has no section of its own, reads as any machine.
        const state = machineStatus(machine, status, own, t);
        const isNew = notice(machine);
        // Its tooltip: its whole name and state (an entry never grows past the column), and This computer for this one.
        const tip = machine.local && name !== t("hosts.thisComputer") ? `${t("hosts.thisComputer")} · ${machineEntryTitle(name, state)}` : machineEntryTitle(name, state);
        // Its icon — this computer's, or another machine's, as the setup's two choices show them — with the connected dot and
        // the "new" mark on it; then its name and, where it is said, its state. An entry never grows past the column.
        return (
          <Tooltip key={machine.id} action content={tip}>
            <NavItem sub className="machine-entry"
              aria-label={machineEntryName(name, state, isNew, t)}
              data-name={name} data-state={machine.state} data-local={machine.local || undefined}
              current={current && shown?.id === machine.id}
              onClick={() => store?.patch({ settingsSection: "machines", machinesView: { machine: machine.id } })}
              icon={<span className="machine-nav-icon">
                <NewOnIcon icon={<StateOnIcon icon={machine.local ? <ThisComputerIcon size={18} /> : <OtherMachineIcon size={18} />} status={state} />} isNew={isNew} />
              </span>}>
              <MachineEntryCopy name={name} status={state} isNew={isNew} />
            </NavItem>
          </Tooltip>
        );
      })}
      {/* "Add" shows; its whole name is its tooltip. */}
      <Tooltip action content={t(own ? "hosts.addRemote" : "hosts.add")}>
        <NavItem sub className="machine-nav-add" icon={<AddIcon />}
          aria-label={t(own ? "hosts.addRemote" : "hosts.add")} onClick={() => window.sidevoiceActions?.openPairing()}>{t("hosts.addShort")}</NavItem>
      </Tooltip>
    </div>
  );
}

export function MachineList() {
  const t = translator();
  const machines = useListedMachines();
  const own = useThisComputerSection();
  const agentRequest = useRoomStore((state) => state.facts.settingsAgentRequest);
  const status = useRoomStore((state) => state.facts.localHostStatus);
  const picked = useRoomStore((state) => state.facts.machinesView.machine);
  const store = useContext(RoomStoreContext);
  const localMachine = useRoomStore((state) => state.machines.find((machine) => machine.local) ?? null);
  const hasLocalHost = !!localMachine || status.state !== "absent";
  const installOffer = useLocalInstallOffer();

  // Asked for a machine's agents (an agent waiting): that machine's page, once per request. `machines` is a new list
  // after every change to the store, this patch included: the request is answered once, and only with a change, or
  // the two would feed each other without end.
  const answered = useRef<number | null>(null);
  useEffect(() => {
    if (!agentRequest?.fp || answered.current === agentRequest.id) return;
    const machine = machines.find((entry) => entry.pairingId === agentRequest.fp);
    if (!machine) return;
    answered.current = agentRequest.id;
    if (picked !== machine.id) store?.patch({ machinesView: { machine: machine.id } });
  }, [agentRequest, machines, picked]);

  const levels = useSettingsLevels();
  const notice = useNotice();
  // The machine whose page a phone shows went (forgotten here, or revoked elsewhere): back to the list, without a slide —
  // what it showed is gone — and, forgotten here, said so: its page and its control went with it.
  const forgetting = useRef<{ id: string; name: string } | null>(null);
  const gone = levels.phone && levels.level === 3 && !!picked && !machines.some((machine) => machine.id === picked);
  useEffect(() => {
    if (!gone) return;
    if (forgetting.current?.id === picked) levels.say(t("settings.machineForgotten", { machine: forgetting.current.name }));
    forgetting.current = null;
    levels.back({ instantly: true });
  }, [gone]);
  // The same on a desktop, where the pane goes back to the overview: the machine whose page it showed is gone. Its control
  // went with the focus that was on it (the document has it now): the overview's first row takes it, else Add a machine;
  // focus that was elsewhere stays there. Said, forgotten here, as a phone's is.
  const shownPage = useRef<string | null>(null);
  useEffect(() => {
    if (levels.phone) return;
    if (picked && machines.some((machine) => machine.id === picked)) { shownPage.current = picked; return; }
    if (!shownPage.current || picked !== shownPage.current) return;
    shownPage.current = null;
    if (forgetting.current?.id === picked) levels.say(t("settings.machineForgotten", { machine: forgetting.current.name }));
    forgetting.current = null;
    store?.patch({ machinesView: { machine: null } });
    if (document.activeElement && document.activeElement !== document.body) return;
    requestAnimationFrame(() => (document.querySelector<HTMLElement>("#machines [data-machine-row]") ?? document.querySelector<HTMLElement>("#machines .machines-add button, #pair-device-open"))?.focus());
  }, [picked, machines, levels.phone]);

  // Preparing this computer is offered beside it: as on the no-machine screen, that is the first way and Add the second.
  const installBeside = !own && !hasLocalHost && installOffer.offered;
  const empty = machines.length === 0 && <div className="machines-empty"><Text tone="muted">{t(own ? "hosts.noneOther" : "hosts.none")}</Text>
    <Tooltip action content={t(own ? "hosts.addRemote" : "hosts.add")}>
      <Button id="pair-device-open" variant={installBeside ? "secondary" : "primary"} aria-label={t(own ? "hosts.addRemote" : "hosts.add")}
        onClick={() => window.sidevoiceActions?.openPairing()}><AddIcon />{t("hosts.addShort")}</Button>
    </Tooltip></div>;
  // Preparing this computer is its own section's, when it has one.
  const install = !own && <LocalHostInstallEntry showCta={!hasLocalHost} className="local-install-entry--machines" holdSuccess />;
  // A machine's page: a level down on a phone, the pane's whole page on a desktop.
  const open = (machine: MachineView) => levels.phone ? levels.open("machines", machine.id) : store?.patch({ machinesView: { machine: machine.id } });
  // The overview: each machine a row — its name, its Sidevoice's version, where that stands, a chevron — then Add a machine.
  const overview = <>
    {machines.length > 0 && <Group>
      {/* This computer, listed here only where it has no section of its own, is This device's row, as in Updates. */}
      {machines.map((machine) => machine.local
        ? <LocalMachineRow key={machine.id} machine={machine} name={machineName(machine, t)} isNew={notice(machine)} onOpen={() => open(machine)} />
        : <RemoteMachineRow key={machine.id} machine={machine} name={machineName(machine, t)} isNew={notice(machine)} onOpen={() => open(machine)} />)}
    </Group>}
    {empty}
    {machines.length > 0 && <div className="machines-add"><Tooltip action content={t(own ? "hosts.addRemote" : "hosts.add")}>
      <Button variant="secondary" size="sm" aria-label={t(own ? "hosts.addRemote" : "hosts.add")}
        onClick={() => window.sidevoiceActions?.openPairing()}><AddIcon />{t("hosts.addShort")}</Button>
    </Tooltip></div>}
    {install}
  </>;
  if (levels.phone) {
    const page = picked ? machines.find((machine) => machine.id === picked) ?? null : null;
    // The list and a machine's page share the pane's scroll: during a slide both are drawn, the one left held where it
    // was scrolled (`shift`).
    const sub = levels.motion && levels.motion.from > 1 && levels.motion.to > 1 ? levels.motion : null;
    const held = (level: 2 | 3) => (motionOf(sub, level)?.startsWith("out") ? { "--level-shift": `${sub!.shift}px` } as CSSProperties : undefined);
    return (
      <Section id="machines" title={t(own ? "hosts.titleRemote" : "hosts.title")}>
        <div className="settings-sublevels">
          <div className="settings-sublevel" hidden={levels.level !== 2 && !sub} inert={motionOf(sub, 2)?.startsWith("out") || undefined} data-motion={motionOf(sub, 2)} style={held(2)}>
            <Text size="sm" className="machines-description">{t("hosts.description")}</Text>
            {overview}
          </div>
          <div className="settings-sublevel" hidden={levels.level !== 3 && !sub} inert={motionOf(sub, 3)?.startsWith("out") || undefined} data-motion={motionOf(sub, 3)} style={held(3)}>
            {page && <HostDetail machine={page} name={machineName(page, t)} onForget={() => { forgetting.current = { id: page.id, name: machineName(page, t) }; }} />}
          </div>
        </div>
      </Section>
    );
  }
  const shown = shownMachine(machines, picked);
  // A machine's page shows that machine and nothing about the section: no "Remote machines", no description.
  if (shown) return (
    <Section id="machines">
      {/* Hidden on a desktop, where the machines are under Machines in Settings' own navigation. */}
      <div className="machines-inline"><MachineNav current /></div>
      <HostDetail machine={shown} name={machineName(shown, t)} onForget={() => { forgetting.current = { id: shown.id, name: machineName(shown, t) }; }} />
    </Section>
  );
  return (
    <Section id="machines" title={t(own ? "hosts.titleRemote" : "hosts.title")} description={t("hosts.description")}>
      <div className="machines-inline"><MachineNav current /></div>
      {overview}
    </Section>
  );
}

/** This computer as a section of its own: not prepared, preparing it — the setup's two ways (PrepareThisComputer),
 *  under the install's panel; prepared, its page as Machines shows it — whether it answers, its Sidevoice service, its agents, the devices
 *  paired with it. */
export function ThisComputerSettings() {
  const t = translator();
  const local = useRoomStore((state) => state.machines.find((machine) => machine.local) ?? null);
  const status = useRoomStore((state) => state.facts.localHostStatus);
  const install = useSyncExternalStore(localHostInstallController.subscribe, localHostInstallController.getSnapshot);
  const preparing = install.phase !== "idle" && install.source === "no-machine"
    && (install.phase === "installing" || !local?.pairingId);
  const store = useContext(RoomStoreContext);
  // Titled with this device's name; renaming it is General's (its one place), where the pencil takes you. Follows the
  // name as it is set, so a rename made while this page is mounted (the setup's) shows at once.
  useRoomStore((state) => state.facts.deviceName);
  const name = currentDeviceName();
  const rename = () => store?.patch({ settingsSection: "general", settingsFocus: "device-name" });
  return (
    <Section id="this-computer" title={<span className="this-device-title">{name}
      <IconButton size="sm" className="this-device-rename" label={t("hosts.renameDevice")} onClick={rename}><EditIcon size={14} /></IconButton>
    </span>}>
      {local && status.state !== "absent" && !preparing ? <HostDetail machine={local} name={machineName(local, t)} untitled />
        : <div className="this-computer-prepare">
            {status.state === "absent" && install.phase === "idle" && <Text className="this-computer-absent">{t("hosts.status.absent")}</Text>}
            <Text>{t("localInstall.description")}</Text>
            <LocalHostInstallEntry showCta={false} source="no-machine" holdSuccess anotherMachine={false} className="local-install-entry--machines" />
            <PrepareThisComputer id="this-computer-prepare" />
          </div>}
    </Section>
  );
}

/** A machine's page: whether it answers and how, then this computer's service (the local one), its agents, the devices
 *  paired with it, and forgetting it. */
function HostDetail({ machine, name, untitled = false, onForget }: { machine: MachineView; name: string; untitled?: boolean; onForget?: () => void }) {
  const t = translator();
  const own = useThisComputerSection();
  // Renaming the machine on this device: the name being typed, or null.
  const [naming, setNaming] = useState<string | null>(null);
  // Not a form: Settings is one, and a form inside it would submit the page.
  const saveAlias = () => { window.sidevoiceActions?.renameMachine?.(machine.pairingId || machine.id, naming?.trim() || null); setNaming(null); };
  const status = useRoomStore((state) => state.facts.localHostStatus);
  const agentRequest = useRoomStore((state) => state.facts.settingsAgentRequest);
  const agents = useRef<HTMLElement>(null);
  // Asked for its agents (a new agent waiting): its agents in view.
  useEffect(() => { if (agentRequest?.fp && agentRequest.fp === machine.pairingId) agents.current?.scrollIntoView?.({ block: "start" }); }, [agentRequest, machine.pairingId]);
  // Its state, as This device's section says it where this is that section's page; the hint of what to do, if any.
  const state = machineStatus(machine, status, own, t);
  return (
    <section className="host-detail" aria-label={name}>
      {!machine.local && <RemoteServiceNotice machine={machine} name={name} nameId={"host-name-" + machine.id} />}
      <header className={untitled ? "host-detail-header" : "host-detail-header host-detail-header--named"}>
        <span className="machine-icon" aria-hidden="true">{machine.local ? <ThisComputerIcon size={20} /> : <OtherMachineIcon size={20} />}</span>
        <div className="host-detail-copy">
          {untitled ? null : naming !== null ? <div className="host-rename" role="group" aria-label={t("hosts.renameLabel")}>
              <Input size="sm" aria-label={t("hosts.renameLabel")} value={naming} maxLength={60} autoFocus onChange={(event) => setNaming(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setNaming(null); } if (event.key === "Enter") { event.preventDefault(); saveAlias(); } }} />
              <span className="host-rename-actions">
                <Button size="sm" variant="secondary" onClick={() => setNaming(null)}>{t("hosts.cancel")}</Button>
                <Button size="sm" variant="primary" onClick={saveAlias}><SaveIcon />{t("hosts.devices.renameSave")}</Button>
              </span>
            </div>
            : <Heading level={2} size="xl" className="host-name" id={"host-name-" + machine.id} focusTarget>{name}
              {machine.pairingId && <IconButton size="sm" className="host-rename-open" label={t("hosts.rename", { machine: name })}
                onClick={() => setNaming(name)}><EditIcon size={14} /></IconButton>}
            </Heading>}
          {/* Renamed here: whose name it really is, and the way back to it. */}
          {!untitled && machine.alias && naming === null && <Text tone="muted" className="host-alias">{t("hosts.aliasOf", { name: machine.machineHost ?? "" })}
            <Button variant="link" onClick={() => window.sidevoiceActions?.renameMachine?.(machine.pairingId || machine.id, null)}>{t("hosts.aliasReset")}</Button></Text>}
          {/* Its state at length, under its name. A remote machine's is said as it changes; this computer's service card
              says its own, so the page has one live state. */}
          <Text className="host-detail-state"><MachineState status={state} form="long" live={!machine.local} /></Text>
          {state.hint && <Text size="sm" className="host-detail-hint">{state.hint}</Text>}
          {/* No longer paired (the machine removed this device): pairing it again is a new code from it, in Add a
              machine; forgetting it is at the page's foot. */}
          {state.key === "unpaired" && !machine.local && <Button size="sm" variant="primary" className="host-pair-again"
            onClick={() => window.sidevoiceActions?.openPairing()}><LinkIcon />{t("hosts.machineState.unpaired.pair")}</Button>}
        </div>
      </header>
      {/* The app's own version, a row of its own on This device only: it is not the service's. */}
      {machine.local && untitled && <section className="host-section"><AppRow t={t} /></section>}
      {/* Sidevoice on the machine, as a card on every machine's page: this computer's with its controls; another's to read. */}
      <section className="host-section" aria-labelledby={"host-status-" + machine.id}>
        {machine.local ? <LocalHostStatusPanel machine={machine} status={status} titleId={"host-status-" + machine.id} />
          : <RemoteHostCard machine={machine} name={name} titleId={"host-status-" + machine.id} />}
      </section>
      <MachineAddresses machine={machine} />
      <section className="host-section" ref={agents}>
        <HostAgentsPanel fp={machine.pairingId ?? null} />
      </section>
      <section className="host-section">
        <MachineDevicesPanel machine={machine} name={name} />
      </section>
      {!machine.local && machine.pairingId && <ForgetMachine machine={machine} name={name} onForget={onForget} />}
    </section>
  );
}

/** Forgetting a remote machine, at its page's foot: asked first, in its question (ConfirmDialog) — it unpairs this
 *  device from it — and, the machine not answering, done here and told to it when it is back (the controller keeps what
 *  it needs to). `onForget`: told as it is forgotten (a phone's Settings says so once it is gone). */
function ForgetMachine({ machine, name, onForget }: { machine: MachineView; name: string; onForget?: () => void }) {
  const t = translator();
  const [asking, setAsking] = useState(false);
  return (
    <section className="host-section host-forget" aria-label={t("hosts.forget", { machine: name })}>
      <Button variant="ghost" tone="danger" size="sm" aria-haspopup="dialog" onClick={() => setAsking(true)}><UnlinkIcon />{t("hosts.forget", { machine: name })}</Button>
      <ConfirmDialog open={asking} className="host-forget-dialog" title={t("hosts.forgetTitle", { machine: name })}
        confirm={t("hosts.forgetConfirm")} icon={<UnlinkIcon />} onCancel={() => setAsking(false)}
        onConfirm={() => { setAsking(false); onForget?.(); void window.sidevoiceActions?.forgetMachine(machine.pairingId!); }}>
        <Text>{t("hosts.forgetHint", { machine: name })}</Text>
        {machine.state !== "connected" && <Text tone="muted">{t("hosts.forgetOffline", { machine: name })}</Text>}
      </ConfirmDialog>
    </section>
  );
}

/** A remote machine's service out of date or newer than supported: its notice, first on its page, above its name. Not
 *  answering, none: what was last known of it is not where it stands now. Closed, focus goes to the machine's name. */
function RemoteServiceNotice({ machine, name, nameId }: { machine: MachineView; name: string; nameId: string }) {
  const service = useRemoteService(machine);
  if (service.offline) return null;
  return <ServiceNotice who={machine.pairingId ?? machine.id} info={service} machine={name} command={service.command}
    onClosed={() => document.getElementById(nameId)?.focus()} t={translator()} />;
}

/** Another machine's Sidevoice service, to read: the same card as this computer's, without its controls — its running state
 *  at the right, its version with where it stands against the minor this app works with, and its port; what to do about it
 *  is the page's notice (RemoteServiceNotice). Not answering, "Offline" and what was last known of it (its
 *  version, its port), nothing else. Titled as this computer's card ("Sidevoice service"): its page names the machine
 *  already. How this device reaches it is its page's header's; no controls: it is run there. */
function RemoteHostCard({ machine, name, titleId }: { machine: MachineView; name: string; titleId: string }) {
  const t = translator();
  const service = useRemoteService(machine);
  const { offline } = service;
  useEffect(() => { if (machine.pairingId && machine.state === "connected") void window.sidevoiceActions?.loadMachineInfo?.(machine.pairingId); }, [machine.pairingId, machine.state]);
  return (
    <div className="host-status-card" data-remote data-tone={offline ? undefined : statusTone("connected")}>
      <ServiceCardTop titleId={titleId} info={service} port={service.port} offline={offline} end={offline ? <OfflineState t={t} /> : <RunningState t={t} />} t={t} />
    </div>
  );
}

/** The icon one of this computer's actions wears (localHostActionIcon), or none. */
function ActionIcon({ label }: { label: MessageKey }) {
  const Icon = localHostActionIcon(label);
  return Icon ? <Icon /> : null;
}

/* This computer's service as a status card: its state with its dot, first, in This device's words (machineStatus, as
 * the app reads the service here), said as it changes; its version ("Sidevoice 0.8.1");
 * Start at sign-in as a switch; and the card's actions — Restart and Stop while it runs (Stop asks first when calls are
 * active, as they end), Start when stopped, Retry or Reinstall when it failed. What failed, its log and details below. */
function LocalHostStatusPanel({ machine, status, titleId }: { machine: MachineView; status: LocalHostStatus; titleId: string }) {
  const t = translator();
  const [busy, setBusy] = useState<LocalHostAction | null>(null);
  const [note, setNote] = useState("");
  const [confirmStop, setConfirmStop] = useState(false);
  const details = safeLocalHostStatusDetails(status);
  const statusMessage = hostStatusText(status, t);
  const hasMethod = (action: LocalHostAction) => canRunLocalHostAction(action);
  const state = machineStatus(machine, status, true, t);
  const service = useLocalService();
  // Unknown is not none: Stop asks unless the service says no call is on.
  const calls = details.calls;
  // Each with the words it is said in, and so its icon (localHostActionIcon).
  const buttons: { action: LocalHostAction; label: MessageKey; variant: "primary" | "secondary" | "ghost" }[] = [];
  if (status.state === "running") {
    if (hasMethod("restart")) buttons.push({ action: "restart", label: "hosts.restart", variant: "secondary" });
    if (hasMethod("stop")) buttons.push({ action: "stop", label: "hosts.stop", variant: "ghost" });
  }
  // Stopped, failed or refused: what brings it back.
  const recovery = localHostRecovery(status);
  if (recovery) buttons.push({ action: recovery.action, label: recovery.label, variant: "primary" });
  // Any failure has the repair path too, whatever the system's service says of itself: reinstalling.
  if (["failed", "service-failed", "refused", "incompatible"].includes(status.state) && hasMethod("serviceInstall"))
    buttons.push({ action: "serviceInstall", label: "hosts.reinstall", variant: "secondary" });
  const installed = status.installed ?? (status.service !== "none" && status.service !== undefined);
  const loginAction: LocalHostAction | null = status.state === "absent" || (!installed && status.state === "not-installed") ? null
    : installed ? hasMethod("serviceUninstall") ? "serviceUninstall" : null
      : hasMethod("serviceInstall") ? "serviceInstall" : null;
  async function run(action: LocalHostAction) {
    if (busy) return;
    setBusy(action);setNote("");
    try { await runLocalHostAction(action); }
    catch { setNote(t("hosts.actionFailed")); }
    // Its buttons change with the state: the focus goes back to the card's title rather than to the page. Stopped or
    // not, Stop's question goes: what happened is the card's to say (its state, or that it failed).
    finally { setBusy(null); if (action === "stop") setConfirmStop(false); requestAnimationFrame(() => document.getElementById(titleId)?.focus()); }
  }
  const bridge = host().localHost;
  const canSetLogin = typeof bridge?.setStartAtLogin === "function";
  async function setLogin(enabled: boolean) {
    if (busy || !bridge?.setStartAtLogin) return;
    setBusy(loginAction);setNote("");
    try { await bridge.setStartAtLogin(enabled); }
    catch { setNote(t("hosts.actionFailed")); }
    finally { setBusy(null); }
  }
  const cause = status.failure ? hostCause(status, t) : "";
  const failureAt = dateText(details.failure?.at);
  const failed = status.state === "failed" || status.state === "service-failed";
  return (
    <div className="host-status-card" data-state={status.state} data-tone={statusTone(state.status)}>
      {/* "Sidevoice service": the page is this computer's already, so its name is not said again. The service's version — the
          Sidevoice the person installed, never the core's or the connector's, nor the app's, which has its own row — and
          where it stands: up to date, updating itself, waiting for a call to end, newer than the app supports; then its port. */}
      <ServiceCardTop notice titleId={titleId} info={service} progress={service.progress} port={service.port} t={t}
        guidance={service.incompatible ? t(service.api == null ? "hosts.update.incompatibleUnknown" : "hosts.update.incompatible", { api: service.api ?? 0 }) : null}
        end={<span className="host-status-state" role="status">{hasDot(state.status) && <StatusDot kind={state.status} size="md" className="host-status-dot" />}{state.short}</span>} />
      {/* What the state means where it says more than its word. */}
      {/* Running or stopped, the state's word says it ("Running", "Not started") and Start follows: no sentence repeats it.
          Whether it starts at sign-in is its switch's alone, below. */}
      {status.state !== "running" && status.state !== "stopped-by-person" && <Text className="host-status-summary">{statusMessage}</Text>}
      {/* Incompatible ends on "Update it:": the install command, which updates it, follows — as in the setup. */}
      {status.state === "incompatible" && <InstallCommandHere />}
      {cause && status.state === "backoff" && <Text tone="muted">{cause}</Text>}
      {status.failure && failed && (details.attempts !== undefined || !!failureAt) && (
        <div className="host-failure-details">
          {details.attempts !== undefined && <Text>{details.limit
            ? t("hosts.failureAttemptsLimit", { attempts: details.attempts, limit: details.limit })
            : t("hosts.failureAttempts", { attempts: details.attempts })}</Text>}
          {failureAt && <Text>{t("hosts.failureAt", { time: failureAt })}</Text>}
        </div>
      )}
      {/* Start at sign-in is its own: it changes only whether the service starts at the next sign-in, never whether it
          runs now. Where the app can only set it by installing or removing the service (which starts or stops it too),
          it is shown, and says why it cannot change here. The row is the switch's label: a press on its words toggles it. */}
      {loginAction && <label className="host-status-login">
        <span><Text as="span" size="md" weight="medium">{t("hosts.startAtSignIn")}</Text>
          <Text as="span" size="sm" tone="muted" className="host-status-login-hint">{t(canSetLogin ? "hosts.startAtSignInHint" : "hosts.startAtSignInUnavailable")}</Text></span>
        <Switch checked={installed} disabled={!!busy || !canSetLogin} aria-label={t("hosts.startAtSignIn")} onChange={(next) => void setLogin(next)} />
      </label>}
      {(buttons.length > 0 || failed) && <div className="host-action-list host-status-actions" data-quiet-danger>
          {buttons.map(({ action, label, variant }) => <Button key={action} size="sm" variant={variant} tone={action === "stop" ? "danger" : undefined} loading={busy === action} disabled={!!busy && busy !== action}
            aria-haspopup={action === "stop" && calls !== 0 ? "dialog" : undefined}
            onClick={() => action === "stop" && calls !== 0 ? setConfirmStop(true) : void run(action)}><ActionIcon label={label} />{t(label)}</Button>)}
          {failed && hasMethod("revealLog") && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void run("revealLog")}>{t("hosts.viewLog")}</Button>}
          {/* The one copy action (CopyButton); its details are not on the card, so it has no text to select if refused. */}
          {failed && <CopyButton labelled variant="ghost" size="sm" disabled={!!busy} label={t("hosts.copyDetails")} text={() => JSON.stringify(details, null, 2)} />}
        </div>}
      {/* Stop, while calls may be on (unknown is not none), asks first: they end. Open while it stops; then gone with it. */}
      <ConfirmDialog open={confirmStop} className="host-stop-dialog" title={t("hosts.stopTitle")} confirm={t("hosts.stop")} icon={<StopIcon />}
        busy={busy === "stop"} status={t("hosts.working")} onCancel={() => setConfirmStop(false)} onConfirm={() => void run("stop")}>
        <Text>{t("hosts.stopCallsEnd")}</Text>
      </ConfirmDialog>
      {note && <Text tone="muted" announce="polite">{note}</Text>}
    </div>
  );
}

/* The devices paired with a machine (its page's Paired devices): each with when it paired and was last seen, and Revoke for
 * any but this device. Pairing another starts here too. On this computer, where the app makes pairing codes, Pair a device
 * at the list's head opens its code (PairDeviceDialog, which says when a device pairs), and the list is read again as it closes: the device it paired
 * shows. Anywhere else (another machine, or a host that makes no codes: a browser) codes are made on the machine itself:
 * the command to run there, under the list. */
function MachineDevicesPanel({ machine, name }: { machine: MachineView; name: string }) {
  const t = translator();
  const [devices, setDevices] = useState<HostDeviceView[]>([]);
  const [devicesFor, setDevicesFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deviceNote, setDeviceNote] = useState("");
  const deviceEpoch = useRef(0);
  const devicesHeading = useRef<HTMLHeadingElement>(null);
  const local = !!machine.local;
  const usable = machine.state === "connected" && !!machine.pairingId;
  // This computer's codes, where the app makes them; none for another machine's page.
  const bridge = local ? host().localHost : null;
  const canPair = typeof bridge?.pairingCode === "function";
  const [pairing, setPairing] = useState(false);
  // What says why Pair a device can't be used now (the machine unavailable).
  const unavailableId = useId();
  const list = () => local ? window.sidevoiceActions?.localHostDevices?.() : window.sidevoiceActions?.machineDevices?.(machine.pairingId!);
  // This device by the name it has here (its setting, else its default), however the machine last heard it.
  useRoomStore((state) => state.facts.deviceName);
  const ownName = currentDeviceName();
  const shownName = (device: HostDeviceView) => (device.current && ownName) || device.name || t("hosts.devices.thisDevice");
  const drop = (id: string) => local ? window.sidevoiceActions?.revokeLocalHostDevice?.(id) : window.sidevoiceActions?.revokeMachineDevice?.(machine.pairingId!, id);
  const pairingKey = machine.pairingId || "";
  // A machine's own Sidevoice (paired with itself) is never listed: on this computer's page that is this device itself.
  const visibleDevices = usable && devicesFor === pairingKey ? devices.filter((device) => device.kind !== "local") : [];

  async function refresh() {
    const epoch = ++deviceEpoch.current;
    if (!usable) { setError(true);setDevices([]);return; }
    if (!(local ? window.sidevoiceActions?.localHostDevices : window.sidevoiceActions?.machineDevices)) { setError(true);return; }
    setLoading(true);setError(false);
    try { const next = await list() ?? [];if (deviceEpoch.current === epoch && usable) {setDevices(next);setDevicesFor(pairingKey)} }
    catch { if (deviceEpoch.current === epoch && usable) setError(true); }
    finally { if (deviceEpoch.current === epoch) setLoading(false); }
  }
  // Reading the list again: its failure's only way back, left in its place when the alert's × puts it away.
  const retry = <Button variant="secondary" size="sm" onClick={() => void refresh()}><RefreshIcon />{t("hosts.retry")}</Button>;
  // Read again where nothing is under way (Pair a device closed): quietly — the list as it was until the new one comes,
  // and as it was if that fails.
  async function reread() {
    if (!usable || loading || !(local ? window.sidevoiceActions?.localHostDevices : window.sidevoiceActions?.machineDevices)) return;
    const epoch = ++deviceEpoch.current;
    try { const next = await list() ?? []; if (deviceEpoch.current === epoch) { setDevices(next); setDevicesFor(pairingKey); setError(false); } }
    catch { /* The list stays as it was. */ }
  }
  useEffect(() => {
    deviceEpoch.current++;
    setLoading(false);
    setConfirmId(null);
    setDevices([]);setDevicesFor(null);
    setDeviceNote("");
    if (!usable) {
      setError(true);
      return;
    }
    setError(false);
    void refresh();
  }, [usable, machine.pairingId]);
  async function revoke(id: string) {
    if (!usable || !(local ? window.sidevoiceActions?.revokeLocalHostDevice : window.sidevoiceActions?.revokeMachineDevice)) return;
    const epoch = ++deviceEpoch.current;
    setLoading(true);setError(false);
    let revoked = false;
    try {
      await drop(id);
      if (deviceEpoch.current !== epoch || !usable) return;
      revoked = true;
      setConfirmId(null);setDeviceNote(t("hosts.devices.revoked"));
      const next = await list() ?? [];
      if (deviceEpoch.current === epoch && usable) {setDevices(next);setDevicesFor(pairingKey)}
    }
    catch { if (deviceEpoch.current === epoch && usable) setError(true); }
    finally {
      // Revoked or not, its question goes: what failed is the list's to say, under it.
      if (deviceEpoch.current === epoch) { setLoading(false); setConfirmId(null); }
      // Its row is gone with the focus its question gave back to it: the list's heading takes it, as where to read on.
      if (revoked) requestAnimationFrame(() => { if (!document.activeElement?.isConnected || document.activeElement === document.body) devicesHeading.current?.focus(); });
    }
  }
  // The device whose revoking is asked (one question for the list), named as its button names it.
  const asked = visibleDevices.find((device) => device.device_id === confirmId);
  const askedName = asked ? asked.name || asked.device_id : "";
  return (
    <div className="host-devices-panel">
      <div className="host-devices-head">
        <Heading level={4} ref={devicesHeading} focusTarget>{t("hosts.tab.devices")}</Heading>
        {canPair && <Button variant="secondary" size="sm" aria-haspopup="dialog" disabled={!usable} blockedBy={usable ? undefined : unavailableId}
          onClick={() => setPairing(true)}><AddIcon />{t("hosts.devices.pair")}</Button>}
      </div>
      {usable && loading && <Text tone="muted" announce="polite">{t("hosts.working")}</Text>}
      {/* The list is read once as the page opens; reading it again is offered only when that failed. */}
      {!usable && <Text tone="muted" announce="assertive" id={unavailableId}>{t("hosts.devices.unavailable")}</Text>}
      {usable && error && !loading && <Alert tone="danger" live title={t("hosts.devices.loadFailed")} action={retry} remains={retry} />}
      {usable && deviceNote && <Text tone="muted" announce="polite">{deviceNote}</Text>}
      {usable && !loading && !error && visibleDevices.length === 0 && <Text tone="muted">{t(local ? "hosts.devices.emptyOthers" : "hosts.devices.empty")}</Text>}
      {visibleDevices.length > 0 && <Group><ul className="host-device-list">
        {visibleDevices.map((device) => (
          <li className="host-device-row" key={device.device_id}>
            <div className="host-device-copy">
              {/* The name and, on the same line, whether it is this device: the name gives way (an ellipsis), the tag never. */}
              <span className="host-device-title">
                {/* This device by the name it has now (General's), however the machine last heard it. */}
                <Truncate><Text as="strong">{shownName(device)}</Text></Truncate>
                {device.current && <Badge tone="accent" className="host-device-badge">{t("hosts.devices.thisDevice")}</Badge>}
              </span>
              {dateText(device.created_at) && <Text as="span" tone="muted" className="host-device-date">{t("hosts.devices.created", { date: dateText(device.created_at) })}</Text>}
              {dateText(device.last_seen_at) && <Text as="span" tone="muted" className="host-device-date">{t("hosts.devices.lastSeen", { date: dateText(device.last_seen_at) })}</Text>}
            </div>
            {usable && device.kind !== "local" && !device.current && <Button variant="ghost" tone="danger" size="sm" disabled={loading} aria-haspopup="dialog"
              onClick={() => setConfirmId(device.device_id)}><UnlinkIcon />{t("hosts.devices.revoke", { device: device.name || device.device_id })}</Button>}
          </li>
        ))}
      </ul></Group>}
      {/* Codes made on the machine itself: the command to run there (or to have an agent there run). */}
      {!canPair && <Group><Row label={t("hosts.devices.pairAnother")} description={t("hosts.devices.pairOnMachine", { machine: name })} block>
        <Snippet text={CONNECTOR_PAIR_DEVICE} label={t("noMachine.copyPairCommand")} />
      </Row></Group>}
      {canPair && <PairDeviceDialog open={pairing} create={() => bridge!.pairingCode!()}
        paired={{ list: async () => await list() ?? [], revoke: async (id) => { await drop(id); } }} onClose={() => { setPairing(false); void reread(); }} />}
      <ConfirmDialog open={!!asked} className="device-revoke-dialog" title={t("hosts.devices.revokeTitle", { device: askedName })}
        confirm={t("hosts.devices.revoke", { device: askedName })} icon={<UnlinkIcon />} busy={loading} status={t("hosts.working")}
        onCancel={() => setConfirmId(null)} onConfirm={() => { if (asked) void revoke(asked.device_id); }}>
        <Text>{t("hosts.devices.revokeConsequence")}</Text>
      </ConfirmDialog>
    </div>
  );
}
