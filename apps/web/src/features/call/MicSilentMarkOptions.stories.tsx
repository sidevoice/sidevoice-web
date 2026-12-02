import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { CallToolbar } from "./CallToolbar";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import type { MicSilentMark } from "../../lib/mic-silent-mark";
import { CallbarScope, type Callbar } from "../../lib/callbar";
import "./call-view.css";

/* The open decision on how the microphone's button is marked while the microphone gives no sound though the person has not
 * muted it (another app holds it). The room says it in the warning Alert at the top of its notices, with Choose microphone and
 * a × (decided, operator 2026-12-02); the button marks it too, and today that is a thick warning ring he dislikes. In every
 * option the button's tooltip and description keep the sentence (a screen reader hears it with the button's name), and the
 * button works as ever.
 *
 *   Today · thick warning ring — a 2px ring in the warning's ink round the button.
 *   A · no mark — nothing on the button: the notice at the top says it.
 *   B · small amber corner dot — a 10px dot at the button's top end corner, its centre on the rim, in the status colours' amber
 *     (mostaza) with the warning's ink as its edge (a StatusDot's "attention"), parted from the button by a ring of the tray.
 *   C · amber icon, no ring — the microphone's icon in the warning's ink.
 *   D · dimmed mic + warning glyph — the icon in the disabled ink and a 14px warning glyph at its foot, the icon cut away under
 *     it; dimmed, not disabled.
 *   E · thin 1.5px amber edge — a 1.5px edge in the warning's ink on the button's own rim, inside it, instead of the ring.
 * The dot and the glyph come in with a small pop (at once under reduced motion, or "Still" in the toolbar).
 *
 * Each frame below holds one option (`data-sv-mic-mark` on the frame) in one of the call bar's options (`data-sv-callbar`), the
 * dock first, whatever the toolbar says; the toolbar's "Mic silent mark" puts one option on the rest of the catalogue (the
 * app's switch: lib/mic-silent-mark.ts, `mic-silent-mark` under `sidevoice.variants`; the rules: call-view.css "the silent
 * microphone's mark"). The floating card keeps today's ring under every option (it has no notices to say the rest). The
 * frames share one document: what the page finds by id is the first frame's. */

interface Mark { mark: MicSilentMark; name: string; note: string }
const MARKS: Mark[] = [
  { mark: "ring", name: "Today · thick warning ring", note: "no scope · a 2px ring in the warning's ink round the button" },
  { mark: "none", name: "A · no mark", note: "data-sv-mic-mark=\"none\" · nothing on the button: the notice at the top says it" },
  { mark: "dot", name: "B · small amber corner dot", note: "data-sv-mic-mark=\"dot\" · 10px mustard dot, warning-ink edge, at the top end corner on the rim, a ring of the tray round it" },
  { mark: "tint", name: "C · amber icon, no ring", note: "data-sv-mic-mark=\"tint\" · the microphone's icon in the warning's ink" },
  { mark: "dim", name: "D · dimmed mic + warning glyph", note: "data-sv-mic-mark=\"dim\" · the icon in the disabled ink, a 14px warning glyph at its foot (the icon cut away under it); still works" },
  { mark: "edge", name: "E · thin 1.5px amber edge", note: "data-sv-mic-mark=\"edge\" · a 1.5px edge in the warning's ink on the button's own rim, inside it" },
];
interface Bar { bar: Callbar; name: string }
// The dock first: the call bar option the operator looks at most.
const BARS: Bar[] = [
  { bar: "dock", name: "Call bar: dock" },
  { bar: "current", name: "Call bar: today" },
  { bar: "pill", name: "Call bar: pill" },
  { bar: "stage", name: "Call bar: stage's foot" },
];

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const voice = (microphone: "muted" | "live") => ({ listening: "listening", recognising: 0, playback: "idle", microphone });
/** The call bar alone, in the call; the microphone silent unless `live`. */
const barFacts = (microphone: "muted" | "live") => ({ machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true, voiceState: voice(microphone) });
const SILENT_BAR = barFacts("muted");
const LIVE_BAR = barFacts("live");
/** The whole room in the call, the microphone silent: the notice at the top, the mark on the button. */
const ROOM_FACTS = { ...BASE_FACTS, micEnabled: true, voiceState: voice("muted") };

/** The desktop app with the microphone allowed: the room's microphone notices are drawn the same whatever the browser showing
 *  the catalogue allows (so "listening only" never takes the silent notice's place). */
const microphoneApp = () => ({ ...desktopApp(), microphone: { state: async () => "granted", request: async () => "granted" } });

/** The scopes of one frame: a call bar option and a mark option; today's of either is no attribute. The bar's look is the
 *  frame's for what the bar draws by it too (the dock's devices trigger follows the toolbar's "Dock devices": lib/dock-devices.ts). */
