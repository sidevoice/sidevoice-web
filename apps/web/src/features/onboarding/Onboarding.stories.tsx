import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionBar, Button } from "@sidevoice/ui/primitives";
import { ArrowRightIcon } from "@sidevoice/ui/icons";
import { Wizard } from "./Wizard";
import { MicrophoneContinue, PermissionsStep } from "./PermissionsStep";
import { ReadyStep } from "./ReadyStep";
import { OnboardingProvider } from "./onboarding-context";
import { AppHost, SeededRoom, desktopApp, drawn } from "../../journeys/catalogue-kit";
import { BASE_FACTS, THIS, absent } from "../../journeys/shots";
import { ONBOARDING_STORAGE_KEY, createOnboardingRepository, emptyOnboardingRecord, trialKey, type OnboardingRecord, type OnboardingStep } from "../../services/onboarding-state";
import { localHostInstallController } from "../../services/local-host-install";
import { defaultVoiceSettings } from "../../services/voice-settings.js";
import type { MicrophoneSnapshot } from "../../services/microphone-access";
import { translator } from "../../i18n/translator";

/* The first-run setup (Wizard), every step as the person meets it, on a desktop and on a phone: the basics, the permissions
 * this device gives, where the agents run (this computer, prepared and its agents connected, or another machine paired),
 * transcription, the voice, when a turn ends, and Ready. Each story is the real setup without its runtime, open at its step
 * (OnboardingProvider's `startAt`, as the journeys' storyboard opens it) over a room seeded the way the storyboard seeds it
 * (journeys/shots.ts: paired with the NUC, the local voice models downloaded, its record kept in memory), with an app standing
 * in: on a desktop the desktop app, which can run agents on this computer and asks the system for the microphone; on a phone
 * an app that only asks for the microphone (a phone never runs agents itself: it pairs another machine), so every story says
 * the same whatever this browser has allowed. Pressing what asks the runtime does nothing; Back, Continue and the choices move
 * through the steps as in the app. A modal over the whole page: the "Light + dark" switch shows one of the two.
 *
 * Below the steps, two boards draw a step's states side by side, outside the dialog: the permissions step with its footer
 * (PermissionsStep, MicrophoneContinue), and Ready's recap all set and partly (ReadyStep). */

type Mic = "prompt" | "granted" | "denied" | "missing";
/** The system's answer for the microphone, as an app's bridge gives it (host `microphone`); asking allows it. Blocked, how to
 *  allow it is the app's own words (an app answers them itself, in its language), not the viewing browser's. */
const microphone = (state: Mic) => ({ state: async () => state, request: async () => (state === "prompt" ? "granted" : state),
  help: () => ({ steps: ["Open System Settings › Privacy & Security › Microphone, and turn Sidevoice on."] }) });
const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
const STOPPED = { ...RUNNING, state: "stopped-by-person", reachable: false, installed: false, service: "none" };

/** Installs pressed in a story: each runs on until its story goes, and then fails, so the page's install (module state) can be
 *  forgotten (Setup) and the next story starts where it says. */
const pressed = new Set<(reason: unknown) => void>();

/** The desktop app: this computer's service as `local` says (or nothing installed yet), installing Sidevoice itself where
 *  `installs` (an install that runs on while the story shows), and the microphone as `mic`. */
function computer({ mic = "granted", local, installs = false }: { mic?: Mic; local?: Record<string, unknown>; installs?: boolean } = {}) {
  const app = desktopApp();
  const localHost = { ...(app.localHost as Record<string, unknown>), state: async () => local ?? { state: "absent" },
    ...(installs ? { install: () => Object.assign(new Promise((_, reject) => { pressed.add(reject); }), { job: "j" }) } : {}) };
  return { ...app, localHost, microphone: microphone(mic) };
}
/** A phone's app: it asks for the microphone, and runs no agents. */
const phone = (mic: Mic = "granted") => ({ microphone: microphone(mic) });

