import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { App } from "./App";
import { BASE_FACTS } from "../journeys/shots";
import { RoomPage } from "../journeys/room-page";
import type { SeededLayout } from "../journeys/catalogue-kit";
import type { Callbar } from "../lib/callbar";
import type { Shell } from "../lib/shell";
import { WORKING_SHOWN_AFTER_MS } from "../state/room-session-state.js";

/* The open room-composition decision (V3, operator 2026-12-01): today the conversations, the stage and the transcript read
 * as panels cut out and pasted side by side — three grounds (the column's lilac, the page's white, the transcript's warm
 * white), three gutters (0, 16, 12), three corners (none, 24, 22), three edges (a hairline, a border, a shadow) and two
 * timings (the rail's 260ms, the transcript's 280ms with its own fade). Each option makes them one layout; every frame
 * below is the real room (Product/Room/RoomShell's page) in that option's scope, `data-sv-shell` on the frame (the tokens:
 * styles/app.css "The room's composition"; the app's switch: lib/shell.ts, `shell` under `sidevoice.variants`; the
 * toolbar's "Shell" puts one option on every room story instead).
 *
 *   Today — no scope: what the room draws now.
 *   Canvas · inset cards — one tinted canvas, every column a card on it: one 12px gutter around and between them, the same
 *     corner (26px: a row's 14px + the column's 12px, so what the column holds is concentric with it), the same hairline and
 *     first level of elevation; the call bar's tray sits on the canvas, its bottom on the cards'.
 *   Panes · edge to edge — nothing raised, no gutter, no corner: the side columns one ground meeting the page at hairlines,
 *     the stage full bleed between them (its speaking ring drawn inside); the desktop-app look.
 *   Float · the stage raised — the side columns are the canvas itself (no edge), the stage alone floats over it as the one
 *     raised card, with one 12px gutter round it; the tray floats under it, its bottom on the Settings button's.
 *
 * Float's refinements (V3b, operator 2026-12-01: he likes Float "but something is missing"), each Float and one idea more, so
 * the row under Float shows that idea alone (they combine, once chosen, as unions of their tokens):
 *   Float + tinted canvas — the canvas a faint vertical wash of the palette, lit from above: 4% of the berenjena accent at the
 *     top, 6% of the mustard at the foot, on the side columns, the docked transcript and the ground round the stage as one.
 *   Float + stage glow — the stage card deeper: a layered lift, a brighter inner top edge with a sheen, and a halo in the colour
 *     of what the agent does (T40's state colours: listening green, speaking blue, working violet; none at rest), bleeding a
 *     little onto the canvas and running on under the docked transcript; see "the agent's states" and "with the stage call bar".
 *   Float + depth — three planes: the side columns sunk a hair behind a hairline on their inner edge, the canvas round the
 *     stage, the stage raised; its corner 36px and its gutter 20px (the call bar's and the notices' with it). A phone sinks
 *     its header instead.
 *
 * In every option the transcript opens and closes as the conversations fold (260ms, --sv-ease): its column grows while its
 * words fade in last, and they fade out first as it closes; the panel itself never fades. Opening it under 1200px folds the
 * conversations into their rail in the same gesture. The three columns' heads share one band. Overlays (the compact window's
 * list and transcript, a phone's sheets) stay raised over their scrim. Each frame is live: the transcript's button, the
 * rail's toggle and the list open and close, so the motion can be watched (held still or under reduced motion, it jumps).
 * (The frames share one document: what the room finds by id or class — the phone's header under its list, the button
 * focus returns to — is the first frame's, so open the phone's list or follow focus in Product/Room/RoomShell instead.)
 * Light first; "Light + dark" shows both. The captions are the catalogue's, not the product's. */

