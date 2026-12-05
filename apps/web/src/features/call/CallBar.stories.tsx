import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties } from "react";
import { Button, Switch } from "@sidevoice/ui/primitives";
import { PlayRecordingIcon } from "@sidevoice/ui/icons";
import { CallToolbar } from "./CallToolbar";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { SeededRoom, type SeededLayout } from "../../journeys/catalogue-kit";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../../state/call-layout";
import "./call-view.css";
import "./stage-voice.css";

/* The room's call bar: the dock (decided, operator 2026-12-02, out of V7's options; the others and their switch are gone). One
 * raised tray, its edge a hairline, every button flat on it, 4px apart: the microphone's group (the devices' caret, the level's
 * meter and the microphone: decided, operator 2026-12-03) in a quiet well, captions and skip, a hairline, the call (the one filled
 * control: join green, leave red), a hairline, ⋮; the transcript's button at the right end, raised the same way. Every other button
 * is the bar's round 48px (the touch
 * size where the pointer is coarse; on a phone the buttons share the screen's width, down to 40px). Hover and press lay the
 * theme's neutral wash on the button alone; ⋮ open is in the accent. The rules: features/call/call-view.css "the room's call bar:
 * the dock".
 *
 * The microphone, the captions and the call trade their icons by a crossfade the eye follows (IconSwap), the call's handset
 * turning 30° as it goes (clockwise to hang up, back to call); muting crossfades the pair's well to red. "Press them" (first) has
 * the bar to press — Mute, Leave / Join, Skip (after "A reply starts"), Captions — with "Slow motion ×5" to follow each move; the
 * story stands in for the runtime. Reduced motion: every change at once; "Still" in the toolbar: no blur, no turn. The silent
 * microphone's mark: Product/Call/Mic silent mark; the microphone's group live, its meter moving: Product/Call/Dock · live. The
 * desktop app's floating card keeps its own bar
 * (Product/Call/CallCard). */

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const PAIRED = { machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" } };
const IN_CALL = { ...PAIRED, ws: {}, sessionId: "s1" };

/** One moment of a call: its facts, and the microphone's level (the runtime writes it on the bar; here it is set on the frame). */
interface Moment { name: string; facts: Record<string, unknown>; level?: number }
const MOMENTS: Moment[] = [
  { name: "Not in the call", facts: PAIRED },
  { name: "Joining", facts: { ...PAIRED, connecting: true, joinStep: "voice", joinProgress: 42 } },
  { name: "In the call", facts: IN_CALL },
  { name: "You speaking (the level)", facts: IN_CALL, level: 0.72 },
  { name: "A reply sounding (Skip live)", facts: { ...IN_CALL, botLive: true } },
  { name: "Muted", facts: { ...IN_CALL, micEnabled: false } },
  { name: "Held to talk while muted", facts: { ...IN_CALL, micEnabled: false, holding: true } },
  { name: "Microphone silent (its mark)", facts: { ...IN_CALL, voiceState: { microphone: "muted" } } },
  { name: "Getting the call back", facts: { ...IN_CALL, reconnecting: true, reconnectShown: true } },
  { name: "No conversation chosen", facts: { ...IN_CALL, roomBinding: null } },
];

/** The bar under a tile's foot, as the room lays them (the call's column: the stage over the bar), with no creature on it. */
function BarOnStage({ facts, level, height = 200 }: { facts: Record<string, unknown>; level?: number; height?: number }) {
  return (
    <SeededRoom facts={facts}>
      <div className="call-column" style={{ height, ...(level === undefined ? {} : { "--mic-level": level }) } as CSSProperties}>
        <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
        <CallToolbar />
      </div>
    </SeededRoom>
  );
}

/** A whole room, `height` tall. */
const room = (facts: Record<string, unknown>, layout?: SeededLayout, height = 720) => () => (
  <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}><RoomPage facts={facts} layout={layout} height={height} /></div>
);

