import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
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
 * swaps them at once, as it does now. Press Mute, Captions and the call in the "Press them" story to watch it (the bars here
 * have no runtime: the call and the microphone are toggled by the story itself). Reduced motion: a 120ms fade; "Still" in the
 * toolbar: no blur, no turn. The floating card keeps today's bar under every option (its own composition). The frames share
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

/** The bars to press: Mute and the call toggle here (the story stands in for the runtime), Captions as in the app, so the
 *  icons' crossfade and the call's turn can be watched in each option (today swaps them at once). */
export const Press: Story = {
  name: "Press them",
  render: () => <Pressable />,
};

function Pressable() {
  // One room per frame, each in the call; the story answers the runtime's two toggles on all of them, so the four bars change
  // together and can be compared mid-move.
  const [stores] = useState(() => OPTIONS.map(() => { const store = createRoomStore(); store.patch(IN_CALL as never); return store; }));
  const [layout] = useState(() => createCallLayoutStore(null));
  useEffect(() => {
    const before = window.sidevoiceActions;
    const toggleMic = () => { for (const store of stores) store.patch({ micEnabled: !store.facts.micEnabled } as never); };
    const toggleCall = async () => { for (const store of stores) store.patch((store.facts.ws ? { ws: null, sessionId: null } : { ws: {}, sessionId: "s1" }) as never); };
    window.sidevoiceActions = { ...before, toggleMic, toggleCall } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  }, [stores]);
  return (
    <CallLayoutContext.Provider value={layout}>
      <div style={{ display: "grid", gap: 20 }}>
        {OPTIONS.map((option, index) => (
          <Frame key={option.look} option={option}>
            <RoomStoreContext.Provider value={stores[index]}>
              <div className="call-column" style={{ height: 230 }}>
                <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
                <CallToolbar />
              </div>
            </RoomStoreContext.Provider>
          </Frame>
        ))}
      </div>
    </CallLayoutContext.Provider>
  );
}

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
