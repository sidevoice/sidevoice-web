import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button, Card, CopyButton, FIELD_ERROR_LOOKS, Group, IconButton, POPOVER_LOOKS, Row, Segmented, Select, Switch, TooltipProvider, type FieldErrorLook, type PopoverLook } from "@sidevoice/ui/primitives";
import { CloseIcon, DeveloperIcon, ICON_LINES, ICON_SETS, RefreshIcon, type IconSet } from "@sidevoice/ui/icons";
import { setThemePreference, usePageTheme } from "../lib/theme";
import { MOTION_KEY, startMotion } from "../lib/motion";
import { MUSTARD_TEXTS, PALETTES, type MustardText, type Palette } from "../lib/palette";
import { SHELLS, type Shell } from "../lib/shell";
import { CALLBARS, type Callbar } from "../lib/callbar";
import { MIC_SILENT_LOOKS, type MicSilentLook } from "../lib/mic-silent-look";
import { UNPAIRED_LOOKS, type UnpairedLook } from "../lib/unpaired-look";
import { PERSON_BUBBLES, type PersonBubble } from "../lib/person-bubble";
import { VARIANTS_KEY, onVariantsChange, variantValue } from "../lib/variants";
import { useRoomStore, RoomStoreContext } from "../state/room-store";
import { sampleCode, type AppUpdateState, type HostKind, type PairingCodeLife, type PlaygroundMock } from "./mock-room";

/* The playground's own switches, floating at the screen's right edge: whose page it is (the desktop app's or a
 * browser's), the theme, motion, the open design decisions the catalogue's toolbar switches too (palette, primary,
 * tooltip colour, icon set, field errors, the room's composition, the call bar, person bubble, popover), and what the mock can make happen (an app update, a new build of the page, a pairing
 * code to paste, the first-run setup). Words in English: a developer's tool, not the product (as the journeys' storyboard).
 *
 * A modal dialog makes the rest of the page inert, so while Settings or the first-run setup is open the panel is drawn
 * inside it (still fixed to the screen's edge), and stays usable. */

/** What the panel keeps in this browser across reloads (its origin is the playground's alone). */
export interface PlaygroundPrefs {
  host: HostKind;
  primary: Primary;
  tooltip: TooltipColour;
  /** The panel open, or folded to its button. */
  open: boolean;
  /** Set once the playground has run here: the light theme is put on only the first time. */
  started: boolean;
}

const PREFS_KEY = "sidevoice.playground";
const PRIMARIES = ["brand", "ink", "white", "plum", "mustard", "petrol"] as const;
type Primary = (typeof PRIMARIES)[number];
const TOOLTIPS = ["soft", "ink", "surface", "brand"] as const;
type TooltipColour = (typeof TOOLTIPS)[number];

const phoneLike = () => !!globalThis.matchMedia?.("(pointer: coarse)").matches || (globalThis.innerWidth ?? 1024) < 700;

export function readPrefs(): PlaygroundPrefs {
  let stored: Partial<PlaygroundPrefs> = {};
  try { stored = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") ?? {}; } catch { /* the defaults */ }
  return {
    // A phone (a coarse pointer, a narrow screen) is a browser's page by default: the desktop app's is the computer's.
    host: stored.host === "browser" || stored.host === "app" ? stored.host : phoneLike() ? "browser" : "app",
    primary: PRIMARIES.includes(stored.primary as Primary) ? stored.primary as Primary : "brand",
    tooltip: TOOLTIPS.includes(stored.tooltip as TooltipColour) ? stored.tooltip as TooltipColour : "soft",
    // Open at first where there is room beside the app; a phone's width starts with its button alone.
    open: typeof stored.open === "boolean" ? stored.open : (globalThis.innerWidth ?? 0) >= 900,
    started: stored.started === true,
  };
}

export function writePrefs(prefs: PlaygroundPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* this visit only */ }
}

/** The primary and the tooltip colour on the page's root, as the catalogue's toolbar puts them (.storybook/preview.tsx):
 *  a palette option brings its own primary, so the primary steps aside while one is on. */
