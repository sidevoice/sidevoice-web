import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Alert, Badge, Button, ChoiceCard, Group, Heading, ProgressBar, RadioGroup, Row, Text, TextSwap, VisuallyHidden } from "@sidevoice/ui/primitives";
import { ArrowRightIcon, BackIcon, EndOfTurnIcon, RefreshIcon, SettingsIcon, SidevoiceMark, TranscriptionIcon, VoicesIcon } from "@sidevoice/ui/icons";
import { useDialogFocusReturn } from "@sidevoice/ui";
import { translator, type MessageKey, type Translate } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { MicrophoneHero } from "../avatar/MicrophoneHero";
import { PermissionsList } from "../permissions/PermissionsList";
import { PairMachine } from "../pairing/PairMachine";
import type { MachineChoice } from "../pairing/MachineChoices";
import { useOnboarding } from "./onboarding-context";
import { MicrophoneContinue, PermissionsStep } from "./PermissionsStep";
import { AgentsStep, BasicsStep, MODEL_GROUPS, PrepareContinue, PrepareStep, SkipConfirm, Wizard, WhereStep } from "./Wizard";
import { autoSetup, type AutoItem, type AutoSetupSnapshot } from "./auto-setup";
import "./onboarding.css";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): the first-run setup with a choice of how the voice's models are
 * got ready, in the setup's own frame (Wizard's). It opens on today's initial steps, unchanged and each its own screen: the
 * basics (language, appearance, device name), where the agents run (where this device can host them), and what follows
 * from the answer: this computer prepared and its agents listed with Connect, or another machine paired. Then one choice
 * for all the models (operator, 2026-12-20: global, made here): Recommended, the default, or Custom, and the microphone
 * right after it. Recommended: the end of turn, transcription and the voice the engine recommends, downloaded with their
 * progress in sight. Custom hands over to today's model steps (Wizard, entered at transcription), unchanged. One open
 * question is the playground's to switch (auto-setup.ts): the progress screen alone, or with the microphone as a step.
 * Enter Sidevoice never waits for a download: the call area shows what is still on its way, as it does today. */

type Screen = "basics" | "where" | "prepare" | "agents" | "pair" | "mode" | "microphone" | "progress";
type Mode = "recommended" | "manual";
/** Where the agents run, as the person answered: this computer, another machine, or passed without. */
type Place = MachineChoice | "skipped";

/** Each screen's group in the bar: today's groups for the steps that are today's (preparing this computer, its agents and
 *  pairing another machine are one group, "Agents", as today). */
const GROUP: Record<Screen, MessageKey> = {
  basics: "wizard.group.basics", where: "wizard.group.where", prepare: "wizard.group.agents", agents: "wizard.group.agents", pair: "wizard.group.agents",
  mode: "autoSetup.group.mode", microphone: "wizard.group.permissions", progress: "wizard.group.ready",
};

/** Each screen's title: today's for the steps that are today's. */
const TITLE: Record<Screen, MessageKey> = {
  basics: "wizard.title.basics", where: "wizard.title.where", prepare: "wizard.title.install", agents: "wizard.title.install", pair: "wizard.title.pair",
  mode: "autoSetup.mode.intro", microphone: "wizard.title.permissions", progress: "autoSetup.title",
};

const ITEM: Record<AutoItem["id"], { label: MessageKey; icon: ReactNode }> = {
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
  };
}

/** A row’s name with its icon before it, as the microphone’s row above has it (PermissionsList). */
function RowLabel({ icon, text }: { icon: ReactNode; text: string }) {
  return <Text as="span" className="perm-label"><span className="perm-plain-icon" aria-hidden>{icon}</span>{text}</Text>;
}

/** One model being got ready: its icon and what it is (not its id), and under it where it stands, as a manual model step's
 *  block (ModelPrepare) says it with the same pieces and words: not downloaded yet (waiting its turn), its own bar while it
 *  downloads (paused, "No data is arriving", once nothing arrives), Ready, or the failure's alert with Retry. Not
 *  ModelPrepare itself: its Download and Cancel are for a model the person owns, and here the setup owns the queue. */
function ItemRow({ item, onRetry, t }: { item: AutoItem; onRetry(): void; t: Translate }) {
  const name = t(ITEM[item.id].label);
  const retry = <Button variant="secondary" size="sm" onClick={onRetry}><RefreshIcon />{t("voice.prepare.retry")}</Button>;
  const end = item.state === "done" ? <Badge status="connected">{t("voice.prepare.badge.ready")}</Badge>
    : item.state === "queued" ? <Badge status="disconnected">{t("voice.prepare.badge.absent")}</Badge>
    : item.state === "failed" ? <Alert tone="danger" live title={t("voice.prepare.failed", { model: name })} action={retry} remains={retry}>{t(item.error ?? "voice.failure.download-failed")}</Alert>
    : <ProgressBar label={t("voice.prepare.downloading")} value={item.received} max={item.total} units="bytes" announce
        state={item.state === "paused" ? "paused" : "active"} stateText={item.state === "paused" ? t("voice.prepare.stalled") : undefined} />;
  return <Row label={<RowLabel icon={ITEM[item.id].icon} text={name} />} block={item.state === "active" || item.state === "paused" || item.state === "failed"}>{end}</Row>;
}