/** This computer prepared and answering: its machine, its service running, its agents listed. */
const HERE = { pairings: [THIS], callNode: null, machineLinks: { [THIS.fp]: { reach: "ok", via: "node" } }, localHostStatus: RUNNING, localHostAvailable: true };
/** No machine yet. */
const NO_MACHINE = { pairings: [], callNode: null, machineLinks: {} };
const VOICE = BASE_FACTS.voiceSettings as ReturnType<typeof defaultVoiceSettings>;

/** The setup open at `step` over a room seeded with `facts` (over the storyboard's base), its record `record` kept in memory,
 *  `app` standing in for the app. */
function Setup({ step, record = {}, facts = {}, app }: { step: OnboardingStep; record?: Partial<OnboardingRecord>; facts?: Record<string, unknown>; app: Record<string, unknown> }) {
  const [repository] = useState(() => {
    const memory = new Map([[ONBOARDING_STORAGE_KEY, JSON.stringify({ ...emptyOnboardingRecord(), ...record })]]);
    return createOnboardingRepository({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
  });
  // The app's install of this computer is the page's one (module state): one pressed in a story (Prepare this computer) ends
  // with it and is forgotten, so the next story starts where it says.
  useEffect(() => () => {
    for (const reject of pressed) reject({ key: "install.cancelled" });
    pressed.clear();
    setTimeout(() => localHostInstallController.clear(), 0);
  }, []);
  return <AppHost members={app}><SeededRoom facts={{ ...BASE_FACTS, ...facts }}>
    <OnboardingProvider repository={repository} startAt={step}><Wizard /></OnboardingProvider>
  </SeededRoom></AppHost>;
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };
/** A phone draws at its own width, not at the desktop's (parameters.catalogue.width). */
const NARROW = { catalogue: { width: 0 } };
const BASICS = { basics_done: true };
const REMOTE = { basics_done: true, choice: "remote" as const };
const AGENTS = { basics_done: true, choice: "agents" as const };

const meta = {
  title: "Product/Onboarding",
  component: Wizard,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 1280 } },
  globals: DESKTOP,
} satisfies Meta<typeof Wizard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A phone's version of a step: the same setup at a phone's width, the whole screen, its footer pinned. */
const onAPhone = (story: Story): Story => ({ ...story, globals: PHONE, parameters: NARROW });

// ----- the basics

/** The basics: how it looks, this device's name, the interface's language. Continue goes on. */
export const Basics: Story = { render: () => <Setup step="W0" app={computer()} /> };
export const BasicsPhone: Story = onAPhone({ name: "Basics · phone", render: () => <Setup step="W0" app={phone()} /> });

// ----- permissions

/** The permissions: the microphone not asked yet — Allow microphone (tonal, its row's); Continue waits, saying why, with Skip
 *  for now beside it. */
export const Permissions: Story = { render: () => <Setup step="W4m" record={BASICS} app={computer({ mic: "prompt" })} /> };
export const PermissionsPhone: Story = onAPhone({ name: "Permissions · phone", render: () => <Setup step="W4m" record={BASICS} app={phone("prompt")} /> });
/** Allowed: the badge in the action's place, and Continue goes on. */
export const PermissionsAllowed: Story = { name: "Permissions · allowed", render: () => <Setup step="W4m" record={BASICS} app={computer({ mic: "granted" })} /> };
/** Blocked: Check again, and how to allow it on this system. */
export const PermissionsBlocked: Story = { name: "Permissions · blocked", render: () => <Setup step="W4m" record={BASICS} app={computer({ mic: "denied" })} /> };

// ----- where the agents run

/** Where you use your agents: this computer (preselected, in the desktop app) or another machine; Skip for now. */
export const Where: Story = { render: () => <Setup step="W1" record={BASICS} app={computer()} /> };
export const WherePhone: Story = onAPhone({ name: "Where · narrow window", render: () => <Setup step="W1" record={BASICS} app={computer()} /> });
/** Prepare this computer: the app installs Sidevoice here (Prepare this computer), I'll do it myself under it; Continue waits
 *  for this computer to answer. */
