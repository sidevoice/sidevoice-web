import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button, Card, CopyButton, FIELD_ERROR_LOOKS, Group, IconButton, Row, Segmented, Select, Switch, TooltipProvider, type FieldErrorLook } from "@sidevoice/ui/primitives";
import { CloseIcon, DeveloperIcon, RefreshIcon } from "@sidevoice/ui/icons";
import { setThemePreference, usePageTheme } from "../lib/theme";
import { MOTION_KEY, startMotion } from "../lib/motion";
import { SHELLS, type Shell } from "../lib/shell";
import { CALLBARS, type Callbar } from "../lib/callbar";
import { MIC_SILENT_MARKS, type MicSilentMark } from "../lib/mic-silent-mark";
import { DOCK_DEVICES, type DockDevices } from "../lib/dock-devices";
import { UNPAIRED_LOOKS, type UnpairedLook } from "../lib/unpaired-look";
import { VARIANTS_KEY, onVariantsChange, variantValue } from "../lib/variants";
import { useRoomStore, RoomStoreContext } from "../state/room-store";
import { sampleCode, type AppUpdateState, type HostKind, type PairingCodeLife, type PlaygroundMock } from "./mock-room";

/* The playground's own switches, floating at the screen's right edge: whose page it is (the desktop app's or a
 * browser's), the theme, motion, the open design decisions the catalogue's toolbar switches too (field errors, the room's
 * composition, the call bar, a silent microphone's mark, the dock's devices trigger, a device paired with nothing), and what the mock can make happen (an app
 * update, a new build of the page, a pairing code to paste, the first-run setup). Words in English: a developer's tool, not the product (as the journeys' storyboard).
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

const CALLBAR_LABELS: Record<Callbar, string> = { current: "Today (tray of sunken buttons)", dock: "Dock · one raised dock, grouped", pill: "Pill · minimal floating pill", stage: "Stage · the stage card's foot",
  "dock-square": "Squarer · dock, 8px corners, straight ends", tiles: "Squarer · labelled tiles (icon over word)", segmented: "Squarer · one segmented bar",
  outline: "Squarer · outlined squares, no tray (lightest)", block: "Squarer · solid ink bar, wide Leave (boldest)" };
const SHELL_LABELS: Record<Shell, string> = { current: "Today (cut-and-paste panels)", canvas: "Canvas · inset cards", panes: "Panes · edge to edge", float: "Float · the stage raised",
  "float-tinted": "Float + tinted canvas", "float-glow": "Float + stage glow", "float-depth": "Float + depth (sunken sides)",
  "float-depth-classic-transcript": "Float + depth, transcript as today", "float-depth-tinted": "Float + depth + tinted canvas",
  "float-depth-glow": "Float + depth + soft stage glow", "float-depth-stage": "Float + depth + stage call bar" };
const MIC_MARK_LABELS: Record<MicSilentMark, string> = { ring: "Today · thick warning ring", none: "A · no mark (the notice says it)", dot: "B · small amber corner dot",
  tint: "C · amber icon, no ring", dim: "D · dimmed mic + warning glyph", edge: "E · thin 1.5px amber edge" };
const DOCK_DEVICES_LABELS: Record<DockDevices, string> = { current: "Today · 44px button (level + chevron)", caret: "A · small caret before the mic (split)",
  badge: "B · caret badge on the mic", "caret-end": "C · small caret after the mic (split)", menu: "D · in the ⋮ menu" };
const UPDATE_LABELS: Record<AppUpdateState, string> = { idle: "None", available: "Available", downloading: "Downloading", ready: "Ready to restart", failed: "Download failed" };

export function DevPanel({ mock, setup }: { mock: PlaygroundMock; setup: boolean }) {
  const [prefs, setPrefs] = useState(readPrefs);
  const change = (next: Partial<PlaygroundPrefs>) => setPrefs((was) => ({ ...was, ...next }));
  const fieldError = useVariantValue("field-error-look", FIELD_ERROR_LOOKS);
  const shell = useVariantValue("shell", SHELLS);
  const callbar = useVariantValue("callbar", CALLBARS);
  const micMark = useVariantValue("mic-silent-mark", MIC_SILENT_MARKS);
  const dockDevices = useVariantValue("dock-devices", DOCK_DEVICES);
  const unpaired = useVariantValue("unpaired-look", UNPAIRED_LOOKS);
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
            <Row label="Field errors" description="Seen where a field refuses what was typed: a provider key with “bad” in it (with Details), or anything but a code in Pair a machine (without)." block>
              <Segmented<FieldErrorLook> label="Field errors" size="sm" value={fieldError} onChange={(value) => setVariants({ "field-error-look": value })}
                items={[{ value: "text", label: "A · text" }, { value: "alert", label: "B · inline Alert" }, { value: "hybrid", label: "C · hybrid" }]} />
            </Row>
            <Row label="Room composition" htmlFor="pg-shell" description="How the conversations, the stage and the transcript meet: open and close the transcript and the rail to see them move." block>
              <Select id="pg-shell" size="sm" value={shell} onValueChange={(value) => setVariants({ shell: value })}
                options={SHELLS.map((value) => ({ value, label: SHELL_LABELS[value] }))} />
            </Row>
            <Row label="Call bar" htmlFor="pg-callbar" description="How the call's controls are drawn: join, mute and leave to watch their icons cross; try it with each room composition. On Today, a composition that brings its own bar wears it (Float + depth + stage call bar). The squarer ones square the turn pill too (speak to see it, on the stage and in the transcript)." block>
              <Select id="pg-callbar" size="sm" value={callbar} onValueChange={(value) => setVariants({ callbar: value })}
                options={CALLBARS.map((value) => ({ value, label: CALLBAR_LABELS[value] }))} />
            </Row>
            <Row label="Mic silent mark" htmlFor="pg-mic-mark" description="How the microphone's button is marked while it gives no sound (Make it happen › Microphone silent, in the call); the notice at the top says it in every option. Try it with each call bar." block>
              <Select id="pg-mic-mark" size="sm" value={micMark} onValueChange={(value) => setVariants({ "mic-silent-mark": value })}
                options={MIC_SILENT_MARKS.map((value) => ({ value, label: MIC_MARK_LABELS[value] }))} />
            </Row>
            <Row label="Dock devices" htmlFor="pg-dock-devices" description="How the dock opens the microphone and speaker choice (Call bar › Dock; every other bar keeps today's button). Without today's bars, the level is a soft disc behind the microphone's icon: speak to see it." block>
              <Select id="pg-dock-devices" size="sm" value={dockDevices} onValueChange={(value) => setVariants({ "dock-devices": value })}
                options={DOCK_DEVICES.map((value) => ({ value, label: DOCK_DEVICES_LABELS[value] }))} />
            </Row>
            <Row label="Unpaired" description="How the room says this device is paired with no machine (Make it happen › Paired with nothing, in the desktop app): the join's line (today), a notice with Pair a machine, or the stage itself." block>
              <Segmented<UnpairedLook> label="Unpaired" size="sm" value={unpaired} onChange={(value) => setVariants({ "unpaired-look": value })}
                items={[{ value: "current", label: "Today" }, { value: "alert", label: "A · notice" }, { value: "stage", label: "B · stage" }]} />
            </Row>
          </Group>
          <Group title="Make it happen">
            {mock.kind === "app" && <Row label="Desktop app update" htmlFor="pg-update" description="The room says it once ready (automatic) or as soon as found (manual, Settings › Updates), with its other notices." block>
              <Select id="pg-update" size="sm" value={update} onValueChange={(value) => mock.showAppUpdate(value as AppUpdateState)}
                options={(Object.keys(UPDATE_LABELS) as AppUpdateState[]).map((value) => ({ value, label: UPDATE_LABELS[value] }))} />
            </Row>}
            <RoomStoreContext.Provider value={mock.store}><PageUpdateRow mock={mock} /><MicSilentRow mock={mock} />{mock.kind === "app" && <UnpairedRow mock={mock} />}</RoomStoreContext.Provider>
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

/** In the call, the microphone giving no sound (another app holds it): the room's notice, and the button's mark the open decision
 *  "Mic silent mark" draws. */
function MicSilentRow({ mock }: { mock: PlaygroundMock }) {
  const silent = useRoomStore((state) => !!state.facts.ws && state.facts.voiceState?.microphone === "muted");
  const inCall = useRoomStore((state) => !!state.facts.ws);
  return (
    <Row label="Microphone silent" htmlFor="pg-mic-silent" description={inCall ? "As if another app held the microphone." : "Join the call first."} disabled={!inCall}>
      <Switch id="pg-mic-silent" size="sm" checked={silent} disabled={!inCall} onChange={(on) => mock.setMicSilent(on)} />
    </Row>
  );
}

/** This device paired with nothing, this computer's service still there: what the open decision "Unpaired" says. */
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
