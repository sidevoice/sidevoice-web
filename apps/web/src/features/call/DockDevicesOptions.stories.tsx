import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PopoverSurface } from "@sidevoice/ui/primitives";
import { CallToolbar } from "./CallToolbar";
import { DeviceChoices } from "./AudioDevices";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import { CallbarScope } from "../../lib/callbar";
import { DockDevicesScope, type DockDevices } from "../../lib/dock-devices";
import type { MicSilentMark } from "../../lib/mic-silent-mark";
import { translator } from "../../i18n/translator";
import "./call-view.css";

/* The open decision on the dock's devices trigger (operator 2026-12-02: he likes the dock call bar, but the button at the
 * microphone's left that opens the microphone and speaker choice feels too big). Today it is 44px wide and, at rest, shows the
 * microphone's level as five 3px bars, which read as a "⋯" button; the chevron takes their place on hover, on focus, open and
 * muted. Every frame below is the dock (`data-sv-callbar="dock"` and its Scope) holding one option (lib/dock-devices.ts; the
 * rules: call-view.css "the dock's devices trigger"); the toolbar's "Dock devices" puts one option on the rest of the catalogue
 * (on the dock: the other bars keep today's), and steps aside on this page.
 *
 *   Today · 44px button — the level's bars at rest, the chevron on hover, focus, open or muted.
 *   A · small caret before the mic — a split button: a 24px caret (28px on touch) joined at the microphone's start, the bar's
 *     height, a hairline between the two; the chevron always shown.
 *   B · caret badge on the mic — a 16px disc on the microphone's lower start corner, just inside its rim (so it stays inside the
 *     dock's padding), with a 24px (28px on touch) round hit area of its own reaching out from it over the tray's padding rather
 *     than over the microphone: one control to the eye, two stops and two names.
 *   C · small caret after the mic — A's caret at the microphone's end; its stop after the microphone's, as it is seen.
 *   D · in the ⋮ menu — no trigger by the microphone: ⋮ (More) starts with "Microphone and speaker", which opens the same
 *     panel beside ⋮ (focus in it; back to ⋮ when it closes).
 * Without today's bars, the options show the level in the microphone's own button: a disc of the accent behind its icon that
 * grows and brightens with the voice (none while muted or silent; under reduced motion it only brightens). In every option the
 * button keeps its name (Microphone and speaker), the panel its choices, and the ways to open it (a rest of the pointer, a click,
 * Enter, Space, ArrowUp); the silent microphone's mark is the toolbar's "Mic silent mark" (its own grid: "Silent marks").
 *
 * "Panel open" draws the panel still (the catalogue's popover surface, where it opens; one open popover closes the next), the
 * trigger in its open look; "⋮ open" shows the menu each option leaves (D's has its first item). The frames share one document:
 * what the page finds by id is the first frame's. */

interface Option { look: DockDevices; name: string; note: string }
const OPTIONS: Option[] = [
  { look: "current", name: "Today · 44px button", note: "no option · 44px at the microphone's start: the level's five bars at rest (they read as ⋯), the chevron on hover / focus / open / muted" },
  { look: "caret", name: "A · small caret before the mic", note: "split button · 24px caret (28px touch), full height, hairline to the mic, chevron always; the level a disc behind the mic's icon" },
  { look: "badge", name: "B · caret badge on the mic", note: "16px disc just inside the mic's lower start rim, its own 24px (28px touch) round hit area reaching outward, stop and name; the level a disc" },
  { look: "caret-end", name: "C · small caret after the mic", note: "A at the mic's end; its stop after the mic's; the silent mark kept on the mic; the level a disc" },
  { look: "menu", name: "D · in the ⋮ menu", note: "no trigger: ⋮ › Microphone and speaker opens the same panel beside ⋮; the mic alone in its well; the level a disc" },
];

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const DEVICES = { inputs: [{ id: "mic-a", label: "MacBook Pro Microphone" }, { id: "mic-b", label: "Jabra Evolve2 65" }],
  outputs: [{ id: "out-a", label: "MacBook Pro Speakers" }, { id: "out-b", label: "Jabra Evolve2 65" }], input: "mic-b", output: null, outputSelectable: true };
const voice = (microphone: "muted" | "live") => ({ listening: "listening", recognising: 0, playback: "idle", microphone });
const IN_CALL = { machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true, voiceState: voice("live"), audioDevices: DEVICES };

/** One moment of the bar: its facts, the microphone's level (the runtime writes it on the pill; here it is set on the frame), and
 *  what is drawn open. */