export const Prepare: Story = { render: () => <Setup step="W2" record={AGENTS} app={computer({ installs: true })} /> };
export const PreparePhone: Story = onAPhone({ name: "Prepare · narrow window", render: () => <Setup step="W2" record={AGENTS} app={computer({ installs: true })} /> });
/** Installed but stopped: Start brings it back, not the command. */
export const PrepareStopped: Story = { name: "Prepare · stopped",
  render: () => <Setup step="W2" record={AGENTS} facts={{ localHostStatus: STOPPED, localHostAvailable: true }} app={computer({ local: STOPPED })} /> };
/** Ready here: the agents on this computer, Connect or Disconnect each. */
export const Agents: Story = { render: () => <Setup step="W3" record={AGENTS} facts={HERE} app={computer({ local: RUNNING })} /> };
export const AgentsPhone: Story = onAPhone({ name: "Agents · narrow window", render: () => <Setup step="W3" record={AGENTS} facts={HERE} app={computer({ local: RUNNING })} /> });
/** Another machine: how to prepare it, then its one-time code; Connect in the footer. */
export const Pair: Story = { render: () => <Setup step="W2r" record={REMOTE} facts={NO_MACHINE} app={computer()} /> };
export const PairPhone: Story = onAPhone({ name: "Pair · phone", render: () => <Setup step="W2r" record={REMOTE} facts={NO_MACHINE} app={phone()} /> });
/** Skip for now pressed: what skipping means, Go back (focused) and Got it. */
export const SkipConfirm: Story = {
  name: "Skip for now · confirm",
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    for (let tries = 0; tries < 40 && !doc.getElementById("wizard-step-skip"); tries++) await drawn(50);
    doc.getElementById("wizard-step-skip")?.click();
  },
  render: () => <Setup step="W2r" record={REMOTE} facts={NO_MACHINE} app={computer()} />,
};

// ----- how the voice is got ready

const NOTHING_YET = absent("smart-turn-v3", "whisper-base", "kokoro-82m-v1.0");
/** The choice after the machine: Recommended (preselected), with how much it downloads here, or Custom, with the caption that the
 *  models can be changed later. */
export const Mode: Story = { name: "How to get the voice ready", render: () => <Setup step="WM" record={REMOTE} facts={NOTHING_YET} app={computer()} /> };
export const ModePhone: Story = onAPhone({ name: "How to get the voice ready · phone", render: () => <Setup step="WM" record={REMOTE} facts={NOTHING_YET} app={phone()} /> });
/** This device's models could not be read: Set up is held, with the error and its Retry; Custom goes on. */
export const ModeFailedPhone: Story = onAPhone({ name: "How to get the voice ready · models not read · phone",
  render: () => <Setup step="WM" record={REMOTE} facts={{ voiceCatalogue: { state: "failed", catalogs: [], error: "The models could not be read. Try again.", details: "The engine did not answer" } }} app={phone()} /> });
/** Every recommended model already here: it says there is nothing to download. */
export const ModeDownloaded: Story = { name: "How to get the voice ready · models already here", render: () => <Setup step="WM" record={REMOTE} app={computer()} /> };
const RECOMMENDED = { ...REMOTE, voice_mode: "recommended" as const };
const QUEUE = { voiceInstall: { task: "end-of-turn", model: "smart-turn-v3", state: "running", fraction: 0.4, error: "", details: "" },
  voiceQueue: [{ task: "stt", model: "whisper-base", state: "waiting", error: "", details: "" }, { task: "tts", model: "kokoro-82m-v1.0", state: "waiting", error: "", details: "" }] };
