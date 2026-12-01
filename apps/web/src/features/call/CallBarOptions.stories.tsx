import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Switch } from "@sidevoice/ui/primitives";
import { PlayIcon } from "@sidevoice/ui/icons";
import { CallToolbar } from "./CallToolbar";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { SeededRoom, type SeededLayout } from "../../journeys/catalogue-kit";
import type { Callbar } from "../../lib/callbar";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../../state/call-layout";
import "./call-view.css";

/* The open call-bar decision (V7, operator 2026-12-01: the call's controls, better integrated). Today the bar is a white pill
 * tray holding sunken grey discs (the microphone's pair, captions, skip, ⋮) beside the call's green or red stadium, the
 * transcript's button a lone white disc at the right end: three levels of surface inside one tray and ⋮ among the call's own.
 * Each option draws the same controls, with the same ids, labels, tooltips, shortcuts and states, in one look; every frame
 * below is in that option's scope (`data-sv-callbar` on the frame; the rules: features/call/call-view.css "the call bar's
 * options"; the app's switch: lib/callbar.ts, `callbar` under `sidevoice.variants`; the toolbar's "Call bar" puts one option on
 * every bar of the catalogue instead, and steps aside on this page).
 *
 *   Today — no scope: what the bar draws now.
 *   Dock · one raised dock — the tray as the one raised surface (a hairline edge, the bar's lift) and every button flat on it:
 *     the microphone's pair in a quiet well, captions and skip, a hairline, the call (the one filled control), a hairline, ⋮;
 *     everything 4px apart, every button the bar's round 48px, hover and press in the neutral wash.
 *   Pill · minimal floating pill — the same flat buttons hugging each other in a 4px hairline ring and a soft shadow: no wells,
 *     no hairlines, the call round as the rest. The smallest the bar gets.
 *   Stage · the stage card's foot — the bar is the bottom band of the stage's card: the tile's edge, corner and lift carry on
 *     round it (whatever the room's composition, lib/shell.ts, draws the tile with), a hairline between the scene and the
 *     controls; the buttons flat on it, the join's line inside it.
 *
 * In every option the microphone, the captions and the call trade their icons by a crossfade the eye follows (IconSwap), the
 * call's handset turning 30° as it goes (clockwise to hang up, back to call); muting crossfades the pair's well to red. Today
 * swaps them at once, as it does now. "Press them" (first) has a bar per option to press — Mute, Leave / Join, Skip (after "A
 * reply starts"), Captions — with "Slow motion ×5" to follow each move; the story stands in for the runtime. Reduced motion:
 * every change at once; "Still" in the toolbar: no blur, no turn. The floating card keeps today's bar under every option (its own composition). The frames share
 * one document, so what the page finds by id is the first frame's; the captions are the catalogue's, not the product's. */

interface Option { look: Callbar; name: string; note: string }
const OPTIONS: Option[] = [
  { look: "current", name: "Today", note: "no scope · white pill tray, sunken grey discs, the call a green / red stadium, ⋮ in the tray" },
  { look: "dock", name: "Dock · one raised dock", note: "data-sv-callbar=\"dock\" · one raised tray, flat buttons, mic pair in a well, hairlines around the call, 4px apart" },
  { look: "pill", name: "Pill · minimal floating pill", note: "data-sv-callbar=\"pill\" · 4px hairline ring + soft shadow, flat buttons, no wells, the call round" },
  { look: "stage", name: "Stage · the stage card's foot", note: "data-sv-callbar=\"stage\" · the bar is the stage card's bottom band: the tile's edge, corner and lift" },
];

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
  { name: "Microphone silent", facts: { ...IN_CALL, voiceState: { microphone: "muted" } } },
  { name: "Getting the call back", facts: { ...IN_CALL, reconnecting: true, reconnectShown: true } },
  { name: "No conversation chosen", facts: { ...IN_CALL, roomBinding: null } },
];

/** The bar under a tile's foot, as the room lays them (the call's column: the stage over the bar), with no creature on it:
 *  the stage option needs the tile its foot is part of. */
