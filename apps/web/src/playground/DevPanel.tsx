import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button, Card, CopyButton, Group, IconButton, Row, Segmented, Select, Switch, TooltipProvider } from "@sidevoice/ui/primitives";
import { CloseIcon, DeveloperIcon, RefreshIcon } from "@sidevoice/ui/icons";
import { setThemePreference, usePageTheme } from "../lib/theme";
import { MOTION_KEY, startMotion } from "../lib/motion";
import { DOCK_DEVICES, type DockDevices } from "../lib/dock-devices";
import { CAPTIONS_CHOICES, CAPTIONS_LOOKS, type CaptionsChoice, type CaptionsLook } from "../lib/captions-look";
import { LEVEL_DISPLAYS, type LevelDisplay } from "../lib/level-display";
import { VARIANTS_KEY, onVariantsChange, variantValue } from "../lib/variants";
import { useRoomStore, RoomStoreContext } from "../state/room-store";
import { sampleCode, type AppUpdateState, type HostKind, type PairingCodeLife, type PlaygroundMock, type PlaygroundVoice } from "./mock-room";
import type { MicrophoneAnswer } from "../journeys/simulated-voice";

/* The playground's own switches, floating at the screen's right edge: whose page it is (the desktop app's or a
 * browser's), the theme, motion, the open design decisions the catalogue's toolbar switches too (the dock's
 * devices trigger, where the microphone's level shows, the captions' look and where they are chosen), and what the mock can make happen (your voice in the call, simulated or
 * this device's microphone; an app update, a device paired with nothing, a new build of the page, a pairing code to paste, the
 * first-run setup). Words in English: a developer's tool, not the product (as the journeys' storyboard).
 *
 * A modal dialog makes the rest of the page inert, so while Settings or the first-run setup is open the panel is drawn
 * inside it (still fixed to the screen's edge), and stays usable. */

/** What the panel keeps in this browser across reloads (its origin is the playground's alone). */
export interface PlaygroundPrefs {
  host: HostKind;
  /** The panel open, or folded to its button. */
  open: boolean;
  /** Set once the playground has run here: the light theme is put on only the first time. */
  started: boolean;
}

const PREFS_KEY = "sidevoice.playground";

const phoneLike = () => !!globalThis.matchMedia?.("(pointer: coarse)").matches || (globalThis.innerWidth ?? 1024) < 700;

export function readPrefs(): PlaygroundPrefs {
  let stored: Partial<PlaygroundPrefs> = {};
  try { stored = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") ?? {}; } catch { /* the defaults */ }
  return {
    // A phone (a coarse pointer, a narrow screen) is a browser's page by default: the desktop app's is the computer's.
    host: stored.host === "browser" || stored.host === "app" ? stored.host : phoneLike() ? "browser" : "app",
    // Open at first where there is room beside the app; a phone's width starts with its button alone.
    open: typeof stored.open === "boolean" ? stored.open : (globalThis.innerWidth ?? 0) >= 900,
    started: stored.started === true,
  };
}

export function writePrefs(prefs: PlaygroundPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* this visit only */ }
}

/** Writes variants into the store the app follows (lib/variants.ts), and tells this page: a write here fires no `storage`. */
function setVariants(values: Record<string, string>) {
  let stored: Record<string, unknown> = {};
  try { stored = JSON.parse(localStorage.getItem(VARIANTS_KEY) || "{}") ?? {}; } catch { /* none */ }
  try { localStorage.setItem(VARIANTS_KEY, JSON.stringify({ ...stored, ...values })); } catch { /* this visit only */ }
  window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
}

const useVariantValue = <Value extends string>(name: string, values: readonly Value[]) =>
  useSyncExternalStore(onVariantsChange, () => variantValue(name, values), () => values[0]);

/** The open page-sized dialog the panel is drawn in (Settings, the first-run setup), or none. */
function usePageDialog(): HTMLElement | null {
  const [dialog, setDialog] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let frame = 0;
    const find = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setDialog(document.querySelector<HTMLElement>("dialog#wizard[open]") ?? document.querySelector<HTMLElement>("dialog#language-settings[open]")));
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return dialog;
}