interface Moment { name: string; facts: Record<string, unknown>; level?: number; open?: "panel" | "menu" }
const SPEAKING: Moment = { name: "Mic on · you speaking (the level, 72%)", facts: IN_CALL, level: 0.72 };
const SILENT: Moment = { name: "Mic silent (the toolbar's Mic silent mark)", facts: { ...IN_CALL, voiceState: voice("muted") } };
const MOMENTS: Moment[] = [
  SPEAKING,
  { name: "Mic on · quiet (level 0)", facts: IN_CALL },
  { name: "Muted", facts: { ...IN_CALL, micEnabled: false } },
  SILENT,
  { name: "Panel open (drawn still, where it opens)", facts: IN_CALL, open: "panel" },
  { name: "⋮ open", facts: IN_CALL, open: "menu" },
];

/** The dock holding `look`, for the CSS (`data-sv-callbar`) and for what the bar draws (the Scopes); `mark`: the silent
 *  microphone's mark this frame shows, else the toolbar's. */
function Frame({ look, mark, label, children }: { look: DockDevices; mark?: MicSilentMark; label?: string; children: ReactNode }) {
  return (
    <section aria-label={label} data-sv-callbar="dock" data-sv-mic-mark={mark === undefined || mark === "ring" ? undefined : mark}>
      <CallbarScope look="dock"><DockDevicesScope look={look}>{children}</DockDevicesScope></CallbarScope>
    </section>
  );
}

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{title}</h3>{note && <p className="catalogue-label">{note}</p>}</>;
}

/** What the moment draws open, in its frame: the panel still, over the microphone's pill (or ⋮, where ⋮ holds it), the trigger in
 *  its open look; or ⋮'s menu open. The catalogue sets the open looks on the page as the product would (one open popover closes
 *  the next, so the panel is the popover's still surface, placed where Radix places it: its start on the pill's, 16px above). */
function OpenLooks({ look, open, children }: { look: DockDevices; open?: Moment["open"]; children: ReactNode }) {
  const t = translator();
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const frame = box.current;
    if (!frame || !open) return;
    if (open === "menu") { const menu = frame.querySelector<HTMLDetailsElement>("#call-menu"); if (menu) menu.open = true; return; }
    frame.querySelector(".audio-devices-toggle")?.setAttribute("aria-expanded", "true");
    const beside = frame.querySelector(look === "menu" ? "#call-menu" : "#mic-control");
    if (!beside) return;
    const outer = frame.getBoundingClientRect(), at = beside.getBoundingClientRect();
    const bottom = outer.bottom - at.top + (look === "menu" ? 8 : 16);
    setPlace(look === "menu" ? { position: "absolute", bottom, right: outer.right - at.right } : { position: "absolute", bottom, left: at.left - outer.left });
  }, [look, open]);
  return (
    <div ref={box} style={{ position: "relative" }}>
      {children}
      {open === "panel" && place && <div style={{ ...place, zIndex: 30 }}><PopoverSurface label={t("devices.toggle")} className="audio-devices"><DeviceChoices /></PopoverSurface></div>}
    </div>
  );
}

/** The bar under a tile's foot, as the room lays it (the call's column: the stage over the bar), with no creature on it. */
function Bar({ moment, look, height = 200 }: { moment: Moment; look: DockDevices; height?: number }) {
  const tall = moment.open ? Math.max(height, 340) : height;
  return (
    <SeededRoom facts={moment.facts}>
      <OpenLooks look={look} open={moment.open}>
        <div className="call-column" style={{ height: tall, ...(moment.level === undefined ? {} : { "--mic-level": moment.level }) } as CSSProperties}>
          <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
          <CallToolbar />
        </div>
      </OpenLooks>
    </SeededRoom>
  );
}

/** The desktop app with the microphone allowed: the room's microphone notices are drawn the same whatever the browser showing
 *  the catalogue allows. */
const microphoneApp = () => ({ ...desktopApp(), microphone: { state: async () => "granted", request: async () => "granted" } });

/** Every option in a whole room, stacked: a room is laid out for the story's whole viewport (its media queries read the window), so
 *  its frames never stand side by side. */
function Rooms({ facts, height, level }: { facts: Record<string, unknown>; height: number; level?: number }) {
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 28 }}>
        {OPTIONS.map((option) => (
          <Frame key={option.look} look={option.look} label={option.name}>
            <Caption title={option.name} note={option.note} />
            <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden", ...(level === undefined ? {} : { "--mic-level": level }) } as CSSProperties}>
              <RoomPage facts={facts} height={height} />
            </div>
          </Frame>
        ))}
      </div>
    </AppHost>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };
const ROOM = { ...BASE_FACTS, micEnabled: true, voiceState: voice("live"), audioDevices: DEVICES };
const ROOM_SILENT = { ...ROOM, voiceState: voice("muted") };