/** Recommended waiting: one row a model, the first downloading and the others waiting their turn; Skip for now asks first. */
export const Progress: Story = { name: "Recommended · downloading", render: () => <Setup step="WP" record={RECOMMENDED} facts={{ ...NOTHING_YET, ...QUEUE }} app={computer()} /> };
export const ProgressPhone: Story = onAPhone({ name: "Recommended · downloading · phone", render: () => <Setup step="WP" record={RECOMMENDED} facts={{ ...NOTHING_YET, ...QUEUE }} app={phone()} /> });
/** A download that failed: its row says so, with Retry. */
export const ProgressFailed: Story = { name: "Recommended · a download failed",
  render: () => <Setup step="WP" record={RECOMMENDED} facts={{ ...NOTHING_YET, voiceInstall: null,
    voiceQueue: [{ task: "stt", model: "whisper-base", state: "failed", error: "The model could not be downloaded. Check the connection and try again.", details: "net" }] }} app={computer()} /> };
/** Every model on disk: the setup is done, Enter Sidevoice. */
export const ProgressReady: Story = { name: "Recommended · ready", render: () => <Setup step="WP" record={RECOMMENDED} app={computer()} /> };

// ----- transcription, the voice, the end of a turn

/** Transcription, its model ready: Try it in the try's block and in the footer, Continue without trying beside it. */
export const Transcription: Story = { render: () => <Setup step="W4" record={REMOTE} app={computer()} /> };
export const TranscriptionPhone: Story = onAPhone({ name: "Transcription · phone", render: () => <Setup step="W4" record={REMOTE} app={phone()} /> });
/** Its model not downloaded yet: Try waits, saying why; Skip for now. */
export const TranscriptionNotDownloaded: Story = { name: "Transcription · model not downloaded",
  render: () => <Setup step="W4" record={REMOTE} facts={{ voiceSettings: { ...VOICE, stt: { catalog: "local", model: "whisper-small", language: null } } }} app={computer()} /> };
/** Tried with these settings: Continue. */
export const TranscriptionTried: Story = { name: "Transcription · tried",
  render: () => <Setup step="W4" record={{ ...REMOTE, trials: { stt: trialKey(VOICE.stt) ?? undefined } }} app={computer()} /> };
/** The voice: a sentence to hear, editable; Try it. */
export const Voice: Story = { render: () => <Setup step="W4v" record={REMOTE} app={computer()} /> };
export const VoicePhone: Story = onAPhone({ name: "Voice · phone", render: () => <Setup step="W4v" record={REMOTE} app={phone()} /> });
/** When your turn ends: Smart (recommended) or Silence, patience; Try it. */
export const EndOfTurn: Story = { name: "End of turn", render: () => <Setup step="W5" record={REMOTE} app={computer()} /> };
export const EndOfTurnPhone: Story = onAPhone({ name: "End of turn · phone", render: () => <Setup step="W5" record={REMOTE} app={phone()} /> });
/** Smart's model not downloaded yet: Try waits, and Continue with silence for now is the quiet way on — the longest phone
 *  footer of the setup. */
export const EndOfTurnModelMissing: Story = { name: "End of turn · model not downloaded",
  render: () => <Setup step="W5" record={REMOTE} facts={absent("smart-turn-v3")} app={computer()} /> };
export const EndOfTurnModelMissingPhone: Story = onAPhone({ name: "End of turn · model not downloaded · phone",
  render: () => <Setup step="W5" record={REMOTE} facts={absent("smart-turn-v3")} app={phone()} /> });

// ----- ready

const DONE = { ...REMOTE, turn_done: true };
/** Ready: what was set up, what to tell an agent, Enter Sidevoice. */
export const Ready: Story = { render: () => <Setup step="W6" record={DONE} app={computer()} /> };
export const ReadyPhone: Story = onAPhone({ name: "Ready · phone", render: () => <Setup step="W6" record={DONE} app={phone()} /> });
/** Ready with things passed without: the microphone not allowed, the voice not downloaded — a calmer title, each row saying
 *  where it is offered later. */
export const ReadyPartial: Story = { name: "Ready · partly set up",
  render: () => <Setup step="W6" record={{ ...DONE, microphone_skipped: true }} facts={absent("kokoro-82m-v1.0")} app={computer({ mic: "prompt" })} /> };