/** Reloads the page with `change` made to its query (null takes a name away). */
function reloadWith(change: Record<string, string | null>) {
  const query = new URLSearchParams(location.search);
  for (const [name, value] of Object.entries(change)) if (value === null) query.delete(name); else query.set(name, value);
  const search = query.toString();
  location.assign(location.pathname + (search ? "?" + search : ""));
}

const DOCK_DEVICES_LABELS: Record<DockDevices, string> = { current: "Today · 44px button (level + chevron)", caret: "A · small caret before the mic (split)",
  badge: "B · caret badge on the mic", "caret-end": "C · small caret after the mic (split)", menu: "D · in the ⋮ menu" };
const CAPTIONS_LOOK_LABELS: Record<CaptionsLook, string> = { current: "Today · white cards under the creature", "lower-third": "A · lower third (one dark box, names)",
  split: "B · split (agent under it, you in the corner)", karaoke: "C · karaoke (light band, words appear)", minimal: "D · minimal (plain text over a shade)", bubble: "E · comic balloons" };
const CAPTIONS_CHOICE_LABELS: Record<CaptionsChoice, string> = { toggle: "Today · the button alone (on/off)", menu: "Menu · caret beside the captions button",
  settings: "Settings › Call › Captions" };
const LEVEL_DISPLAY_LABELS: Record<LevelDisplay, string> = { current: "Today · in the bar and in the turn bubble (twice)", disc: "Disc in the mic only",
  bars: "Five bars at the mic's start only", turn: "Turn bubble only (none in the bar)" };
const UPDATE_LABELS: Record<AppUpdateState, string> = { idle: "None", available: "Available", downloading: "Downloading", ready: "Ready to restart", failed: "Download failed" };