/** The whole room's facts (in the call: BASE_FACTS) with the call's own changed: the agent speaking, or the call being joined. */
const HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const SPEAKING = { ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [HISTORY[0], { ...HISTORY[1], audio: "playing" }] };
const JOINING = { ...BASE_FACTS, ws: null, sessionId: null, connecting: true, joinStep: "voice", joinProgress: 42 };

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const COMPACT = { viewport: { value: "tablet", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Call bar",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The bar to press, in the call: Mute, the call (leave and join again) and Skip act as the runtime would, the story standing in
 *  for it (Skip needs a reply sounding: "A reply starts" sounds one while the bar is in the call); Captions acts as in the app,
 *  this device's choice. "Slow motion ×5" stretches every transition of the bar five times over (not where the device asks for
 *  reduced motion: there everything is at once). */
export const Press: Story = {
  name: "Press them",
  render: () => <Pressable />,
};

/** Every transition of the bar five times longer, for the eye to follow: the icons' crossfade (opacity, blur, scale, and the
 *  call's turn), the buttons' colours and press, the microphone's well. Catalogue only. */
const SLOW_MOTION = `@media (prefers-reduced-motion: no-preference) {
  .callbar-slow .ui-swap-face { transition-duration: 800ms, 800ms, 800ms, 1100ms !important; }
  .callbar-slow :is(.call-button, .mic-control, .audio-devices-toggle, .transcript-entry) { transition-duration: 600ms !important; }
}`;

function Pressable() {
  const [store] = useState(() => { const store = createRoomStore(); store.patch(IN_CALL as never); return store; });
  const [layout] = useState(() => createCallLayoutStore(null));
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const before = window.sidevoiceActions;
    const toggleMic = () => { store.patch({ micEnabled: !store.facts.micEnabled } as never); };
    const toggleCall = async () => { store.patch((store.facts.ws ? { ws: null, sessionId: null, botLive: false } : { ws: {}, sessionId: "s1" }) as never); };
    const skipReply = () => { store.patch({ botLive: false } as never); };
    window.sidevoiceActions = { ...before, toggleMic, toggleCall, skipReply } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  }, [store]);
  const replyStarts = () => { if (store.facts.ws) store.patch({ botLive: true } as never); };
  return (
    <CallLayoutContext.Provider value={layout}>
      <style>{SLOW_MOTION}</style>
      <div className="catalogue-row" style={{ marginBottom: 20 }}>
        <Switch checked={slow} onChange={setSlow} aria-labelledby="callbar-slow" />
        <span id="callbar-slow" className="catalogue-label" style={{ margin: 0 }}>Slow motion ×5</span>
        <Button variant="tonal" size="sm" onClick={replyStarts}><PlayRecordingIcon />A reply starts</Button>
      </div>
      <div className={slow ? "callbar-slow" : undefined} style={{ maxWidth: 760 }}>
        <RoomStoreContext.Provider value={store}>
          <div className="call-column" style={{ height: 230 }}>
            <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
            <CallToolbar />
          </div>
        </RoomStoreContext.Provider>
      </div>
    </CallLayoutContext.Provider>
  );
}

/** Every moment of a call: the bar under a tile's foot, one frame per moment. The frames share one document, so what the page
 *  finds by id is the first frame's. */
export const States: Story = {
  name: "Every state",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(560px, 1fr))", gap: "12px 20px" }}>
      {MOMENTS.map((moment) => (
        <section key={moment.name} aria-label={moment.name}>
          <p className="catalogue-label">{moment.name}</p>
          <BarOnStage facts={moment.facts} level={moment.level} />
        </section>
      ))}
    </div>
  ),
};

/** A desktop in a call: the whole room, the bar under the stage. */
export const Desktop: Story = { name: "Desktop · in the call", render: room(BASE_FACTS) };

/** The agent speaking: the stage's speaking ring, Skip live. */
export const Speaking: Story = { name: "Desktop · agent speaking", render: room(SPEAKING) };

/** Muted: the microphone's pair in the muted red. */
export const Muted: Story = { name: "Desktop · muted", render: room({ ...BASE_FACTS, micEnabled: false }) };

/** Joining: the join's line over the tray, its dot blinking. */
export const Joining: Story = { name: "Desktop · joining", render: room(JOINING) };

/** The transcript docked at the call's right: the bar's middle column narrower, the transcript's button pressed. */
export const DesktopTranscript: Story = { name: "Desktop · transcript open", render: room(BASE_FACTS, { transcriptOpen: true }) };

/** A compact desktop window (560–899px): a desktop's bar, the transcript's button at its right end. */
export const Compact: Story = { name: "Compact window", globals: COMPACT, render: room(BASE_FACTS, undefined, 760) };

/** A phone in a call: the tray takes the screen's width (its buttons share it, down to 40px; the hairlines take no margin), the
 *  transcript's button on the tile's corner. */
export const Phone: Story = { globals: PHONE, render: room(BASE_FACTS, undefined, 760) };

/** A phone, muted, a reply sounding. */
export const PhoneMuted: Story = { name: "Phone · muted, a reply sounding", globals: PHONE, render: room({ ...SPEAKING, micEnabled: false }, undefined, 760) };
