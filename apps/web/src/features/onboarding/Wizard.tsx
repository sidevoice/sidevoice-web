import { useEffect, type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { Alert, ActionBar, Button, Dialog, Group, Heading, IconSwap, ProgressSteps, Row, Select, Spinner, Text, TextSwap, Tooltip, VisuallyHidden } from "@sidevoice/ui/primitives";
import { createPortal } from "react-dom";
import { ArrowRightIcon, BackIcon, SidevoiceMark, StopIcon, TryIcon } from "@sidevoice/ui/icons";
import { localHostInstallController } from "../../services/local-host-install";
import { useDialogFocusReturn } from "@sidevoice/ui";
import { LocalHostInstallEntry } from "../pairing/LocalHostInstallEntry";
import { PrepareThisComputer } from "../pairing/PrepareThisComputer";
import { PairMachine } from "../pairing/PairMachine";
import { MachineChoices } from "../pairing/MachineChoices";
import { HostAgentsPanel } from "../settings/HostAgentsPanel";
import { SpeechChoices, TranscriptionChoices, TurnChoices } from "../settings/VoiceSettings";
import { useTurnTry, type TurnTryHandle } from "../settings/TurnTry";
import { DARK_THEME_OFFERED } from "../../lib/theme";
import { Appearance } from "../settings/SettingsDialog";
import { LanguagePicker } from "@sidevoice/ui/composites";
import { useModelState, useVoiceTry, type ModelState, type SetupTry, catalogueShown } from "../settings/ModelSetup";
import { useUiLanguage } from "../../i18n/use-ui-language";
import { languageName, translator, UI_LANGUAGES, type MessageKey, type Translate } from "../../i18n/translator";
import { hostStatusText, localHostActionIcon, localHostRecovery, runLocalHostAction, type LocalHostAction } from "../settings/local-host-status";
import { useOnboarding } from "./onboarding-context";
import { DeviceNameField } from "../settings/DeviceNameField";
import { ReadyStep } from "./ReadyStep";
import { ModeStep, useRecommendedWait } from "./ModeStep";
import { ModelsProgress, useModelsProgress } from "./ModelsProgress";
import { MicrophoneContinue, PermissionsStep } from "./PermissionsStep";
import "./onboarding.css";
import { useRoomStore } from "../../state/room-store";
import { useMedia } from "../../state/call-layout";
import { voicePreview } from "../../services/voice-preview";
import { defaultVoiceSettings } from "../../services/voice-settings.js";
import type { OnboardingStep, VoiceMode } from "../../services/onboarding-state";
import { listsMediaPermissions, useMediaDuck } from "../permissions/media-permissions";

/* The first-run setup, one dialog over the room: of a fixed height, so nothing jumps between steps, and the whole
 * screen on a phone. Its order is the operator's: the basics (appearance, the interface's and the person's
 * languages), the permissions this device must give (the microphone: early, so nothing after it fails for a permission
 * nobody asked for; operator, 2026-10-16), where the agents are (this computer prepared and its agents connected in one
 * step, or another machine paired: always shown, with Continue where it answers already), then how the voice's models
 * are got ready (operator, 2026-12-20): Recommended, the engine's picks downloaded while the setup waits (one screen of
 * progress, the end of the setup), or Custom, the model steps one by one — transcription, voice, and when a turn ends.
 * Transcription and voice are this device's settings (as in Settings); trying them is recommended, not required:
 * Continue waits only for the chosen model to be ready. */

/** The bar's groups. `custom`: only where the models are chosen one by one; Recommended's one screen of progress is the last group's. */
const GROUPS: { key: MessageKey; steps: OnboardingStep[]; custom?: true }[] = [
  { key: "wizard.group.basics", steps: ["W0"] },
  { key: "wizard.group.permissions", steps: ["W4m"] },
  { key: "wizard.group.where", steps: ["W1"] },
  { key: "wizard.group.agents", steps: ["W2", "W3", "W2r"] },
  { key: "autoSetup.group.mode", steps: ["WM"] },
  { key: "wizard.group.transcription", steps: ["W4"], custom: true },
  { key: "wizard.group.voice", steps: ["W4v"], custom: true },
  { key: "wizard.group.call", steps: ["W5"], custom: true },
  { key: "wizard.group.ready", steps: ["W6", "WP"] },
];
const MODEL_STEPS: OnboardingStep[] = ["W4", "W4v", "W5"];

// Preparing this computer and connecting its agents are one step to the person: the same title through both.
const TITLES: Record<OnboardingStep, MessageKey> = {
  W0: "wizard.title.basics", W1: "wizard.title.where", W2: "wizard.title.install", W2r: "wizard.title.pair", W3: "wizard.title.install",
  W4m: "wizard.title.permissions", WM: "autoSetup.mode.intro", WP: "autoSetup.title", W4: "wizard.title.stt", W4v: "wizard.title.tts", W5: "wizard.title.turn", W6: "wizard.title.ready",
};

/** The steps in the order they come, for the side a new one slides in from. */
const ORDER: OnboardingStep[] = ["W0", "W4m", "W1", "W2", "W2r", "W3", "WM", "WP", "W4", "W4v", "W5", "W6"];

/** The step Back goes to: the one before it in the order going on walks. `microphone`: whether there is anything to ask for
 *  here, a microphone or a media permission (else the permissions step is never shown). Another machine's pairing is
 *  always shown, answering already or not (operator, 2026-12-20), so Back reaches it. Recommended's progress has no Back: once
 *  it is asked for, the models are on their way and the choice is made. */
function previous(step: OnboardingStep, path: "agents" | "remote" | null, canHostAgents: boolean, microphone: boolean): OnboardingStep | null {
  const permissions: OnboardingStep = microphone ? "W4m" : "W0";
  const beforePairing: OnboardingStep = canHostAgents ? "W1" : permissions;
  if (step === "W4m") return "W0";
  if (step === "W1") return permissions;
  if (step === "W2" || step === "W3") return "W1";
  if (step === "W2r") return beforePairing;
  // With the machine passed without there is no step of its own to go back to: where the agents run, else before it.
  if (step === "WM") return path === "agents" ? "W3" : path === "remote" ? "W2r" : beforePairing;
  if (step === "W4") return "WM";
  if (step === "W4v") return "W4";
  if (step === "W5") return "W4v";
  if (step === "W6") return "W5";
  return null;
}

/** The basics: how it looks, this device's name and the interface's language; Automatic and
 *  System by default. */
function BasicsStep({ t }: { t: Translate }) {
  const [language, setLanguage] = useState(() => window.sidevoiceActions?.interfaceLanguage?.() ?? "");
  // Each language in its own name, as language pickers have them. The language spoken is no basic (operator,
  // 2026-10-16): it is the speech-to-text model's own setting, among the languages that model hears.
  const languages = [{ value: "", label: t("wizard.languageAuto") }, ...UI_LANGUAGES.map((value) => ({ value, label: languageName(value), lang: value }))];
  return <section className="wizard-basics">
    <Text tone="muted">{t("wizard.basics.body")}</Text>
    <Group>
      {DARK_THEME_OFFERED && <Row label={t("settings.appearance")} description={t("settings.appearance.hint")}><Appearance t={t} /></Row>}
      <Row label={t("settings.deviceName")} description={t("settings.deviceName.hint")} htmlFor="wizard-device-name"><DeviceNameField id="wizard-device-name" /></Row>
      <Row label={t("wizard.basics.uiLanguage")} htmlFor="wizard-ui-language">
        <LanguagePicker id="wizard-ui-language" value={language} onValueChange={(next) => { setLanguage(next); window.sidevoiceActions?.setInterfaceLanguage?.(next); }} options={languages} />
      </Row>
    </Group>
  </section>;
}

/** When a turn ends, as Settings → Call has it: Smart preselected (where it runs here), Silence the other; patience;
 *  and its try, optional — Continue stays the step's action, and leaving the step (Continue, Back, Later) stops it. */
function TurnStep({ turnTry, t }: { turnTry: TurnTryHandle; t: Translate }) {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  useEffect(() => { if (catalogue.state === "idle") void window.sidevoiceActions?.loadVoiceCatalogue(); }, []);
  return <section className="wizard-turn">
    <Text tone="muted">{t("wizard.turnIntro")}</Text>
    {catalogue.state === "failed" ? <Alert tone="danger" live className="voice-catalogue-error" title={catalogue.error} details={catalogue.details} />
      : !catalogueShown(catalogue) || !draft ? <Text size="sm" className="wizard-loading" announce="polite"><Spinner inline />{t("voice.loading")}</Text>
        : <TurnChoices draft={draft} setup turnTry={turnTry} />}
  </section>;
}

/** The top band: the setup's name, and where it stands in words. */
function Head({ current, groups, t }: { current: number; groups: typeof GROUPS; t: Translate }) {
  return <header className="wizard-head">
    <Text as="span" size="sm" weight="semibold" className="wizard-brand"><SidevoiceMark size={18} />{t("wizard.eyebrow")}</Text>
    <Text as="span" size="xs" weight="regular" className="wizard-stepper-label">{t("wizard.stepOf", { n: current + 1, total: groups.length, group: t(groups[current].key) })}</Text>
  </header>;
}

/** Preparing this computer, by where it stands. Answering, nothing more to do: the setup moves on by itself (Wizard).
 *  Installed but not running, what brings it back (Start; Retry once it failed: a restart, never the install again).
 *  Starting, it waits for it. Nothing installed: its two ways (PrepareThisComputer) — the app's own install, its progress
 *  then in its place (downloading, preparing, starting…), and "I'll do it myself" under it, the install command and the
 *  wait for this computer to answer, opened by itself once the install fails (what failed and Retry above it); where the
 *  app does not install, the command alone. Another machine instead is Back's, to the choice. */
function PrepareStep({ ready, t }: { ready: boolean; t: Translate }) {
  const installSnapshot = useSyncExternalStore(localHostInstallController.subscribe, localHostInstallController.getSnapshot, localHostInstallController.getSnapshot);
  const status = useRoomStore((state) => state.facts.localHostStatus);
  // Preparing this computer, from the install's start (or one already under way) until it answers or fails; a cancelled
  // install offers Prepare again.
  const [preparing, setPreparing] = useState(false);
  useEffect(() => {
    if (installSnapshot.phase === "installing" || installSnapshot.phase === "succeeded") setPreparing(true);
    if (installSnapshot.phase === "cancelled") setPreparing(false);
  }, [installSnapshot.phase]);
  const recovery = localHostRecovery(status);
  const RecoveryIcon = recovery ? localHostActionIcon(recovery.label) : null;
  const [recovering, setRecovering] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  async function recover(action: LocalHostAction) {
    setRecovering(true); setRecoveryFailed(false);
    try { await runLocalHostAction(action); } catch { setRecoveryFailed(true); } finally { setRecovering(false); }
  }
  // The install's panel says it all while it shows a run, its failure or its cancellation, the two ways under it (none
  // while it runs). Installed, it waits for this computer to answer: never back to Prepare in between (the install's own
  // state is cleared once its machine is chosen, before this device reaches it).
  const attempt = installSnapshot.phase === "installing" || installSnapshot.phase === "failed" || installSnapshot.phase === "cancelled";
  const waiting = ["installing", "starting", "running", "backoff"].includes(status.state) || (preparing && status.state === "absent");
  const twoWays = !ready && (attempt || (!recovery && !waiting));
  // What this computer says of itself, where that is more than nothing installed.
  const said = !attempt && status.state !== "absent" && <Text tone="muted">{hostStatusText(status, t)}</Text>;
  const wait = (text: string) => <Text size="sm" className="wizard-loading wizard-prepare-wait" announce="polite"><Spinner inline />{text}</Text>;
  return <section className="wizard-prepare">
    <Text tone="muted">{t("localInstall.description")}</Text>
    <LocalHostInstallEntry showCta={false} source="no-machine" holdSuccess anotherMachine={false} className="wizard-install-entry" />
    {ready || twoWays ? null
      : recovery ? <div className="wizard-prepare-recover" role={status.state === "failed" || status.state === "service-failed" ? "alert" : undefined}>
          <Text tone="muted">{hostStatusText(status, t)}</Text>
          <Button type="button" variant="primary" id="wizard-prepare-recover" loading={recovering} onClick={() => void recover(recovery.action)}>{RecoveryIcon && <RecoveryIcon />}{t(recovery.label)}</Button>
          {recoveryFailed && <Text tone="muted" announce="polite">{t("hosts.actionFailed")}</Text>}
        </div>
        : wait(status.state === "backoff" ? hostStatusText(status, t) : t(status.state === "running" ? "wizard.prepareAnswering" : "wizard.prepareStarting"))}
    {twoWays && said}
    {twoWays && <PrepareThisComputer id="wizard-prepare" />}
  </section>;
}

type StageTry = SetupTry & { sentence: string; setSentence(value: string): void };

/** A voice step: its slot as Settings has it, the try in its block (what it shows and where, the `try-result`
 *  variant's) with its own button, there before the model is, Stop while it runs; the footer offers it too, with its own Stop. The sentence to hear is edited in the block, where it is then lit
 *  as it is heard (`card`); with the try in its own dialog, beside the block (`dialog`). */
function StageStep({ task, stage, t }: { task: "stt" | "tts"; stage: StageTry; t: Translate }) {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  useEffect(() => {
    if (catalogue.state === "idle") void window.sidevoiceActions?.loadVoiceCatalogue();
    window.sidevoiceActions?.editVoice({});
  }, []);
  // The voice's sentence is the try's own, shown and editable in it (TtsTry).
  const trial: SetupTry = stage;
  return <section className="wizard-stage-step">
    <Text tone="muted">{t(task === "stt" ? "wizard.sttIntro" : "wizard.ttsIntro")}</Text>
    {catalogue.state === "failed" ? <Alert tone="danger" live className="voice-catalogue-error" title={catalogue.error} details={catalogue.details} />
      : !catalogueShown(catalogue) || !draft ? <Text size="sm" className="wizard-loading" announce="polite"><Spinner inline />{t("voice.loading")}</Text>
        : <div className="wizard-stage">{task === "stt" ? <TranscriptionChoices draft={draft} setup trial={trial} /> : <SpeechChoices draft={draft} setup trial={trial} />}</div>}
  </section>;
}

/** The voice steps' footer. Once the model is ready — made ready in its own block above (ModelPrepare), as in Settings
 *  — trying it is the main action and going on without it the other; once it worked, Continue is. Trying stays
 *  optional: nothing waits for it but the model. */
/** The model steps' footer, the same in Transcription, Voice and End of turn, always one line: Back, then what it says
 *  and its actions — Try it the main one, running the step's try block (Continue without trying beside it once the
 *  model is ready; Stop while it runs; Continue once tried). `reason`: the step's model is not ready (said in the row, cut short with its whole text kept);
 *  `tryReason`: only the try can't run yet (no sentence to say, no transcription to hear a turn). Blocked actions stay focusable, saying why (`blockedBy`). */
/** `skip`: while the model is not ready, the quiet "Continue without …" left of the main action. */
function ModelStepFooter({ waiting: held, reason = "", reasonQuiet, tryReason, running, tried, onTry, onStop, onContinue, skip, t }: {
  waiting: boolean; reason?: string; reasonQuiet?: boolean; tryReason?: string; running: boolean; tried: boolean;
  onTry(): void; onStop(): void; onContinue(): void; skip?: ReactNode; t: Translate;
}) {
  const waiting = held && !running;
  const said = waiting && reason ? reason : !running && tryReason ? tryReason : "";
  // Shown, one line that a long reason cuts short: said whole in a tooltip while it is (Truncate); hidden, for a screen reader only.
  const line = !said ? null : reasonQuiet && waiting ? <VisuallyHidden as="p" id="wizard-stage-reason">{said}</VisuallyHidden>
    : <Text truncate size="sm" data-bar="reason" id="wizard-stage-reason">{said}</Text>;
  const blocked = (on: boolean) => ({ disabled: on, blockedBy: on ? "wizard-stage-reason" : undefined });
  const goOn = () => { if (running) onStop(); onContinue(); };
  if (tried && !running) return <Button type="button" variant="primary" id="wizard-stage-action" onClick={onContinue}>{t("wizard.continue")}<ArrowRightIcon /></Button>;
  return <>
    {line}
    {!waiting && <Button type="button" variant="ghost" tone="neutral" className="wizard-quiet" data-bar="quiet" id="wizard-stage-action" onClick={goOn}>{t("wizard.continueWithoutTrying")}</Button>}
    {waiting && skip}
    <Button type="button" variant="primary" id="wizard-try" {...blocked(waiting || (!running && !!tryReason))} onClick={running ? onStop : onTry}>
      <IconSwap motion="rotate" show={running ? "stop" : "try"} faces={{ try: <TryIcon />, stop: <StopIcon /> }} />
      <TextSwap show={running ? "stop" : "try"} faces={{ try: t("try.tryIt"), stop: t("try.stop") }} /></Button>
  </>;
}

/** The text is at one of the phone's large sizes (lib/text-scale.ts). */
function useLargeText() {
  return useSyncExternalStore((notify) => {
    const observer = new MutationObserver(notify);
    observer.observe(document.documentElement, { attributeFilter: ["data-text-large"] });
    return () => observer.disconnect();
  }, () => document.documentElement.hasAttribute("data-text-large"));
}

export function Wizard() {
  const t = translator();
  // The small-screen layout's own query (onboarding.css).
  const phone = useMedia("(max-width: 599px), (max-height: 520px)");
  const largeText = useLargeText();
  const onboarding = useOnboarding();
  // The permissions step is shown where there is something to ask: the microphone, or what the app's media handling needs.
  const mediaListed = listsMediaPermissions(useMediaDuck().status);
  const permissionsAsked = onboarding.microphone.state !== "none" || mediaListed;
  const machines = useRoomStore((state) => state.machines);
  const hostAgents = useRoomStore((state) => state.facts.hostAgents);
  const dialog = useRef<HTMLDialogElement>(null);
  // Put off or done, focus goes to the room's main region: the setup opened by itself (focus-return.ts).
  useDialogFocusReturn(dialog);
  const title = useRef<HTMLHeadingElement>(null);
  // Where the pairing form puts its Connect: this footer, as the step's main action.
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);
  const [choice, setChoice] = useState<"agents" | "remote" | null>(onboarding.record.choice);
  // How the models are got ready, as the two cards say it now; the record keeps it once the person goes on (Recommended by default).
  const [mode, setMode] = useState<VoiceMode>(onboarding.record.voice_mode ?? "recommended");
  const recommendedWait = useRecommendedWait(t);
  const modeWait = mode === "recommended" ? recommendedWait : "";
  const [completing, setCompleting] = useState(false);
  const touched = useRef(false);
  const localMachine = machines.find((machine) => machine.local && machine.state === "connected" && machine.pairingId);
  // Another machine: the one answering, else the newest paired. Every machine is live at once: none is "in use".
  const remoteMachine = machines.find((machine) => !machine.local && !machine.revoked && machine.state === "connected")
    ?? machines.find((machine) => !machine.local && !machine.revoked);
  // Whose agents the setup shows: this computer's on its path, the other machine's on the other.
  const agentsFp = (onboarding.path === "remote" ? remoteMachine?.pairingId : localMachine?.pairingId ?? remoteMachine?.pairingId) ?? null;
  const { step } = onboarding;
  const stageTask = step === "W4" ? "stt" : step === "W4v" ? "tts" : null;
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const trial = useVoiceTry(stageTask, { onTried: (task) => void onboarding.markTried(task) });
  const model = useModelState(stageTask ?? "stt", draft);
  const speechLanguage = useRoomStore((state) => state.facts.speechLanguage);
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const preview = voicePreview(draft ?? defaultVoiceSettings(), catalogs, speechLanguage, useUiLanguage());
  const [sample, setSample] = useState(() => preview.sample);
  const editedSample = useRef(false);
  useEffect(() => { if (!editedSample.current) setSample(preview.sample); }, [preview.sample]);
  const editSample = (text: string) => { editedSample.current = true; setSample(text); };
  const tryAgain = () => void trial.run(stageTask === "stt" ? {} : { text: sample.trim(), language: preview.language });
  const tried = !!stageTask && onboarding.tried(stageTask);
  const stage: StageTry = { ...trial, start: tryAgain, tried, hint: tried ? undefined : t("wizard.tryHint"), sentence: sample, setSentence: editSample };
  // The end of turn waits for its model when it is the smart one, as the voice steps wait for theirs.
  const turnModel = useModelState("end-of-turn", draft);
  const turnWaits = !!turnModel.model && !turnModel.ready;
  // The end of turn's try is the setup's, as the voice steps' are: its footer starts and stops it, the step shows it.
  // Tried once a turn has ended in it.
  const turnTry = useTurnTry({ active: onboarding.open && step === "W5", smartBlocked: turnWaits });
  const [turnTried, setTurnTried] = useState(false);
  if (turnTry.trial.turn && !turnTried) setTurnTried(true);
  const sttModel = useModelState("stt", draft);
  // Recommended's screen: the setup waits for the models it asked the room for.
  const progress = useModelsProgress(t, step === "WP");

  // W1's preselection: this computer wherever it can host agents, else another machine; what the person picks wins.
  useEffect(() => {
    if (touched.current || onboarding.record.choice) return;
    setChoice(onboarding.canHostAgents ? "agents" : "remote");
  }, [onboarding.canHostAgents, onboarding.record.choice]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (onboarding.open && !element.open) typeof element.showModal === "function" ? element.showModal() : element.setAttribute("open", "");
    if (!onboarding.open && element.open) typeof element.close === "function" ? element.close() : element.removeAttribute("open");
  }, [onboarding.open]);
  // A new step is seen to arrive: its body starts at the top (drawn anew), slides in from the side it came from, and its
  // title takes the focus, so a screen reader says it. The direction is the steps' order.
  useEffect(() => { if (onboarding.open) title.current?.focus(); }, [onboarding.open, step]);
  const travel = useRef<{ step: OnboardingStep; direction: "forward" | "back" | null }>({ step, direction: null });
  if (travel.current.step !== step) travel.current = { step, direction: ORDER.indexOf(step) < ORDER.indexOf(travel.current.step) ? "back" : "forward" };

  // A machine prepared or paired while its step shows moves the setup on by itself, to where it then stands (a machine
  // that answers after the setup opened leaves the steps already done behind). Only one that becomes ready there: a
  // step arrived at with its machine already ready (asked for by name) stays, with Continue.
  const readyOnArrival = useRef({ step, local: onboarding.localReady, remote: onboarding.remoteReady });
  if (readyOnArrival.current.step !== step) readyOnArrival.current = { step, local: onboarding.localReady, remote: onboarding.remoteReady };
  useEffect(() => {
    if (!onboarding.open) return;
    const arrived = readyOnArrival.current;
    if (step === "W2" && onboarding.localReady && !arrived.local) onboarding.openWizard();
    if (step === "W2r" && onboarding.remoteReady && !arrived.remote) onboarding.openWizard();
  }, [onboarding.open, step, onboarding.localReady, onboarding.remoteReady, onboarding.record.agents_done]);
  // The permissions step comes after the basics whenever there is a microphone to ask for, allowed already or not: it
  // always shows, saying where each stands, and waits for Continue (operator, 2026-10-16). After it, where the agents are.
  // The microphone is needed to speak, not to call (operator, 2026-10-28): skipped, the call joins to listen. After the machine,
  // how the models are got ready.
  const modeStep: OnboardingStep = "WM";
  const permissionsNext: OnboardingStep = onboarding.canHostAgents ? "W1" : "W2r";

  // Another machine's step is always shown (operator, 2026-12-20), with Continue where one answers already.
  async function choosePath(next: "agents" | "remote") {
    if (!await onboarding.setPath(next)) return;
    onboarding.goTo(next === "agents" ? (onboarding.localReady ? "W3" : "W2") : "W2r");
  }

  async function finishAgents() {
    if (await onboarding.markAgentsDone()) onboarding.goTo(modeStep);
  }

  // The models' choice, kept: Recommended goes on to wait for them, Custom to the steps that choose each one.
  async function finishMode() {
    if (await onboarding.setVoiceMode(mode)) onboarding.goTo(mode === "recommended" ? "WP" : "W4");
  }

  async function finishBasics() {
    if (await onboarding.markBasicsDone()) onboarding.goTo(permissionsAsked ? "W4m" : permissionsNext);
  }

  async function finishStage(task: "stt" | "tts") {
    if (await onboarding.markChosen(task)) onboarding.goTo(task === "stt" ? "W4v" : "W5");
  }

  // "Continue without …": kept in the record, so a reload does not send the person back; Back still reaches the step.
  async function skipMicrophone() {
    if (await onboarding.skip("microphone")) onboarding.goTo(permissionsNext);
  }
  async function skipMachine() {
    if (await onboarding.skip("machine")) onboarding.goTo(modeStep);
  }
  async function skipStage(task: "stt" | "tts") {
    trial.finish();
    if (await onboarding.skip(task)) onboarding.goTo(task === "stt" ? "W4v" : "W5");
  }
  // Transcription and voice say the consequence in the skip's confirm, keeping the footer clean (operator, 2026-10-28): the line stays only as the blocked Try's screen-reader description; the turn step keeps its visible line.
  const stageSkip = stageTask ? <SkipConfirm id={`wizard-skip-${stageTask}`} title={t(stageTask === "stt" ? "wizard.skip.sttTitle" : "wizard.skip.ttsTitle")}
    body={t(stageTask === "stt" ? "wizard.skip.sttReason" : "wizard.skip.ttsReason")} onSkip={() => void skipStage(stageTask)} t={t} /> : undefined;
  const turnSkip = turnWaits ? <Button type="button" variant="ghost" tone="neutral" className="wizard-quiet" data-bar="quiet" data-wide id="wizard-step-skip" onClick={() => void finishTurn()}>{t("wizard.skip.turn")}</Button> : undefined;
  const machineWaits = ((step === "W2" && !onboarding.localReady) || (step === "W2r" && !onboarding.remoteReady));

  async function finishTurn() {
    if (await onboarding.markTurnDone()) onboarding.goTo("W6");
  }

  async function complete() {
    setCompleting(true);
    await onboarding.complete();
    setCompleting(false);
  }

  function choose(next: "agents" | "remote") {
    touched.current = true;
    setChoice(next);
  }

  // The bar has the model steps' groups only where the models are chosen one by one: as the cards say it before the choice
  // is made, and in the steps themselves.
  const groups = mode === "custom" || MODEL_STEPS.includes(step) ? GROUPS : GROUPS.filter((group) => !group.custom);
  const current = groups.findIndex((group) => group.steps.includes(step));
  const before = previous(step, onboarding.path, onboarding.canHostAgents, permissionsAsked);
  // With this computer passed without (d), Back from the voice goes to preparing it, not to its agents.
  const back = before === "W3" && !onboarding.localReady ? "W2" : before;
  const error = onboarding.error ? t(`wizard.error.${onboarding.error.replace("onboarding.", "")}` as MessageKey) : "";
  const agents = agentsFp ? hostAgents[agentsFp] : undefined;

  const remoteName = remoteMachine?.host ?? "";

  /** This computer's agents, to connect and disconnect. */
  const agentsBlock = <>
    <Text tone="muted">{t("wizard.agentsHere")}</Text>
    {agentsFp ? <HostAgentsPanel fp={agentsFp} /> : null}
    {/* With no machine yet, the list cannot say it; with one, the list says there are none. */}
    {!agentsFp && <Text tone="muted">{t("wizard.noAgentsConnected")}</Text>}
  </>;

  const ready = step === "W6";
  return <dialog ref={dialog} id="wizard" className="wizard-dialog" aria-labelledby="wizard-title" data-step={step} data-ready={ready || undefined}
    // Escape does nothing on any step; it is stopped at the key too: a browser closes a modal anyway after a few
    // cancelled Escapes. Closed without the setup asking for it, it is opened again.
    onCancel={(event) => event.preventDefault()}
    onKeyDown={(event) => { if (event.key === "Escape") event.preventDefault(); }}
    onClose={() => { const element = dialog.current; if (onboarding.open && element && !element.open) element.showModal?.(); }}>
    <Head current={current} groups={groups} t={t} />
    {/* The groups as a bar, done and current lit; on Ready the last turns mustard. */}
    <ProgressSteps className="wizard-stepper" label={t("wizard.progress")} steps={groups.map((group) => t(group.key))} current={current} complete={ready} />
    {!ready && <Heading level={2} size="2xl" focusTarget id="wizard-title" data-step-title className="wizard-title" ref={title}>{t(step === "WP" && progress.ready ? "wizard.title.ready" : TITLES[step])}</Heading>}
    {/* Scrolled, it says so at its top edge (a line under the title, the text fading under it), so what goes under the
        title reads as scrolled, not cut. Set on the element itself: scrolling re-renders nothing. */}
    <div className="wizard-body" key={step} data-travel={travel.current.direction ?? undefined}
      onScroll={(event) => event.currentTarget.toggleAttribute("data-scrolled", event.currentTarget.scrollTop > 0)}>
      {error && !ready && <Alert tone="danger" live title={error} />}
      {step === "W1" && <section>
        <Text tone="muted">{t("wizard.where.body")}</Text>
        <MachineChoices local={onboarding.canHostAgents} label={t("wizard.title.where")} chosen={choice} onChoose={choose} t={t} />
      </section>}
      {step === "W0" && <BasicsStep t={t} />}
      {step === "W2" && <PrepareStep ready={onboarding.localReady} t={t} />}
      {step === "W2r" && <section>
        <PairMachine idPrefix="wizard-pairing" rows={2} submitIn={onboarding.remoteReady ? null : footerSlot} />
      </section>}
      {step === "W3" && <section>{agentsBlock}</section>}
      {step === "WM" && <ModeStep mode={mode} onChange={setMode} note={largeText ? t("autoSetup.mode.later") : undefined} t={t} />}
      {step === "WP" && <ModelsProgress progress={progress} t={t} />}
      {step === "W4m" && <PermissionsStep microphone={onboarding.microphone} openSettings={onboarding.openMicrophoneSettings} onRequest={() => void onboarding.requestMicrophone()} t={t} />}
      {stageTask && <StageStep key={step} task={stageTask} stage={stage} t={t} />}
      {step === "W5" && <TurnStep turnTry={turnTry} t={t} />}
      {ready && <ReadyStep path={onboarding.path} machineName={remoteName} title={title} t={t} live={{ machine: onboarding.machineAnswers, microphone: onboarding.microphone.ready }}
        microphoneNone={onboarding.microphone.state === "none"} />}
          </div>
    <ActionBar className="wizard-actions" single={!!stageTask || step === "W5" || step === "W4m"}>
      {back && <Button type="button" variant="ghost" tone="neutral" className="wizard-back" data-bar="back" onClick={() => onboarding.goTo(back)}><BackIcon /><Text as="span" data-bar="back-label">{t("wizard.back")}</Text></Button>}
      {step === "W0" && <Button type="button" variant="primary" onClick={() => void finishBasics()}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {step === "W1" && <SkipConfirm id="wizard-skip-machine" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={() => void skipMachine()} t={t} />}
      {step === "W1" && <Button type="button" variant="primary" disabled={!choice} onClick={() => choice && void choosePath(choice)}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {/* Skip for now, secondary, always left of the step's forward action (operator, 2026-10-16). */}
      {machineWaits && <SkipConfirm id="wizard-skip-machine" title={t("wizard.skip.machineTitle")} body={t("wizard.skip.machineReason")} onSkip={() => void skipMachine()} t={t} />}
      {/* Continue in sight while this computer is prepared, waiting and saying why, as the permissions step does
          (operator, 2026-10-16): aria-disabled (blockedBy), so it stays focusable and its tooltip shows. */}
      {step === "W2" && <Tooltip content={onboarding.localReady ? null : t("wizard.prepare.continueWaiting")}>
        <Button type="button" variant="primary" id="wizard-prepare-continue" waiting={!onboarding.localReady}
          disabled={!onboarding.localReady} blockedBy={onboarding.localReady ? undefined : "wizard-prepare-continue-why"}
          onClick={() => onboarding.goTo("W3")}>{t("wizard.continue")}<ArrowRightIcon /></Button>
      </Tooltip>}
      {step === "W2" && !onboarding.localReady && <VisuallyHidden id="wizard-prepare-continue-why">{t("wizard.prepare.continueWaiting")}</VisuallyHidden>}
      {step === "W2r" && onboarding.remoteReady && <Button type="button" variant="primary" onClick={() => onboarding.goTo(modeStep)}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      <span ref={setFooterSlot} data-bar="slot" />
      {step === "W3" && <Button type="button" variant="primary" onClick={() => void finishAgents()}>{t("wizard.continue")}<ArrowRightIcon /></Button>}
      {step === "W4m" && <MicrophoneContinue microphone={onboarding.microphone} onContinue={() => void onboarding.markMicrophoneDone().then((done) => { if (done) onboarding.goTo(permissionsNext); })}
        skip={<SkipConfirm id="wizard-skip-microphone" title={t("wizard.skip.microphoneTitle")} body={t("wizard.skip.microphoneReason")} onSkip={() => void skipMicrophone()} t={t} />} t={t} />}
      {/* The choice's own caption, beside the button that commits it: it says the choice is not final. With large text
          it is in the body (ModeStep): the footer would take half the screen. */}
      {step === "WM" && !largeText && <Text size="sm" data-bar="note">{t("autoSetup.mode.later")}</Text>}
      {/* Recommended waits, saying why, until it can say what it downloads; Custom never does. */}
      {step === "WM" && <Tooltip content={modeWait || null}>
        <Button type="button" variant="primary" id="wizard-mode-continue" waiting={!!modeWait} disabled={!!modeWait} blockedBy={modeWait ? "wizard-mode-continue-why" : undefined} onClick={() => void finishMode()}>
          <TextSwap show={mode} faces={{ recommended: t("autoSetup.start"), custom: t("wizard.continue") }} /><ArrowRightIcon /></Button>
      </Tooltip>}
      {step === "WM" && modeWait && <VisuallyHidden id="wizard-mode-continue-why">{modeWait}</VisuallyHidden>}
      {/* Recommended waits for its models as a manual model step waits for its own: Enter is for when they are all ready, and
          meanwhile the quiet Skip for now says what is lost and goes on without waiting (the downloads go on; the call area shows them). */}
      {step === "WP" && !progress.ready && <SkipConfirm id="wizard-skip-models" title={t("autoSetup.skip.title")} body={progress.reasons} onSkip={() => void complete()} t={t} />}
      {step === "WP" && !progress.ready && <VisuallyHidden id="wizard-models-why">{progress.reasons}</VisuallyHidden>}
      {step === "WP" && <Button type="button" variant="primary" size={progress.ready ? "lg" : undefined} className="wizard-enter" loading={completing} disabled={!progress.ready}
        blockedBy={progress.ready ? undefined : "wizard-models-why"} onClick={() => void complete()}>{t("wizard.enter")}<ArrowRightIcon /></Button>}
      {stageTask && <ModelStepFooter waiting={!(model.model && model.ready)} reason={t(stageTask === "stt" ? "wizard.skip.sttReason" : "wizard.skip.ttsReason")} reasonQuiet skip={stageSkip}
        tryReason={stageTask === "tts" && !sample.trim() ? t("wizard.wait.sentence") : undefined}
        running={trial.trial.phase === "running"} tried={onboarding.tried(stageTask) && !model.needsKey}
        onTry={tryAgain} onStop={trial.finish} onContinue={() => void finishStage(stageTask)} t={t} />}
      {step === "W5" && <ModelStepFooter waiting={turnWaits} reason={turnWaits ? t("wizard.skip.turnReason") : ""} reasonQuiet={phone} skip={turnSkip} tryReason={sttModel.ready ? undefined : t("settings.save.waitTranscription")}
        running={turnTry.running} tried={turnTried} onTry={turnTry.start} onStop={turnTry.stop} onContinue={() => void finishTurn()} t={t} />}
      {ready && <Button type="button" variant="primary" size="lg" className="wizard-enter" loading={completing} onClick={() => void complete()}>
        {t("wizard.enter")}<ArrowRightIcon />
      </Button>}
    </ActionBar>
  </dialog>;
}

/** "Skip for now" (machine, operator 2026-10-16; transcription and voice, 2026-10-28): a quiet button that first says what
 *  skipping means — what is missing and where to get it later — with Go back (focused) and Got it — an acknowledgement, short enough for a phone. */
function SkipConfirm({ id, title, body, onSkip, t }: { id: string; title: string; body: string; onSkip(): void; t: Translate }) {
  const [asking, setAsking] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  return <>
    <Button type="button" variant="ghost" tone="neutral" className="wizard-quiet" data-bar="quiet" id="wizard-step-skip" onClick={() => setAsking(true)}>{t("wizard.skip.later")}</Button>
    {asking && createPortal(<Dialog open size="sm" id={id} titleId={`${id}-title`} title={title}
      initialFocus={back} onClose={() => setAsking(false)}
      footer={<>
        <Button ref={back} type="button" variant="secondary" onClick={() => setAsking(false)}>{t("wizard.skip.goBack")}</Button>
        <Button type="button" variant="primary" onClick={() => { setAsking(false); onSkip(); }}>{t("wizard.skip.gotIt")}</Button>
      </>}>
      <Text>{body}</Text>
    </Dialog>, document.body)}
  </>;
}