export function DevPanel({ mock, setup }: { mock: PlaygroundMock; setup: boolean }) {
  const [prefs, setPrefs] = useState(readPrefs);
  const change = (next: Partial<PlaygroundPrefs>) => setPrefs((was) => ({ ...was, ...next }));
  const dockDevices = useVariantValue("dock-devices", DOCK_DEVICES);
  const captionsLook = useVariantValue("captions-look", CAPTIONS_LOOKS);
  const captionsChoice = useVariantValue("captions-choice", CAPTIONS_CHOICES);
  const levelDisplay = useVariantValue("level-display", LEVEL_DISPLAYS);
  // Kept across reloads.
  useEffect(() => { writePrefs(prefs); }, [prefs]);
  // What the page wears now: Settings › General changes it too.
  const theme = usePageTheme();
  const [motion, setMotion] = useState(() => { try { return localStorage.getItem(MOTION_KEY) ?? "auto"; } catch { return "auto"; } });
  // The app's update as it stands: the panel picks one, and the app's own buttons (Download, Cancel, Restart) move it on.
  const update = useSyncExternalStore(mock.subscribeAppUpdate, mock.appUpdate, mock.appUpdate);
  const [codeLife, setCodeLife] = useState<PairingCodeLife>(() => mock.pairingCodes());
  const container = usePageDialog();

  const panel = (
    <div className="playground-dock" data-open={prefs.open || undefined}>
      {prefs.open && (
        <Card className="playground-panel" role="region" aria-label="Playground">
          <IconButton className="playground-close" label="Hide the playground's switches" size="sm" onClick={() => change({ open: false })}><CloseIcon /></IconButton>
          <Group title="Playground · mock room">
            <Row label="Runs in" block>
              <Segmented label="Runs in" size="sm" value={mock.kind} onChange={(host) => { writePrefs({ ...prefs, host }); reloadWith({ host }); }}
                items={[{ value: "app", label: "Desktop app" }, { value: "browser", label: "Browser" }]} />
            </Row>
            <Row label="Theme" block>
              <Segmented label="Theme" size="sm" value={theme} onChange={(next) => setThemePreference(next)}
                items={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
            </Row>
            <Row label="Motion" block>
              <Segmented label="Motion" size="sm" value={motion} onChange={(next) => {
                try { if (next === "auto") localStorage.removeItem(MOTION_KEY); else localStorage.setItem(MOTION_KEY, next); } catch { /* none */ }
                setMotion(next); startMotion();
              }} items={[{ value: "auto", label: "Auto" }, { value: "gpu", label: "Moving" }, { value: "still", label: "Still" }]} />
            </Row>
          </Group>
          <Group title="Open decisions">
            <Row label="Dock devices" htmlFor="pg-dock-devices" description="How the call bar opens the microphone and speaker choice. Where its level shows is the next row: turn on Your voice (below) to see it move." block>
              <Select id="pg-dock-devices" size="sm" value={dockDevices} onValueChange={(value) => setVariants({ "dock-devices": value })}
                options={DOCK_DEVICES.map((value) => ({ value, label: DOCK_DEVICES_LABELS[value] }))} />
            </Row>
            <Row label="Captions" htmlFor="pg-captions-look" description="How what is said shows on the stage, yours and the agent's. Join the call and speak, or let the agent answer, to see it." block>
              <Select id="pg-captions-look" size="sm" value={captionsLook} onValueChange={(value) => setVariants({ "captions-look": value })}
                options={CAPTIONS_LOOKS.map((value) => ({ value, label: CAPTIONS_LOOK_LABELS[value] }))} />
            </Row>
            <Row label="Captions choice" htmlFor="pg-captions-choice" description="Where a person chooses whose captions show (both, the agent, you) and their size." block>
              <Select id="pg-captions-choice" size="sm" value={captionsChoice} onValueChange={(value) => setVariants({ "captions-choice": value })}
                options={CAPTIONS_CHOICES.map((value) => ({ value, label: CAPTIONS_CHOICE_LABELS[value] }))} />
            </Row>
            <Row label="Level display" htmlFor="pg-level-display" description="Where the microphone's level shows while you speak. Today it is drawn twice: in the bar (the 44px button's bars, or the disc with a caret) and in the turn bubble on the stage. Each option draws it once." block>
              <Select id="pg-level-display" size="sm" value={levelDisplay} onValueChange={(value) => setVariants({ "level-display": value })}
                options={LEVEL_DISPLAYS.map((value) => ({ value, label: LEVEL_DISPLAY_LABELS[value] }))} />
            </Row>
          </Group>
          <Group title="Make it happen">
            {mock.kind === "app" && <Row label="Desktop app update" htmlFor="pg-update" description="The room says it once ready (automatic) or as soon as found (manual, Settings › Updates), with its other notices." block>
              <Select id="pg-update" size="sm" value={update} onValueChange={(value) => mock.showAppUpdate(value as AppUpdateState)}
                options={(Object.keys(UPDATE_LABELS) as AppUpdateState[]).map((value) => ({ value, label: UPDATE_LABELS[value] }))} />
            </Row>}
            <RoomStoreContext.Provider value={mock.store}><VoiceRow mock={mock} /><PageUpdateRow mock={mock} /><MicSilentRow mock={mock} />{mock.kind === "app" && <UnpairedRow mock={mock} />}</RoomStoreContext.Provider>
            {mock.kind === "app" && <Row label="This computer's pairing codes" description="Settings › This device › Paired devices › Pair a device: a code that lasts ten minutes, as the app's do; one that runs out in forty seconds; or the app failing to make one." block>
              <Segmented<PairingCodeLife> label="This computer's pairing codes" size="sm" value={codeLife} onChange={(value) => { setCodeLife(value); mock.setPairingCodes(value); }}
                items={[{ value: "ten-minutes", label: "10 minutes" }, { value: "short", label: "40 seconds" }, { value: "fails", label: "Fails" }]} />
            </Row>}
            <Row label="A machine's pairing code" description="Copy it first, then paste it in Pair a machine (this panel waits behind other dialogs): it adds the Workstation." block>
              <CopyButton labelled variant="secondary" size="sm" label="Copy a pairing code" text={() => sampleCode()} />
            </Row>
            <Row label="Provider keys" description="Any key connects after a moment; one with “bad” or “wrong” in it is refused, as a provider would." />
            <Row label="First-run setup" description={setup ? "Leaving it reloads the room, set up." : "Reloads into the setup, from its first step."} block>
              <Button size="sm" variant="secondary" onClick={() => reloadWith({ setup: setup ? null : "1" })}>{setup ? "Leave the setup" : "Start the setup"}</Button>
            </Row>
            <Row label="On a phone" description="Opens this page in a window a phone's size; or narrow this one." block>
              <Button size="sm" variant="secondary" onClick={() => window.open(location.href, "sidevoice-phone", "popup,width=390,height=844")}>Open as a phone</Button>
            </Row>
            <Row label="Start again" description="Forgets everything changed here (layout, settings, choices) and reloads." block>
              <Button size="sm" variant="ghost" tone="neutral" onClick={() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* none */ } reloadWith({ setup: null }); }}>
                <RefreshIcon />Reset the playground
              </Button>
            </Row>
          </Group>
        </Card>
      )}
      {!prefs.open && <IconButton className="playground-toggle" label="Playground switches" elevated shape="circle" onClick={() => change({ open: true })}><DeveloperIcon /></IconButton>}
    </div>
  );
  return createPortal(<TooltipProvider>{panel}</TooltipProvider>, container ?? document.body);
}