function BarOnStage({ facts, level, height = 230 }: { facts: Record<string, unknown>; level?: number; height?: number }) {
  return (
    <SeededRoom facts={facts}>
      <div className="call-column" style={{ height, ...(level === undefined ? {} : { "--mic-level": level }) } as CSSProperties}>
        <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
        <CallToolbar />
      </div>
    </SeededRoom>
  );
}

function Frame({ option, children }: { option: Option; children: ReactNode }) {
  return (
    <section data-sv-callbar={option.look} aria-label={option.name}>
      <h3 className="catalogue-label" style={{ fontSize: 13 }}>{option.name}</h3>
      <p className="catalogue-label">{option.note}</p>
      {children}
    </section>
  );
}

/** Each option, a frame of its own (its scope), stacked: a room is laid out for the story's whole viewport (its media queries
 *  read the window), so its frames never stand side by side. */
function Options({ height, draw }: { height: number; draw: () => ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 28 }}>
      {OPTIONS.map((option) => (
        <Frame key={option.look} option={option}>
          <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>{draw()}</div>
        </Frame>
      ))}
    </div>
  );
}

const room = (facts: Record<string, unknown>, layout?: SeededLayout) => (height: number) => () => <RoomPage facts={facts} layout={layout} height={height} />;

/** The whole room's facts (in the call: BASE_FACTS) with the call's own changed: the agent speaking, or the call being joined. */
const HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const SPEAKING = { ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [HISTORY[0], { ...HISTORY[1], audio: "playing" }] };
const JOINING = { ...BASE_FACTS, ws: null, sessionId: null, connecting: true, joinStep: "voice", joinProgress: 42 };

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const COMPACT = { viewport: { value: "tablet", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Call bar options",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded", callbarFrames: true },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The bars to press, one room per option, all in the call: Mute, the call (leave and join again) and Skip act as the runtime
 *  would, the story standing in for it (Skip needs a reply sounding: "A reply starts" sounds one in every bar that is in the
 *  call); Captions acts as in the app, this device's choice, so every bar follows it. A press acts on its own bar, or on all
 *  four with "All four together", to compare them mid-move. "Slow motion ×5" stretches every transition of the bars five
 *  times over (not where the device asks for reduced motion: there everything is at once). Today swaps its icons at once. */
export const Press: Story = {
  name: "Press them",
  render: () => <Pressable />,
};

/** Every transition of the bars five times longer, for the eye to follow: the icons' crossfade (opacity, blur, scale, and the
 *  call's turn), the buttons' colours and press, the microphone's well. Catalogue only. */
const SLOW_MOTION = `@media (prefers-reduced-motion: no-preference) {
  .callbar-slow .ui-swap-face { transition-duration: 800ms, 800ms, 800ms, 1100ms !important; }
  .callbar-slow :is(.call-button, .mic-control, .audio-devices-toggle, .transcript-entry) { transition-duration: 600ms !important; }
}`;

function Pressable() {
  const [stores] = useState(() => OPTIONS.map(() => { const store = createRoomStore(); store.patch(IN_CALL as never); return store; }));
  const [layout] = useState(() => createCallLayoutStore(null));
  const [slow, setSlow] = useState(false);
  const [together, setTogether] = useState(false);
  // The bar last pressed (a press reaches its frame before its button), and whether a press moves all four.
  const pressed = useRef(0);
  const all = useRef(false);
  useEffect(() => {
    const before = window.sidevoiceActions;
    const bars = () => (all.current ? stores : [stores[pressed.current]]);
    const toggleMic = () => { for (const store of bars()) store.patch({ micEnabled: !store.facts.micEnabled } as never); };
    const toggleCall = async () => {
      for (const store of bars()) store.patch((store.facts.ws ? { ws: null, sessionId: null, botLive: false } : { ws: {}, sessionId: "s1" }) as never);
    };
    const skipReply = () => { for (const store of bars()) store.patch({ botLive: false } as never); };
    window.sidevoiceActions = { ...before, toggleMic, toggleCall, skipReply } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  }, [stores]);
  const replyStarts = () => { for (const store of stores) if (store.facts.ws) store.patch({ botLive: true } as never); };
  return (
    <CallLayoutContext.Provider value={layout}>
      <style>{SLOW_MOTION}</style>
      <div className="catalogue-row" style={{ marginBottom: 20 }}>
        <Switch checked={slow} onChange={setSlow} aria-labelledby="callbar-slow" />
        <span id="callbar-slow" className="catalogue-label" style={{ margin: 0 }}>Slow motion ×5</span>
        <Switch checked={together} onChange={(next) => { all.current = next; setTogether(next); }} aria-labelledby="callbar-together" />
        <span id="callbar-together" className="catalogue-label" style={{ margin: 0 }}>All four together</span>
        <Button variant="tonal" size="sm" onClick={replyStarts}><PlayIcon />A reply starts</Button>
      </div>
      <div className={slow ? "callbar-slow" : undefined} style={{ display: "grid", gap: 20 }}>
        {OPTIONS.map((option, index) => (
          <div key={option.look} onClickCapture={() => { pressed.current = index; }} onKeyDownCapture={() => { pressed.current = index; }}>
            <Frame option={option}>
              <RoomStoreContext.Provider value={stores[index]}>
                <div className="call-column" style={{ height: 230 }}>
                  <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
                  <CallToolbar />
                </div>
              </RoomStoreContext.Provider>
            </Frame>
          </div>
        ))}
      </div>
    </CallLayoutContext.Provider>
  );
}

/** Every moment of a call in every option: the bar under a tile's foot, one column per option, one row per moment. */
export const States: Story = {
  name: "Every state",
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${OPTIONS.length}, minmax(560px, 1fr))`, gap: "12px 20px", overflowX: "auto" }}>
      {OPTIONS.map((option) => <div key={option.look} data-sv-callbar={option.look} style={{ gridRow: 1 }}>
        <h3 className="catalogue-label" style={{ fontSize: 13 }}>{option.name}</h3>
        <p className="catalogue-label">{option.note}</p>
      </div>)}
      {MOMENTS.flatMap((moment, row) => OPTIONS.map((option) => (
        <div key={`${moment.name}-${option.look}`} data-sv-callbar={option.look} style={{ gridRow: row + 2 }}>
          <p className="catalogue-label">{moment.name}</p>
          <BarOnStage facts={moment.facts} level={moment.level} />
        </div>
      )))}
    </div>
  ),
};

/** A desktop in a call: the whole room, the bar under the stage. */
export const Desktop: Story = { name: "Desktop · in the call", render: () => <Options height={720} draw={room(BASE_FACTS)(720)} /> };

/** The agent speaking: the stage's speaking ring (cut at the foot in Stage, the foot under it), Skip live. */
export const Speaking: Story = { name: "Desktop · agent speaking", render: () => <Options height={720} draw={room(SPEAKING)(720)} /> };

/** Muted: the microphone's pair in today's red, whatever the option. */
export const Muted: Story = { name: "Desktop · muted", render: () => <Options height={720} draw={room({ ...BASE_FACTS, micEnabled: false })(720)} /> };

/** Joining: the join's line over the tray (inside the foot in Stage), its dot blinking. */
export const Joining: Story = { name: "Desktop · joining", render: () => <Options height={720} draw={room(JOINING)(720)} /> };

/** The transcript docked at the call's right: the bar's middle column narrower, the transcript's button pressed. */
export const DesktopTranscript: Story = { name: "Desktop · transcript open", render: () => <Options height={720} draw={room(BASE_FACTS, { transcriptOpen: true })(720)} /> };

/** A compact desktop window (560–899px): a desktop's bar, the transcript's button at its right end. */
export const Compact: Story = { name: "Compact window", globals: COMPACT, render: () => <Options height={760} draw={room(BASE_FACTS)(760)} /> };

/** A phone in a call: the tray takes the screen's width (its buttons share it, down to 40px), the transcript's button on the
 *  tile's corner. */
export const Phone: Story = { globals: PHONE, render: () => <Options height={760} draw={room(BASE_FACTS)(760)} /> };

/** A phone, muted, a reply sounding. */
export const PhoneMuted: Story = { name: "Phone · muted, a reply sounding", globals: PHONE, render: () => <Options height={760} draw={room({ ...SPEAKING, micEnabled: false })(760)} /> };