// ----- the boards

/** A step's body and its footer, as the dialog draws them, outside the dialog: several side by side. */
function Frame({ label, children, footer }: { label: string; children: ReactNode; footer: ReactNode }) {
  return <figure style={{ margin: 0, display: "grid", gap: 6, minWidth: 0 }}>
    <figcaption className="catalogue-label">{label}</figcaption>
    <div style={{ display: "grid", border: "1px solid var(--sv-border)", borderRadius: 16, background: "var(--sv-surface)", overflow: "hidden" }}>
      <div className="wizard-body">{children}</div>
      <ActionBar className="wizard-actions">{footer}</ActionBar>
    </div>
  </figure>;
}

type MicState = MicrophoneSnapshot["state"];
const snapshot = (state: MicState): MicrophoneSnapshot => ({ state, asker: "page", known: true, dismissed: false, unchanged: false, from: null });
const MIC_STATES: { state: MicState; label: string }[] = [
  { state: "prompt", label: "Not asked yet: Allow microphone; Continue waits" },
  { state: "requesting", label: "Asking: the browser's prompt is up" },
  { state: "granted", label: "Allowed: Continue goes on" },
  { state: "denied", label: "Blocked: Check again, and how to allow it" },
  { state: "missing", label: "No microphone found: Check again" },
];

/** The permissions step in each of the microphone's states, with its footer: the action in the row (Allow microphone, Check
 *  again; Allowed once it is), and the footer's Continue, waiting until it is allowed with Skip for now beside it. As a browser
 *  asks (the words are the page's); pressing asks nothing here. */
export const PermissionsStepStates: Story = {
  name: "Board · permissions step",
  parameters: { layout: "padded", catalogue: { width: 1280 } },
  render: () => {
    const t = translator();
    const skip = <Button type="button" variant="ghost" tone="neutral" className="wizard-quiet" data-bar="quiet">{t("wizard.skip.later")}</Button>;
    return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(420px, 1fr))", gap: 20 }}>
      {MIC_STATES.map(({ state, label }) => (
        <Frame key={state} label={label} footer={<MicrophoneContinue microphone={snapshot(state)} onContinue={() => {}} skip={skip} t={t} />}>
          <PermissionsStep microphone={snapshot(state)} openSettings={null} t={t} />
        </Frame>
      ))}
    </div>;
  },
};

/** Ready's recap with its footer, from a room seeded as `facts` says, the machine and the microphone as `live` says. */
function Recap({ label, facts = {}, live, path = "remote" }: { label: string; facts?: Record<string, unknown>; live: { machine: boolean; microphone: boolean }; path?: "agents" | "remote" }) {
  const t = translator();
  const title = useRef<HTMLHeadingElement>(null);
  return <SeededRoom facts={{ ...BASE_FACTS, ...facts }}>
    <Frame label={label} footer={<Button type="button" variant="primary" size="lg" className="wizard-enter">{t("wizard.enter")}<ArrowRightIcon /></Button>}>
      <ReadyStep path={path} machineName="NUC" title={title} t={t} live={live} />
    </Frame>
  </SeededRoom>;
}

/** Ready, all set and partly: every row done (a check), or the microphone not allowed and the voice not downloaded yet (a dash,
 *  never red, and where it is offered later), under the calmer title. Enter Sidevoice goes in either way. */
export const ReadyStepStates: Story = {
  name: "Board · ready",
  parameters: { layout: "padded", catalogue: { width: 1280 } },
  render: () => <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(520px, 1fr))", gap: 20 }}>
    <Recap label="All set: another machine, every model ready" live={{ machine: true, microphone: true }} />
    <Recap label="Partly: the microphone passed without, the voice not downloaded" facts={absent("kokoro-82m-v1.0")} live={{ machine: true, microphone: false }} />
    <Recap label="This computer, not answering yet" path="agents" live={{ machine: false, microphone: true }} />
  </div>,
};