function Scope({ bar, mark, children, label }: { bar: Callbar; mark: MicSilentMark; children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} data-sv-callbar={bar === "current" ? undefined : bar} data-sv-mic-mark={mark === "ring" ? undefined : mark}>
      <CallbarScope look={bar}>{children}</CallbarScope>
    </section>
  );
}

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{title}</h3>{note && <p className="catalogue-label">{note}</p>}</>;
}

/** The bar under a tile's foot, as the room lays them (the stage option needs the tile its foot is part of). */
function BarOnStage({ facts = SILENT_BAR, height = 200 }: { facts?: Record<string, unknown>; height?: number }) {
  return (
    <SeededRoom facts={facts}>
      <div className="call-column" style={{ height }}>
        <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
        <CallToolbar />
      </div>
    </SeededRoom>
  );
}

/** Every mark option in one call bar option's room, stacked: a room is laid out for the story's whole viewport (its media
 *  queries read the window), so its frames never stand side by side. */
function Rooms({ bar, height }: { bar: Bar; height: number }) {
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 28 }}>
        {MARKS.map((mark) => (
          <Scope key={mark.mark} bar={bar.bar} mark={mark.mark} label={`${mark.name}, ${bar.name}`}>
            <Caption title={`${mark.name} · ${bar.name}`} note={mark.note} />
            <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>
              <RoomPage facts={ROOM_FACTS} height={height} />
            </div>
          </Scope>
        ))}
      </div>
    </AppHost>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Mic silent mark options",
  component: App,
  tags: ["!autodocs"],
  // The call bar's option and the mark's are each frame's own: the page's root keeps today's of both (the toolbar's step aside).
  parameters: { layout: "padded", callbarFrames: true, micMarkFrames: true },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The call bar alone, the microphone silent: one column per call bar option (the dock first), one row per mark option, under
 *  a first row with the microphone giving sound, to compare against. Rest on the microphone for its tooltip: the sentence. */
export const Bars: Story = {
  name: "Every call bar",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${BARS.length}, minmax(520px, 1fr))`, gap: "12px 20px", overflowX: "auto" }}>
      {BARS.map((bar) => <div key={bar.bar} style={{ gridRow: 1 }}><Caption title={bar.name} /></div>)}
      {BARS.map((bar) => (
        <Scope key={`live-${bar.bar}`} bar={bar.bar} mark="ring">
          <p className="catalogue-label">Giving sound (not silent), for reference</p>
          <BarOnStage facts={LIVE_BAR} />
        </Scope>
      ))}
      {MARKS.flatMap((mark) => BARS.map((bar) => (
        <Scope key={`${mark.mark}-${bar.bar}`} bar={bar.bar} mark={mark.mark}>
          <p className="catalogue-label">{mark.name}</p>
          <BarOnStage />
        </Scope>
      )))}
    </div>
  ),
};

/** The dock's bar twice its size, one row per mark option, to see the marks themselves: the dot on the rim, the glyph's cut,
 *  the edge's width. (Zoomed in the catalogue only; the rows above are the real size.) */
export const CloseUp: Story = {
  name: "Close-up ×2 · dock",
  render: () => (
    <div style={{ display: "grid", gap: 16 }}>
      {MARKS.map((mark) => (
        <Scope key={mark.mark} bar="dock" mark={mark.mark} label={mark.name}>
          <Caption title={mark.name} note={mark.note} />
          <div style={{ width: 560, zoom: 2 }}><BarOnStage height={110} /></div>
        </Scope>
      ))}
    </div>
  ),
};

/** A desktop in the call, the microphone silent, the dock: the whole room, the notice at the top, each mark option. */
export const DesktopDock: Story = { name: "Desktop · dock", render: () => <Rooms bar={BARS[0]} height={720} /> };
/** The same in today's call bar. */
export const DesktopToday: Story = { name: "Desktop · today's bar", render: () => <Rooms bar={BARS[1]} height={720} /> };
/** The same in the pill. */
export const DesktopPill: Story = { name: "Desktop · pill", render: () => <Rooms bar={BARS[2]} height={720} /> };
/** The same on the stage's foot. */
export const DesktopStage: Story = { name: "Desktop · stage's foot", render: () => <Rooms bar={BARS[3]} height={720} /> };

/** A phone in the call, the microphone silent, the dock: the tray takes the screen's width (its buttons down to 40px; the dot
 *  and the glyph keep their size), each mark option. */
export const PhoneDock: Story = { name: "Phone · dock", globals: PHONE, render: () => <Rooms bar={BARS[0]} height={760} /> };
/** The same in today's call bar. */
export const PhoneToday: Story = { name: "Phone · today's bar", globals: PHONE, render: () => <Rooms bar={BARS[1]} height={760} /> };
/** The same in the pill. */
export const PhonePill: Story = { name: "Phone · pill", globals: PHONE, render: () => <Rooms bar={BARS[2]} height={760} /> };
/** The same on the stage's foot. */
export const PhoneStage: Story = { name: "Phone · stage's foot", globals: PHONE, render: () => <Rooms bar={BARS[3]} height={760} /> };