interface Option { shell: Shell; name: string; note: string }
const OPTIONS: Option[] = [
  { shell: "current", name: "Today", note: "no scope · lilac column + hairline, stage on the white page, warm transcript card (22px, 12px off)" },
  { shell: "canvas", name: "Canvas · inset cards", note: "data-sv-shell=\"canvas\" · --sv-bg-sunken canvas, white cards, 12px gutter, 26px corners, hairline + level 1" },
  { shell: "panes", name: "Panes · edge to edge", note: "data-sv-shell=\"panes\" · lilac side panes, white page, hairlines, stage full bleed, nothing raised" },
  { shell: "float", name: "Float · the stage raised", note: "data-sv-shell=\"float\" · lilac canvas is the side columns, the stage the one raised card (hairline + level 2)" },
  { shell: "float-tinted", name: "Float + tinted canvas", note: "data-sv-shell=\"float-tinted\" · Float, its canvas a vertical wash: 4% berenjena at the top, 6% mustard at the foot" },
  { shell: "float-glow", name: "Float + stage glow", note: "data-sv-shell=\"float-glow\" · Float, the stage deeper (layered lift, brighter rim) with a halo in the agent's state colour" },
  { shell: "float-depth", name: "Float + depth", note: "data-sv-shell=\"float-depth\" · Float, the side columns sunk behind a hairline, the stage's corner 36px and its gutter 20px" },
];
/** Float and its refinements, for the stories that look at them alone. */
const FLOATS = OPTIONS.filter(({ shell }) => shell.startsWith("float"));

const THREAD = "fp-nuc|t-web";
const HISTORY = BASE_FACTS.history as Record<string, unknown>[];
/** The agent speaking on the stage while the transcript is read (Product/Room/RoomShell › Speaking with transcript). */
const SPEAKING = { ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [HISTORY[0], { ...HISTORY[1], audio: "playing" }] };
/** The person speaking: the agent listens (the journeys' "listening" shot). */
const LISTENING = { ...BASE_FACTS, userLive: true, userTurn: { id: "u", segment: "u", thread: THREAD }, pendingPhase: "listening" };
/** The agent working, past the moment the room says so. */
const WORKING = { ...BASE_FACTS, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS };

/** Each option, a frame of its own (its scope), stacked: a screen is laid out for the story's whole viewport (the media
 *  queries read the window), so the frames never stand side by side. `callbar`: a call bar option worn in every frame. */
function Options({ height, draw, options = OPTIONS, callbar }: { height: number; draw: () => ReactNode; options?: Option[]; callbar?: Callbar }) {
  return (
    <div style={{ display: "grid", gap: 28 }}>
      {options.map(({ shell, name, note }) => (
        <section key={shell} data-sv-shell={shell} data-sv-callbar={callbar} aria-label={name}>
          <h3 className="catalogue-label" style={{ fontSize: 13 }}>{name}</h3>
          <p className="catalogue-label">{note}</p>
          <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>{draw()}</div>
        </section>
      ))}
    </div>
  );
}

/** One option, a frame per moment, stacked. */
function Moments({ shell, height, moments }: { shell: Shell; height: number; moments: { name: string; draw: () => ReactNode }[] }) {
  return (
    <div style={{ display: "grid", gap: 28 }}>
      {moments.map(({ name, draw }) => (
        <section key={name} data-sv-shell={shell} aria-label={name}>
          <h3 className="catalogue-label" style={{ fontSize: 13 }}>{name}</h3>
          <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>{draw()}</div>
        </section>
      ))}
    </div>
  );
}