const meta = {
  title: "Product/Call/Dock devices options",
  component: App,
  tags: ["!autodocs"],
  // Each frame holds the dock and its own option: the page's root keeps today's bar and today's trigger (the toolbar's step aside).
  parameters: { layout: "padded", callbarFrames: true, dockDevicesFrames: true },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The dock alone: one column per option, one row per moment — speaking (the level), quiet, muted, silent, the panel open and
 *  ⋮ open. Rest on a trigger to open its panel; Tab through a bar to hear each stop. */
export const SideBySide: Story = {
  name: "Side by side",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${OPTIONS.length}, minmax(460px, 1fr))`, gap: "12px 20px", overflowX: "auto" }}>
      {OPTIONS.map((option) => <div key={option.look} style={{ gridRow: 1 }}><Caption title={option.name} note={option.note} /></div>)}
      {MOMENTS.flatMap((moment) => OPTIONS.map((option) => (
        <Frame key={`${moment.name}-${option.look}`} look={option.look} label={`${option.name}, ${moment.name}`}>
          <p className="catalogue-label">{moment.name}</p>
          <Bar moment={moment} look={option.look} />
        </Frame>
      )))}
    </div>
  ),
};

/** The dock twice its size, each option speaking and silent, to see the trigger itself: the caret's width and hairline, the
 *  badge on the rim, the level's disc. (Zoomed in the catalogue only; the other stories are the real size.) */
export const CloseUp: Story = {
  name: "Close-up ×2",
  render: () => (
    <div style={{ display: "grid", gap: 16 }}>
      {OPTIONS.map((option) => (
        <Frame key={option.look} look={option.look} label={option.name}>
          <Caption title={option.name} note={option.note} />
          <div style={{ display: "flex", gap: 24 }}>
            <div style={{ width: 520, zoom: 2 }}><Bar moment={SPEAKING} look={option.look} height={110} /></div>
            <div style={{ width: 520, zoom: 2 }}><Bar moment={SILENT} look={option.look} height={110} /></div>
          </div>
        </Frame>
      ))}
    </div>
  ),
};

const MARKS: { mark: MicSilentMark; name: string }[] = [
  { mark: "ring", name: "Today · thick warning ring" },
  { mark: "none", name: "A · no mark" },
  { mark: "dot", name: "B · small amber corner dot" },
  { mark: "tint", name: "C · amber icon, no ring" },
  { mark: "dim", name: "D · dimmed mic + warning glyph" },
  { mark: "edge", name: "E · thin 1.5px amber edge" },
];

/** The silent microphone's mark (its own open decision, lib/mic-silent-mark.ts) on each option: one row per mark, one column per
 *  option, the microphone silent. The dot keeps to the microphone's top end corner, the glyph to its icon's foot, whichever side the
 *  caret is on; the badge stays clear of both. */
export const SilentMarks: Story = {
  name: "Silent marks × options",
  parameters: { micMarkFrames: true },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${OPTIONS.length}, minmax(460px, 1fr))`, gap: "12px 20px", overflowX: "auto" }}>
      {OPTIONS.map((option) => <div key={option.look} style={{ gridRow: 1 }}><Caption title={option.name} /></div>)}
      {MARKS.flatMap((mark) => OPTIONS.map((option) => (
        <Frame key={`${mark.mark}-${option.look}`} look={option.look} mark={mark.mark} label={`${option.name}, ${mark.name}`}>
          <p className="catalogue-label">{mark.name}</p>
          <Bar moment={SILENT} look={option.look} height={130} />
        </Frame>
      )))}
    </div>
  ),
};

/** A desktop in the call, the dock, you speaking: the whole room, each option. */
export const Desktop: Story = { name: "Desktop · in the call", render: () => <Rooms facts={ROOM} height={720} level={0.72} /> };
/** The same with the microphone silent: the notice at the top, the toolbar's mark on the microphone. */
export const DesktopSilent: Story = { name: "Desktop · mic silent", render: () => <Rooms facts={ROOM_SILENT} height={720} /> };
/** A phone in the call, the dock, you speaking: the tray takes the screen's width (its buttons down to 40px; the caret and the
 *  badge their touch sizes where the pointer is coarse), each option. */
export const Phone: Story = { name: "Phone · in the call", globals: PHONE, render: () => <Rooms facts={ROOM} height={760} level={0.72} /> };
/** The same with the microphone silent. */
export const PhoneSilent: Story = { name: "Phone · mic silent", globals: PHONE, render: () => <Rooms facts={ROOM_SILENT} height={760} /> };