const MICROPHONE_WORDS: Record<MicrophoneAnswer, string> = {
  listening: "Listening to this device's microphone: speak, and the turn opens while it hears you.",
  app: "The voice runs in the app here, which opens the microphone itself: the simulated voice goes on.",
  denied: "The microphone was refused (this page's permission): the simulated voice goes on.",
  unavailable: "No microphone could be opened: the simulated voice goes on.",
};

/** In the call, the person's voice: none, a simulated one speaking (the level moving like speech, the turn open on the stage) or
 *  quiet, or this device's own microphone; the call bar's level and the turn bubble move with it as the level display draws them. */
function VoiceRow({ mock }: { mock: PlaygroundMock }) {
  const inCall = useRoomStore((state) => !!state.facts.ws);
  const voice = useSyncExternalStore(mock.subscribeVoice, mock.voice, mock.voice);
  const listening = useSyncExternalStore(mock.subscribeVoice, mock.microphoneOn, mock.microphoneOn);
  const [said, setSaid] = useState<string | null>(null);
  const description = !inCall ? "Join the call first." : said ?? "A simulated voice in the call, or this device's microphone (the turn opens while it hears you). Mute and Microphone silent still apply.";
  return (
    <Row label="Your voice" description={description} disabled={!inCall} block>
      <Segmented<PlaygroundVoice> label="Your voice" size="sm" value={voice} onChange={(next) => { setSaid(null); mock.setVoice(next); }}
        items={[{ value: "off", label: "Off" }, { value: "speaking", label: "Speaking", disabled: !inCall }, { value: "quiet", label: "Quiet", disabled: !inCall }]} />
      <Button size="sm" variant="secondary" disabled={!inCall} onClick={() => {
        void mock.useMicrophone(!listening).then((answer) => { if (answer !== "closed") setSaid(answer === "off" ? null : MICROPHONE_WORDS[answer]); });
      }}>{listening ? "Stop my microphone" : "Use my microphone"}</Button>
    </Row>
  );
}

/** In the call, the microphone giving no sound (another app holds it): the room's notice, and the dot and the dimmed icon on the
 *  microphone's button. */
function MicSilentRow({ mock }: { mock: PlaygroundMock }) {
  const silent = useRoomStore((state) => !!state.facts.ws && state.facts.voiceState?.microphone === "muted");
  const inCall = useRoomStore((state) => !!state.facts.ws);
  return (
    <Row label="Microphone silent" htmlFor="pg-mic-silent" description={inCall ? "As if another app held the microphone." : "Join the call first."} disabled={!inCall}>
      <Switch id="pg-mic-silent" size="sm" checked={silent} disabled={!inCall} onChange={(on) => mock.setMicSilent(on)} />
    </Row>
  );
}

/** This device paired with nothing, this computer's service still there: the stage says so (features/pairing/Unpaired.tsx). */
function UnpairedRow({ mock }: { mock: PlaygroundMock }) {
  const unpaired = useRoomStore((state) => !(state.facts.pairings ?? []).length);
  return (
    <Row label="Paired with nothing" htmlFor="pg-unpaired" description="Sets the pairings aside (the call ends); off gives them back.">
      <Switch id="pg-unpaired" size="sm" checked={unpaired} onChange={(on) => mock.setUnpaired(on)} />
    </Row>
  );
}

/** A new build of the page, served: the room says Reload (the notice), which loads it. */
function PageUpdateRow({ mock }: { mock: PlaygroundMock }) {
  const served = useRoomStore((state) => !!state.facts.webUpdate);
  return (
    <Row label="New version of the page" htmlFor="pg-page-update">
      <Switch id="pg-page-update" size="sm" checked={served} onChange={(on) => mock.showPageUpdate(on)} />
    </Row>
  );
}
