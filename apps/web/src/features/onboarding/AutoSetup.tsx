import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Badge, Button, Group, Heading, ProgressBar, Row, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { ConnectorIcon, ArrowRightIcon, BackIcon, EndOfTurnIcon, SidevoiceMark, ThisComputerIcon, TranscriptionIcon, VoicesIcon } from "@sidevoice/ui/icons";
import { formatBytes, useDialogFocusReturn } from "@sidevoice/ui";
import { translator, type MessageKey, type Translate } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { PermissionsList } from "../permissions/PermissionsList";
import { HostAgentsPanel } from "../settings/HostAgentsPanel";
import { PairMachine } from "../pairing/PairMachine";
import { useOnboarding } from "./onboarding-context";
import { MicrophoneContinue, PermissionsStep } from "./PermissionsStep";
import { SkipConfirm } from "./Wizard";
import { autoSetup, type AutoItem, type AutoSetupSnapshot } from "./auto-setup";
import "./onboarding.css";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): the automatic first-run setup, in the setup's own frame
 * (Wizard's). Nothing is chosen: this computer's service, then the end of turn, transcription and the voice the engine
 * recommends, downloaded with their progress in sight. What still needs the person is asked in the same place: the
 * microphone (the system's permission), and in a browser the machine to connect to. Two open questions are the
 * playground's to switch (auto-setup.ts): one screen or a short sequence, and agents connected by themselves or listed.
 * Enter Sidevoice never waits for a download: the call area shows what is still on its way, as it does today. */

type Screen = "start" | "microphone" | "pair" | "progress";

const GROUP: Record<Screen, MessageKey> = { start: "autoSetup.group.start", microphone: "wizard.group.permissions", pair: "wizard.group.where", progress: "wizard.group.ready" };

const ITEM: Record<AutoItem["id"], { label: MessageKey; icon: ReactNode }> = {
  service: { label: "wizard.recap.here", icon: <ThisComputerIcon size={18} /> },
  "end-of-turn": { label: "voiceModels.turn", icon: <EndOfTurnIcon size={18} /> },
  stt: { label: "voiceModels.stt", icon: <TranscriptionIcon size={18} /> },
  tts: { label: "voiceModels.tts", icon: <VoicesIcon size={18} /> },
};

function totals(snapshot: AutoSetupSnapshot) {
  const measured = snapshot.items.filter((item) => item.total > 0);
  return {
    received: measured.reduce((sum, item) => sum + item.received, 0),
    total: measured.reduce((sum, item) => sum + item.total, 0),
    done: snapshot.items.every((item) => item.state === "done"),
    failed: snapshot.items.some((item) => item.state === "failed"),
    paused: snapshot.items.some((item) => item.state === "paused"),
  };
}

/** A row’s name with its icon before it, as the microphone’s row above has it (PermissionsList). */
function RowLabel({ icon, text }: { icon: ReactNode; text: string }) {
  return <Text as="span" className="perm-label"><span className="perm-plain-icon" aria-hidden>{icon}</span>{text}</Text>;
}

/** One thing being got ready: its icon, what it is, the model and its size (or the service's step), and where it stands
 *  at the end — Ready, Downloading…, Paused, or Retry once it failed. Waiting its turn, nothing at the end. */
function ItemRow({ item, onRetry, t }: { item: AutoItem; onRetry(): void; t: Translate }) {
  const size = item.total ? formatBytes(item.total) : "";
  const description = item.state === "failed" ? t(item.error ?? "voice.failure.download-failed")
    : item.state === "paused" ? t("voice.prepare.stalled")
    : item.id === "service" ? (item.state === "active" && item.step ? t(item.step) : "")
    : [item.model, size].filter(Boolean).join(" · ");
  const end = item.state === "done" ? <Badge status="connected">{t("voice.prepare.badge.ready")}</Badge>
    : item.state === "active" ? <Badge status="pending">{t(item.id === "service" ? "localInstall.panelTitle" : "voice.prepare.downloading")}</Badge>
    : item.state === "paused" ? <Badge status="attention">{t("ui.progress.paused")}</Badge>
    : item.state === "failed" ? <Button size="sm" variant="secondary" onClick={onRetry}>{t("voice.prepare.retry")}</Button>
    : null;
  return <Row label={<RowLabel icon={ITEM[item.id].icon} text={t(ITEM[item.id].label)} />} description={description || undefined}>{end}</Row>;
}

/** This computer's agents once its service answers: connected by themselves (one row saying which), or listed with
 *  Connect (the machine's own panel, as the current setup and Settings have it). */
function AgentsBlock({ fp, mode, t }: { fp: string; mode: "automatic" | "ask"; t: Translate }) {
  const listing = useRoomStore((state) => state.facts.hostAgents[fp]);
  if (mode === "ask") return <section className="auto-setup-agents">
    <Text tone="muted">{t("wizard.agentsHere")}</Text>
    <HostAgentsPanel fp={fp} />
  </section>;
  const agents = (listing?.value?.agents ?? []).filter((agent) => agent.present);
  if (!agents.length) return null;
  const names = new Intl.ListFormat(document.documentElement.lang || undefined, { type: "conjunction" }).format(agents.map((agent) => agent.label));
  const connected = agents.every((agent) => agent.registration === "connected");
  return <Group>
    <Row label={<RowLabel icon={<ConnectorIcon size={18} />} text={t("agents.heading")} />} description={names}>
      <Badge status={connected ? "connected" : "pending"}>{t(connected ? "agents.state.connected" : "agents.busy.connect")}</Badge>
    </Row>
  </Group>;
}

export function AutoSetup() {
  const t = translator();
  const onboarding = useOnboarding();
  const { source, design } = autoSetup()!;
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot);
  const dialog = useRef<HTMLDialogElement>(null);
  useDialogFocusReturn(dialog);
  const title = useRef<HTMLHeadingElement>(null);
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);
  const [entering, setEntering] = useState(false);
  const machines = useRoomStore((state) => state.machines);
  const local = machines.find((machine) => machine.local && machine.state === "connected" && machine.pairingId);

  // What is still asked: the microphone where there is one to allow, and, where this device hosts no agents (a
  // browser, a phone), the machine to pair with until one answers.
  const askMicrophone = onboarding.microphone.state !== "none";
  const askMachine = !onboarding.canHostAgents && !onboarding.remoteReady;
  const steps = design.flow === "steps";
  const screens: Screen[] = steps ? ["start", ...(askMicrophone ? ["microphone" as const] : []), ...(askMachine ? ["pair" as const] : []), "progress"] : ["progress"];
  const [screen, setScreen] = useState<Screen>(screens[0]);
  const at = Math.max(0, screens.indexOf(screen));
  const next = () => setScreen(screens[at + 1] ?? "progress");
  const back = at > 0 ? () => setScreen(screens[at - 1]) : null;

  // One screen: everything that needs nobody starts as the setup opens. The sequence starts it from its first Continue,
  // the one that says what will be downloaded.
  useEffect(() => { if (onboarding.open && !steps) source.start(); }, [onboarding.open, steps, source]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (onboarding.open && !element.open) typeof element.showModal === "function" ? element.showModal() : element.setAttribute("open", "");
    if (!onboarding.open && element.open) typeof element.close === "function" ? element.close() : element.removeAttribute("open");
  }, [onboarding.open]);
  useEffect(() => { if (onboarding.open) title.current?.focus(); }, [onboarding.open, screen]);
  // Paired while its screen shows: on by itself, as the current setup does.
  useEffect(() => { if (screen === "pair" && onboarding.remoteReady) setScreen("progress"); }, [screen, onboarding.remoteReady]);

  const sum = totals(snapshot);
  const ready = snapshot.started && sum.done;
  const service = snapshot.items.find((item) => item.id === "service");
  const agentsFp = local?.pairingId && (!service || service.state === "done") ? local.pairingId : null;

  async function enter() {
    setEntering(true);
    await onboarding.complete();
    setEntering(false);
  }

  const heading = screen === "start" ? "autoSetup.welcome.title" : screen === "microphone" ? "wizard.title.permissions"
    : screen === "pair" ? "wizard.title.pair" : ready ? "wizard.title.ready" : "autoSetup.title";

  const progress = <>
    {snapshot.started && sum.total > 0 && !sum.done && <ProgressBar label={t("voice.prepare.downloading")} value={sum.received} max={sum.total} units="bytes" announce
      state={sum.failed ? "failed" : sum.paused ? "paused" : "active"} stateText={sum.paused ? t("voice.prepare.stalled") : undefined} />}
    <Group>{snapshot.items.map((item) => <ItemRow key={item.id} item={item} onRetry={() => source.retry(item.id)} t={t} />)}</Group>
    {agentsFp && <AgentsBlock fp={agentsFp} mode={design.agents} t={t} />}
  </>;

  return <dialog ref={dialog} id="wizard" className="wizard-dialog auto-setup" aria-labelledby="wizard-title" data-flow={design.flow} data-screen={screen}
    onCancel={(event) => event.preventDefault()} onKeyDown={(event) => { if (event.key === "Escape") event.preventDefault(); }}>
    <header className="wizard-head">
      <Text as="span" className="wizard-brand" weight="semibold" tone="muted"><SidevoiceMark size={18} />{t("wizard.eyebrow")}</Text>
    </header>
    {steps && <div className="wizard-stepper">
      <Text size="sm" className="wizard-stepper-label">{t("wizard.stepOf", { n: at + 1, total: screens.length, group: t(GROUP[screen]) })}</Text>
      <ol className="wizard-steps" aria-label={t("wizard.progress")}>
        {screens.map((name, index) => <li key={name} data-state={index < at ? "done" : index === at ? "current" : "next"} aria-current={index === at ? "step" : undefined}>
          <VisuallyHidden>{t(GROUP[name])}</VisuallyHidden></li>)}
      </ol>
    </div>}
    <Heading level={2} size="2xl" focusTarget id="wizard-title" className="wizard-title" ref={title}>{t(heading)}</Heading>
    <div className="wizard-body" key={screen} data-travel={steps ? "forward" : undefined}>
      {screen === "start" && <section>
        <Text>{t("autoSetup.body")}</Text>
        <Group>{snapshot.items.map((item) => <ItemRow key={item.id} item={item} onRetry={() => source.retry(item.id)} t={t} />)}</Group>
        {sum.total > 0 && <Text tone="muted">{t("autoSetup.total", { size: formatBytes(sum.total) })}</Text>}
        <Text tone="muted">{t("wizard.recap.note")}</Text>
      </section>}
      {screen === "microphone" && <PermissionsStep microphone={onboarding.microphone} openSettings={onboarding.openMicrophoneSettings} onRequest={() => void onboarding.requestMicrophone()} t={t} />}
      {screen === "pair" && <section><PairMachine idPrefix="auto-pairing" rows={2} submitIn={onboarding.remoteReady ? null : footerSlot} /></section>}
      {screen === "progress" && <section>
        {!steps && <Text>{t(ready ? "wizard.recap.note" : "autoSetup.body")}</Text>}
        {/* One screen: what needs the person first, the progress under it. */}
        {!steps && askMicrophone && <div className="auto-setup-mic"><PermissionsList microphone={onboarding.microphone} openSettings={onboarding.openMicrophoneSettings} onRequest={() => void onboarding.requestMicrophone()} t={t} /></div>}
        {!steps && askMachine && <section className="auto-setup-pair">
          <Heading level={3} size="md">{t("wizard.title.pair")}</Heading>
          <PairMachine idPrefix="auto-pairing" rows={2} />
        </section>}
        {progress}
        <VisuallyHidden as="p" announce="polite" aria-live="polite">{ready ? t("wizard.title.ready") : ""}</VisuallyHidden>
      </section>}
    </div>
    <footer className="wizard-actions">
      {back && <Button type="button" variant="ghost" tone="neutral" className="wizard-back" onClick={back}><BackIcon /><Text as="span" className="wizard-back-label">{t("wizard.back")}</Text></Button>}
      {screen === "start" && <Button type="button" variant="primary" onClick={() => { source.start(); next(); }}>{t("autoSetup.start")}<ArrowRightIcon /></Button>}
      {screen === "microphone" && <MicrophoneContinue microphone={onboarding.microphone} onContinue={next}
        skip={<SkipConfirm id="auto-skip-microphone" title={t("wizard.skip.microphoneTitle")} body={t("wizard.skip.microphoneReason")} onSkip={next} t={t} />} t={t} />}
      {screen === "pair" && <SkipConfirm id="auto-skip-machine" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={next} t={t} />}
      <span ref={setFooterSlot} className="wizard-slot" />
      {screen === "progress" && !ready && <Text size="sm" tone="muted" className="auto-setup-note">{t("autoSetup.background")}</Text>}
      {screen === "progress" && <Button type="button" variant="primary" size={ready ? "lg" : undefined} className="wizard-enter" loading={entering} onClick={() => void enter()}>
        {t("wizard.enter")}<ArrowRightIcon /></Button>}
    </footer>
  </dialog>;
}
