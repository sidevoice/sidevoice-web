import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { PopoverSurface } from "@sidevoice/ui/primitives";
import { CallToolbar } from "./CallToolbar";
import { DeviceChoices } from "./AudioDevices";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import { MicSilentLookScope, type MicSilentLook } from "../../lib/mic-silent-look";
import type { Callbar } from "../../lib/callbar";
import { translator } from "../../i18n/translator";
import "./call-view.css";

/* The open silent-microphone decision (V10, operator 2026-12-01: he dislikes the warning Alert at the top). The microphone is on
 * and not muted, but gives no sound (another app holds it): today the room says so in a warning Alert at the top of its notices,
 * with Choose microphone (Settings › Call, its picker focused) and a ×, and the microphone's button wears a warning ring.
 *
 *   A · notice at the top (today) — the Alert, the ring.
 *   B · mark on the microphone — no Alert. The ring stays and a dot sits at the microphone's top corner, in the same warning
 *     colour, parted by a ring of the surface; the microphone's tooltip and description carry the sentence (as today's); the
 *     devices' button beside it shows its chevron (as while muted) and is named Choose microphone, described by the sentence;
 *     its panel opens with the sentence, a quiet warning line, over the microphone's picker, which an opening by click, key or
 *     tap focuses. A screen reader hears the sentence once, as it starts (a polite region in the room's notices).
 *
 * Each frame below holds one option (MicSilentLookScope), and one of the call bar's options (V7, `data-sv-callbar` on the frame),
 * whatever the toolbar says; the toolbar's "Mic silent" puts one option on the rest of the catalogue (the app's switch:
 * lib/mic-silent-look.ts, `mic-silent-look` under `sidevoice.variants`). The frames share one document: what the page finds by
 * id is the first frame's. The floating card keeps today's ring under both (it has no notices). */

interface Look { look: MicSilentLook; name: string; note: string }
const LOOKS: Look[] = [
  { look: "alert", name: "A · notice at the top (today)", note: "warning Alert in the room's notices, Choose microphone + ×; the button's warning ring" },
  { look: "button", name: "B · mark on the microphone", note: "no Alert: ring + corner dot; chevron named Choose microphone, its panel says why over the focused picker" },
];
interface Bar { look: Callbar; name: string }
const BARS: Bar[] = [
  { look: "current", name: "Call bar: today" },
  { look: "dock", name: "Call bar: dock" },
  { look: "pill", name: "Call bar: pill" },
  { look: "stage", name: "Call bar: stage's foot" },
];

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const SILENT_VOICE = { listening: "listening", recognising: 0, playback: "idle", microphone: "muted" };
const DEVICES = {
  inputs: [{ id: "default", label: "MacBook Pro Microphone" }, { id: "usb", label: "USB microphone" }],
  outputs: [{ id: "default", label: "MacBook Pro Speakers" }], input: null, output: null, outputSelectable: true,
};
/** The call bar alone, in the call, the microphone silent. */
const BAR_FACTS = { machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true, voiceState: SILENT_VOICE, audioDevices: DEVICES };
/** The whole room in the call, the microphone silent. */
const ROOM_FACTS = { ...BASE_FACTS, micEnabled: true, voiceState: SILENT_VOICE, audioDevices: DEVICES };

/** The desktop app with the microphone allowed: the room's microphone notices are drawn the same whatever the browser showing
 *  the catalogue allows (so "listening only" never takes the silent notice's place). */
const microphoneApp = () => ({ ...desktopApp(), microphone: { state: async () => "granted", request: async () => "granted" } });

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{title}</h3>{note && <p className="catalogue-label">{note}</p>}</>;
}

/** The bar under a tile's foot, as the room lays them (the stage option needs the tile its foot is part of). */
function BarOnStage() {
  return (
    <SeededRoom facts={BAR_FACTS}>
      <div className="call-column" style={{ height: 230 }}>
        <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
        <CallToolbar />
      </div>
    </SeededRoom>
  );
}

/** A frame per option of each call bar: a room is laid out for the story's whole viewport (its media queries read the window),
 *  so rooms are stacked, A over B for each call bar. */
function Rooms({ height }: { height: number }) {
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 28 }}>
        {BARS.flatMap((bar) => LOOKS.map((look) => (
          <section key={bar.look + look.look} data-sv-callbar={bar.look} aria-label={`${look.name}, ${bar.name}`}>
            <Caption title={`${look.name} · ${bar.name}`} note={look.note} />
            <MicSilentLookScope look={look.look}>
              <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>
                <RoomPage facts={ROOM_FACTS} height={height} />
              </div>
            </MicSilentLookScope>
          </section>
        )))}
      </div>
    </AppHost>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Mic silent options",
  component: App,
  tags: ["!autodocs"],
  // The call bar's option is each frame's own: the page's root keeps today's bar (the toolbar's steps aside here).
  parameters: { layout: "padded", callbarFrames: true },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The call bar alone, the microphone silent: one row per call bar option (V7), A and B side by side. In B, rest on the chevron
 *  (or Tab to it and press Enter) to open the devices' panel: the sentence over the microphone's picker, focused. */
export const Bars: Story = {
  name: "Every call bar",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(560px, 1fr))", gap: "12px 20px", overflowX: "auto" }}>
      {LOOKS.map((look) => <div key={look.look}><Caption title={look.name} note={look.note} /></div>)}
      {BARS.flatMap((bar) => LOOKS.map((look) => (
        <div key={bar.look + look.look} data-sv-callbar={bar.look}>
          <p className="catalogue-label">{bar.name}</p>
          <MicSilentLookScope look={look.look}><BarOnStage /></MicSilentLookScope>
        </div>
      )))}
    </div>
  ),
};

/** The devices' panel while the microphone is silent: B leads with why, a quiet warning line, over the microphone's picker (the
 *  first thing in it, focused when the panel is opened by click, key or tap); A's panel is today's. Drawn in place (the popover's
 *  surface), not floating. */
export const Panel: Story = {
  name: "The devices' panel",
  render: () => {
    const t = translator();
    const panel = (look: Look): ReactNode => (
      <div key={look.look} style={{ width: 300 }}>
        <Caption title={look.name} />
        <SeededRoom facts={BAR_FACTS}>
          <MicSilentLookScope look={look.look}>
            <PopoverSurface label={t("devices.toggle")} className="audio-devices"><DeviceChoices /></PopoverSurface>
          </MicSilentLookScope>
        </SeededRoom>
      </div>
    );
    return <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "start" }}>{LOOKS.map(panel)}</div>;
  },
};

/** A desktop in the call, the microphone silent: the whole room, A over B, for each call bar. */
export const Desktop: Story = { name: "Desktop · in the room", render: () => <Rooms height={720} /> };

/** A phone in the call, the microphone silent: the whole room, A over B, for each call bar. B's mark is all the screen shows; the
 *  chevron opens the panel that says why (a tap on the microphone mutes it, as ever). */
export const Phone: Story = { name: "Phone · in the room", globals: PHONE, render: () => <Rooms height={760} /> };