export function applyPrefs(root: HTMLElement, prefs: PlaygroundPrefs) {
  const palette = variantValue("palette", PALETTES);
  if (prefs.primary !== "brand" && palette === "berenjena") root.setAttribute("data-sv-primary", prefs.primary); else root.removeAttribute("data-sv-primary");
  if (prefs.tooltip !== "soft") root.setAttribute("data-sv-tooltip", prefs.tooltip); else root.removeAttribute("data-sv-tooltip");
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

const PALETTE_LABELS: Record<Palette, string> = { berenjena: "Berenjena (today)", mustard: "Mustard · primary only", "mustard-full": "Mustard · full palette", petrol: "Petrol · primary only", "petrol-full": "Petrol · full palette" };
const MUSTARD_LABELS: Record<MustardText, string> = { noche: "Noche (today)", umber: "Umber", ink: "Ink" };
const PRIMARY_LABELS: Record<Primary, string> = { brand: "A · berenjena", ink: "B · ink", white: "C · white", plum: "D · plum", mustard: "E · mustard", petrol: "F · petrol" };
const TOOLTIP_LABELS: Record<TooltipColour, string> = { soft: "A · soft lavender (today)", ink: "B · ink", surface: "C · raised white", brand: "D · berenjena" };
const ICON_SET_LABELS: Record<IconSet, string> = { current: "A · today (lucide + hand-drawn)", phosphor: "B · Phosphor", hugeicons: "C · Hugeicons", tabler: "D · Tabler" };
const CALLBAR_LABELS: Record<Callbar, string> = { current: "Today (tray of sunken buttons)", dock: "Dock · one raised dock, grouped", pill: "Pill · minimal floating pill", stage: "Stage · the stage card's foot" };
const SHELL_LABELS: Record<Shell, string> = { current: "Today (cut-and-paste panels)", canvas: "Canvas · inset cards", panes: "Panes · edge to edge", float: "Float · the stage raised" };
const UPDATE_LABELS: Record<AppUpdateState, string> = { idle: "None", available: "Available", downloading: "Downloading", ready: "Ready to restart", failed: "Download failed" };

export function DevPanel({ mock, setup }: { mock: PlaygroundMock; setup: boolean }) {
  const [prefs, setPrefs] = useState(readPrefs);
  const change = (next: Partial<PlaygroundPrefs>) => setPrefs((was) => ({ ...was, ...next }));
  const palette = useVariantValue("palette", PALETTES);
  const mustardText = useVariantValue("mustardText", MUSTARD_TEXTS);
  const icons = useVariantValue("icons", ICON_SETS);
  const iconLine = useVariantValue("icon-line", ICON_LINES);
  const fieldError = useVariantValue("field-error-look", FIELD_ERROR_LOOKS);
  const shell = useVariantValue("shell", SHELLS);
  const callbar = useVariantValue("callbar", CALLBARS);
  const micSilent = useVariantValue("mic-silent-look", MIC_SILENT_LOOKS);
  const unpaired = useVariantValue("unpaired-look", UNPAIRED_LOOKS);
  const personBubble = useVariantValue("person-bubble", PERSON_BUBBLES);
  const popover = useVariantValue("popover-look", POPOVER_LOOKS);
  // Kept, and put on the page; again when the palette changes, which brings its own primary (applyPrefs).
  useEffect(() => { writePrefs(prefs); applyPrefs(document.documentElement, prefs); }, [prefs, palette]);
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
            <Row label="Palette" htmlFor="pg-palette" block>
              <Select id="pg-palette" size="sm" value={palette} onValueChange={(value) => setVariants({ palette: value })}
                options={PALETTES.map((value) => ({ value, label: PALETTE_LABELS[value] }))} />
            </Row>
            {palette.startsWith("mustard") && <Row label="Text on mustard" htmlFor="pg-mustard" block>
              <Select id="pg-mustard" size="sm" value={mustardText} onValueChange={(value) => setVariants({ mustardText: value })}
                options={MUSTARD_TEXTS.map((value) => ({ value, label: MUSTARD_LABELS[value] }))} />
            </Row>}
            <Row label="Primary button" htmlFor="pg-primary" description={palette !== "berenjena" ? "The palette brings its own primary." : undefined} disabled={palette !== "berenjena"} block>
              <Select id="pg-primary" size="sm" value={prefs.primary} disabled={palette !== "berenjena"} onValueChange={(value) => change({ primary: value as Primary })}
                options={PRIMARIES.map((value) => ({ value, label: PRIMARY_LABELS[value] }))} />
            </Row>
            <Row label="Tooltip colour" htmlFor="pg-tooltip" block>
              <Select id="pg-tooltip" size="sm" value={prefs.tooltip} onValueChange={(value) => change({ tooltip: value as TooltipColour })}
                options={TOOLTIPS.map((value) => ({ value, label: TOOLTIP_LABELS[value] }))} />
            </Row>
            <Row label="Icon set" htmlFor="pg-icons" block>
              <Select id="pg-icons" size="sm" value={icons} onValueChange={(value) => setVariants({ icons: value })}
                options={ICON_SETS.map((value) => ({ value, label: ICON_SET_LABELS[value] }))} />
            </Row>
            {icons !== "current" && <Row label="Icon line" block>
              <Segmented label="Icon line" size="sm" value={iconLine} onChange={(value) => setVariants({ "icon-line": value })}
                items={[{ value: "set", label: "The set's own" }, { value: "room", label: "The room's (2.2)" }]} />
            </Row>}
            <Row label="Field errors" description="Seen where a field refuses what was typed: a provider key with “bad” in it, or anything but a code in Pair a machine." block>
              <Segmented<FieldErrorLook> label="Field errors" size="sm" value={fieldError} onChange={(value) => setVariants({ "field-error-look": value })}
                items={[{ value: "text", label: "A · text" }, { value: "alert", label: "B · inline Alert" }]} />
            </Row>
            <Row label="Room composition" htmlFor="pg-shell" description="How the conversations, the stage and the transcript meet: open and close the transcript and the rail to see them move." block>
              <Select id="pg-shell" size="sm" value={shell} onValueChange={(value) => setVariants({ shell: value })}
                options={SHELLS.map((value) => ({ value, label: SHELL_LABELS[value] }))} />
            </Row>
            <Row label="Call bar" htmlFor="pg-callbar" description="How the call's controls are drawn: join, mute and leave to watch their icons cross; try it with each room composition." block>
              <Select id="pg-callbar" size="sm" value={callbar} onValueChange={(value) => setVariants({ callbar: value })}
                options={CALLBARS.map((value) => ({ value, label: CALLBAR_LABELS[value] }))} />
            </Row>
            <Row label="Mic silent" description="How the room says the microphone gives no sound (Make it happen › Microphone silent, in the call): a notice at the top (today), or a mark on the microphone, its chevron leading to another one." block>
              <Segmented<MicSilentLook> label="Mic silent" size="sm" value={micSilent} onChange={(value) => setVariants({ "mic-silent-look": value })}
                items={[{ value: "alert", label: "A · notice" }, { value: "button", label: "B · on the mic" }]} />
            </Row>
            <Row label="Unpaired" description="How the room says this device is paired with no machine (Make it happen › Paired with nothing, in the desktop app): the join's line (today), a notice with Pair a machine, or the stage itself." block>
              <Segmented<UnpairedLook> label="Unpaired" size="sm" value={unpaired} onChange={(value) => setVariants({ "unpaired-look": value })}
                items={[{ value: "current", label: "Today" }, { value: "alert", label: "A · notice" }, { value: "stage", label: "B · stage" }]} />
            </Row>
            <Row label="Person bubble" description="Your messages in the transcript and what you sent on the stage: white as the agent's (today), the accent's soft fill, or the palette's person fill." block>
              <Segmented<PersonBubble> label="Person bubble" size="sm" value={personBubble} onChange={(value) => setVariants({ "person-bubble": value })}
                items={[{ value: "white", label: "A · white" }, { value: "soft", label: "B · soft" }, { value: "fill", label: "C · fill" }]} />
            </Row>
            <Row label="Popover" description="Every popover (the microphone's chevron, the call's title, New conversation): its plain raised surface (today), a 2px accent edge on top, or a faint brand wash at the top." block>
              <Segmented<PopoverLook> label="Popover" size="sm" value={popover} onChange={(value) => setVariants({ "popover-look": value })}
                items={[{ value: "plain", label: "A · plain" }, { value: "edge", label: "B · edge" }, { value: "tint", label: "C · wash" }]} />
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

/** In the call, the microphone giving no sound (another app holds it): what the open decision "Mic silent" says. */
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