/** One choice for every model, as two cards (the where-you-work step's own, MachineChoices' look). Recommended is the one
 *  that is chosen. */
function ModeChoice({ mode, onChange, t }: { mode: Mode; onChange(mode: Mode): void; t: Translate }) {
  return <RadioGroup<Mode> id="auto-setup-mode" className="machine-choices auto-setup-modes" label={t("autoSetup.mode.intro")} value={mode} onValueChange={onChange}>
    <ChoiceCard value="recommended" id="auto-mode-recommended" className="machine-choice">
      <SidevoiceMark size={20} />
      <Text as="strong" weight="semibold" className="machine-choice-title">{t("runtime.recommended")}</Text>
      <Text as="span" size="sm" className="machine-choice-note">{t("autoSetup.body")}</Text>
    </ChoiceCard>
    <ChoiceCard value="manual" id="auto-mode-manual" className="machine-choice">
      <SettingsIcon size={20} />
      <Text as="strong" weight="semibold" className="machine-choice-title">{t("autoSetup.mode.custom")}</Text>
      <Text as="span" size="sm" className="machine-choice-note">{t("autoSetup.mode.customNote")}</Text>
    </ChoiceCard>
  </RadioGroup>;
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
  // One mode for all the models, chosen after today's initial steps. Custom hands the dialog to today's model steps until Back.
  const [mode, setMode] = useState<Mode>("recommended");
  const [inModelSteps, setInModelSteps] = useState(false);
  // Where the agents run, answered in today's step where this device can host them (the desktop app); a browser or a phone
  // has only another machine.
  const [place, setPlace] = useState<Place>(() => onboarding.canHostAgents ? onboarding.record.choice ?? "agents" : "remote");
  const machines = useRoomStore((state) => state.machines);
  const local = machines.find((machine) => machine.local && machine.state === "connected" && machine.pairingId);

  const askMicrophone = onboarding.microphone.state !== "none";
  const steps = design.flow === "steps";
  const isCustom = mode === "manual";
  // Preparing this computer leaves the list once it is done, as today (not shown once it is ready; Back passes it): the screen
  // being shown stays in it, so it does not move under the person. Pairing never leaves: choosing another machine always shows
  // it, with the machine that already answers shown connected, as today's step does.
  const shown = useRef<Screen>("basics");
  // Today's initial steps come first, in both shapes and both modes, each its own screen: the basics, so that everything
  // after is in the right language; where the agents run; and what follows from the answer — this computer prepared (until
  // it answers) and its agents listed with Connect, or another machine paired (until it answers). Then the mode choice, and
  // the microphone as the first thing asked after it (its own screen where the path is a sequence of screens; in
  // Recommended's one screen, the first block of the progress screen). Recommended ends on the models' progress; Custom goes
  // on into today's model steps.
  const screens: Screen[] = [
    "basics",
    ...(onboarding.canHostAgents ? ["where" as const] : []),
    ...(place === "agents" ? [...(!onboarding.localReady || shown.current === "prepare" ? ["prepare" as const] : []), "agents" as const] : []),
    ...(place === "remote" ? ["pair" as const] : []),
    "mode",
    ...((isCustom || steps) && askMicrophone ? ["microphone" as const] : []),
    ...(isCustom ? [] : ["progress" as const]),
  ];
  const [screen, setScreen] = useState<Screen>(screens[0]);
  shown.current = screen;
  // Whether the machine already answered when this screen came up: only one that answers after that moves the person on by itself.
  const arrived = useRef({ screen, remote: onboarding.remoteReady });
  if (arrived.current.screen !== screen) arrived.current = { screen, remote: onboarding.remoteReady };
  const at = Math.max(0, screens.indexOf(screen));
  // The bar of a sequence: these screens' groups (one segment for today's "Agents" steps), then (Custom) the model steps' own
  // groups. The one-screen shape has none until Custom's first step after the choice, which leads into a sequence.
  const lead = screens.map((name) => GROUP[name]).filter((key, index, all) => key !== all[index - 1]);
  const bar: MessageKey[] = [...lead, ...(isCustom ? MODEL_GROUPS.map((group) => group.key) : [])];
  const barShown = steps || (isCustom && at > screens.indexOf("mode"));
  const handOff = () => { onboarding.goTo("W4"); setInModelSteps(true); };
  const next = () => {
    const following = screens[at + 1];
    if (following) setScreen(following); else if (isCustom) handOff(); else setScreen("progress");
  };
  // Once the downloads started, the choice is made: Back never reaches it again.
  const before = screens[at - 1];
  const back = before && !(before === "mode" && snapshot.started) ? () => setScreen(before) : null;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (onboarding.open && !element.open) typeof element.showModal === "function" ? element.showModal() : element.setAttribute("open", "");
    if (!onboarding.open && element.open) typeof element.close === "function" ? element.close() : element.removeAttribute("open");
  }, [onboarding.open, inModelSteps]);
  useEffect(() => { if (onboarding.open) title.current?.focus(); }, [onboarding.open, screen, inModelSteps]);
  // This computer prepared while its screen shows: on by itself, as today's step does. A machine that answers on arrival is
  // shown connected, with Continue; one that pairs while the screen shows, as the pairing step does, reaches the next on its own.
  useEffect(() => { if (screen === "prepare" && onboarding.localReady) next(); }, [screen, onboarding.localReady]);
  useEffect(() => { if (screen === "pair" && onboarding.remoteReady && !arrived.current.remote) next(); }, [screen, onboarding.remoteReady]);

  const sum = totals(snapshot);
  const ready = snapshot.started && sum.done;

  async function enter() {
    setEntering(true);
    await onboarding.complete();
    setEntering(false);
  }

  /** Today's steps' own actions, as the Wizard has them: the basics done, where the agents run kept (or passed without, as
   *  today's step lets), the agents seen to, and this computer or the machine passed without. */
  async function finishBasics() { if (await onboarding.markBasicsDone()) next(); }
  async function finishWhere() { if (place !== "skipped" && await onboarding.setPath(place)) next(); }
  async function skipWhere() { if (await onboarding.skip("machine")) { setPlace("skipped"); next(); } }
  async function finishAgents() { if (await onboarding.markAgentsDone()) next(); }
  async function skipMachine() { if (await onboarding.skip("machine")) setScreen("mode"); }

  // The setup waits for the models, as a manual model step waits for its model: going on is for when they are all ready, and
  // meanwhile the quiet "Skip for now" says what is lost (the reasons of the steps' own skips) and goes on without them.
  const pending = snapshot.items.filter((item) => item.state !== "done");
  const reasons = pending.map((item) => t(item.id === "stt" ? "wizard.skip.sttReason" : item.id === "tts" ? "wizard.skip.ttsReason" : "wizard.skip.turnReason")).join(" ");
  async function skipModels() {
    for (const item of pending) if (item.id === "stt" || item.id === "tts") await onboarding.skip(item.id);
    await enter();
  }
  const progress = <Group>{snapshot.items.map((item) => <ItemRow key={item.id} item={item} onRetry={() => source.retry(item.id)} t={t} />)}</Group>;

  // Custom: today's model steps, in their own dialog, from transcription on; Back from the first returns to the screen before.
  if (inModelSteps) return <Wizard entry={{ step: "W4", back: () => setInModelSteps(false), lead }} />;

  /** Recommended: the person says yes to what will be downloaded, and it starts. Custom: on to the microphone, then today's
   *  model steps. */
  function choose() {
    if (!isCustom) source.start();
    next();
  }

  return <dialog ref={dialog} id="wizard" className="wizard-dialog auto-setup" aria-labelledby="wizard-title" data-flow={design.flow} data-screen={screen}
    onCancel={(event) => event.preventDefault()} onKeyDown={(event) => { if (event.key === "Escape") event.preventDefault(); }}>
    <header className="wizard-head">
      <Text as="span" className="wizard-brand" weight="semibold" tone="muted"><SidevoiceMark size={18} />{t("wizard.eyebrow")}</Text>
    </header>
    {barShown && <div className="wizard-stepper">
      <Text size="sm" className="wizard-stepper-label">{t("wizard.stepOf", { n: bar.indexOf(GROUP[screen]) + 1, total: bar.length, group: t(GROUP[screen]) })}</Text>
      <ol className="wizard-steps" aria-label={t("wizard.progress")}>
        {bar.map((key, index) => <li key={key} data-state={index < bar.indexOf(GROUP[screen]) ? "done" : index === bar.indexOf(GROUP[screen]) ? "current" : "next"}
          aria-current={index === bar.indexOf(GROUP[screen]) ? "step" : undefined}><VisuallyHidden>{t(key)}</VisuallyHidden></li>)}
      </ol>
    </div>}
    <Heading level={2} size="2xl" focusTarget id="wizard-title" className="wizard-title" ref={title}>{t(screen === "progress" && ready ? "wizard.title.ready" : TITLE[screen])}</Heading>
    <div className="wizard-body" key={screen} data-travel="forward">
      {screen === "basics" && <BasicsStep t={t} />}
      {screen === "where" && <WhereStep local={onboarding.canHostAgents} chosen={place === "skipped" ? null : place} onChoose={setPlace} t={t} />}
      {screen === "prepare" && <PrepareStep ready={onboarding.localReady} t={t} />}
      {screen === "agents" && <AgentsStep fp={local?.pairingId ?? null} t={t} />}
      {screen === "pair" && <section><PairMachine idPrefix="auto-pairing" rows={2} submitIn={onboarding.remoteReady ? null : footerSlot} /></section>}
      {screen === "mode" && <section className="auto-setup-mode">
        {/* The permissions step's creature, calm: a face, not a form. The title asks the question. */}
        <div className="auto-setup-hero"><MicrophoneHero state="prompt" className="perm-hero-figure" /></div>
        <ModeChoice mode={mode} onChange={setMode} t={t} />
      </section>}
      {screen === "microphone" && <PermissionsStep microphone={onboarding.microphone} openSettings={onboarding.openMicrophoneSettings} onRequest={() => void onboarding.requestMicrophone()} t={t} />}
      {screen === "progress" && <section>
        {!steps && <Text>{t(ready ? "wizard.recap.note" : "autoSetup.body")}</Text>}
        {/* One screen: what needs the person first, the progress under it. */}
        {!steps && askMicrophone && <div className="auto-setup-mic"><PermissionsList microphone={onboarding.microphone} openSettings={onboarding.openMicrophoneSettings} onRequest={() => void onboarding.requestMicrophone()} t={t} /></div>}
        {progress}
        <VisuallyHidden as="p" announce="polite" aria-live="polite">{ready ? t("wizard.title.ready") : ""}</VisuallyHidden>
      </section>}
    </div>
    <footer className="wizard-actions">
      {back && <Button type="button" variant="ghost" tone="neutral" className="wizard-back" onClick={back}><BackIcon /><Text as="span" className="wizard-back-label">{t("wizard.back")}</Text></Button>}
      {screen === "basics" && <Button type="button" variant="primary" onClick={() => void finishBasics()}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {screen === "where" && <SkipConfirm id="auto-skip-where" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={() => void skipWhere()} t={t} />}
      {screen === "where" && <Button type="button" variant="primary" disabled={place === "skipped"} onClick={() => void finishWhere()}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {screen === "prepare" && !onboarding.localReady && <SkipConfirm id="auto-skip-machine" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={() => void skipMachine()} t={t} />}
      {screen === "prepare" && <PrepareContinue ready={onboarding.localReady} onContinue={next} t={t} />}
      {screen === "agents" && <Button type="button" variant="primary" onClick={() => void finishAgents()}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {screen === "pair" && !onboarding.remoteReady && <SkipConfirm id="auto-skip-machine" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={() => void skipMachine()} t={t} />}
      {screen === "pair" && onboarding.remoteReady && <Button type="button" variant="primary" onClick={next}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {/* The choice's own caption, beside the button that commits it (where the progress screen keeps its note): it says the choice is not final. */}
      {screen === "mode" && <Text size="sm" tone="muted" className="auto-setup-note">{t("autoSetup.mode.later")}</Text>}
      {screen === "mode" && <Button type="button" variant="primary" id="auto-mode-continue" onClick={choose}>
        <TextSwap show={mode} faces={{ recommended: t("autoSetup.start"), manual: t("wizard.continue") }} /><ArrowRightIcon /></Button>}
      {screen === "microphone" && <MicrophoneContinue microphone={onboarding.microphone} onContinue={next}
        skip={<SkipConfirm id="auto-skip-microphone" title={t("wizard.skip.microphoneTitle")} body={t("wizard.skip.microphoneReason")} onSkip={next} t={t} />} t={t} />}
      <span ref={setFooterSlot} className="wizard-slot" />
      {screen === "progress" && !ready && <SkipConfirm id="auto-skip-models" title={t("autoSetup.skip.title")} body={reasons} onSkip={() => void skipModels()} t={t} />}
      {screen === "progress" && !ready && <VisuallyHidden id="auto-progress-why">{reasons}</VisuallyHidden>}
      {screen === "progress" && <Button type="button" variant="primary" size={ready ? "lg" : undefined} className="wizard-enter" loading={entering} disabled={!ready}
        blockedBy={ready ? undefined : "auto-progress-why"} onClick={() => void enter()}>{t("wizard.enter")}<ArrowRightIcon /></Button>}
    </footer>
  </dialog>;
}