const room = (layout?: SeededLayout, facts: Record<string, unknown> = BASE_FACTS) => (height: number) => () => <RoomPage facts={facts} layout={layout} height={height} />;

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const COMPACT = { viewport: { value: "tablet", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Room/Shell options",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop in a call, the transcript closed. */
export const Desktop: Story = { render: () => <Options height={720} draw={room()(720)} /> };

/** A desktop with the transcript docked at the call's right (press its × or the call bar's button to watch it go). */
export const DesktopTranscript: Story = { name: "Desktop · transcript open", render: () => <Options height={720} draw={room({ transcriptOpen: true })(720)} /> };

/** A desktop with the conversations folded into their rail (the brand row's toggle unfolds them). */
export const DesktopRail: Story = { name: "Desktop · rail", render: () => <Options height={720} draw={room({ sidebarCollapsed: true })(720)} /> };

/** The rail and the transcript together: the call between two folded columns, as a desktop under 1200px always has it. */
export const DesktopRailTranscript: Story = { name: "Desktop · rail and transcript", render: () => <Options height={720} draw={room({ sidebarCollapsed: true, transcriptOpen: true })(720)} /> };

/** The agent speaking while the transcript is read: the stage's speaking ring in each frame (inside the tile in Panes). */
export const DesktopSpeaking: Story = { name: "Desktop · agent speaking", render: () => <Options height={720} draw={room({ transcriptOpen: true }, SPEAKING)(720)} /> };

/** A compact desktop window (560–899px): the rail beside the call. */
export const Compact: Story = { name: "Compact window", globals: COMPACT, render: () => <Options height={760} draw={room()(760)} /> };

/** A compact desktop window with the transcript over the call from the right, over its scrim. */
export const CompactTranscript: Story = { name: "Compact window · transcript open", globals: COMPACT, render: () => <Options height={760} draw={room({ transcriptOpen: true })(760)} /> };

/** A compact desktop window with the whole list open over the stage, from the rail's own place. */
export const CompactList: Story = { name: "Compact window · list open", globals: COMPACT, render: () => <Options height={760} draw={room({ conversationsOpen: true })(760)} /> };

/** A phone in a call: the header, the stage, the call bar. */
export const Phone: Story = { globals: PHONE, render: () => <Options height={760} draw={room()(760)} /> };

/** A phone with the transcript's sheet up from the bottom, the agent working. */
export const PhoneTranscript: Story = {
  name: "Phone · transcript open",
  globals: PHONE,
  render: () => <Options height={760} draw={room({ transcriptOpen: true }, { ...BASE_FACTS, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS })(760)} />,
};

/** Float + stage glow through the agent's states, the transcript docked (the halo runs on under it): at rest no halo, only the
 *  deeper lift and rim; listening green, speaking blue, working violet. Each frame is live; the halo's colour fades as the state
 *  changes (the Motion toolbar's Still, or reduced motion, makes it change at once). */
export const GlowStates: Story = {
  name: "Float + stage glow · the agent's states",
  render: () => (
    <Moments shell="float-glow" height={720} moments={[
      { name: "At rest (no halo)", draw: room({ transcriptOpen: true })(720) },
      { name: "Listening (the person speaking)", draw: room({ transcriptOpen: true }, LISTENING)(720) },
      { name: "Speaking", draw: room({ transcriptOpen: true }, SPEAKING)(720) },
      { name: "Working", draw: room({ transcriptOpen: true }, WORKING)(720) },
    ]} />
  ),
};

/** Float and its refinements with the call bar as the stage card's foot (V7 "stage", the call bar's toolbar option held to today's
 *  outside the frames): the foot takes each one's corner, gutter and lift, and Float + stage glow's halo round it while the agent
 *  speaks. */
export const FloatsStageBar: Story = {
  name: "Float refinements · with the stage call bar",
  parameters: { callbarFrames: true },
  render: () => <Options height={720} options={FLOATS} callbar="stage" draw={room(undefined, SPEAKING)(720)} />,
};

/** Float and its refinements on a phone with the stage call bar, the agent speaking. */
export const FloatsStageBarPhone: Story = {
  name: "Float refinements · phone, stage call bar",
  globals: PHONE,
  parameters: { callbarFrames: true },
  render: () => <Options height={760} options={FLOATS} callbar="stage" draw={room(undefined, SPEAKING)(760)} />,
};
