import type { Meta, StoryObj } from "@storybook/react-vite";
import { CallStage } from "./CallStage";
import { CallToolbar } from "./CallToolbar";
import { BASE_FACTS } from "../../journeys/shots";
import { AppHost, Screen, SeededRoom } from "../../journeys/catalogue-kit";
import { WORKING_SHOWN_AFTER_MS } from "../../state/room-session-state.js";
import "./call-view.css";

/* The call's stage: the conversation's name and what it runs on above the tile (a desktop), and in the tile the
 * conversation's agent on its scene, its reply in a card under it three lines at a time, lit as the voice says it, and your
 * turn rising at the foot while you speak. With no conversation chosen, the tile asks for one. Each story is the real stage
 * on a room seeded the way the journeys' storyboard seeds it (a device paired with the NUC, in a call on "sidevoice-web"),
 * drawn in the call's column at a desktop's size. The agent's creature moves where the GPU moves it (the Motion switch
 * holds it still). Pressing what asks the runtime does nothing. */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const PEOPLE = BASE_FACTS.people as Record<string, unknown>[];
/** A reply longer than a page of the card, to see its pages follow the voice. */
const LONG_REPLY = "I went through the settings pane: every toggle saves again, and the one for automatic updates had lost its listener " +
  "in yesterday's refactor, so I put it back and added a test that flips it and reloads. The whole suite passes. Shall I open the pull request?";
/** The call's conversation with its first row changed (its reach, say). */
const callRow = (extra: Record<string, unknown>) => ({ people: [{ ...PEOPLE[0], ...extra }, ...PEOPLE.slice(1)] });

function Column({ facts, bar = false }: { facts: Record<string, unknown>; bar?: boolean }) {
  return <SeededRoom facts={facts}>
    <div className="call-column" style={{ height: 600, maxWidth: 820, border: "1px solid var(--sv-border)", borderRadius: 12, overflow: "hidden" }}>
      <CallStage />
      {bar && <CallToolbar />}
    </div>
  </SeededRoom>;
}

const meta = {
  title: "Product/Call/CallStage",
  component: CallStage,
  parameters: { layout: "padded", catalogue: { width: 760 } },
} satisfies Meta<typeof CallStage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** In the call, between turns: the agent at rest on its scene, its last reply already heard. */
export const InCall: Story = { render: () => <Column facts={BASE_FACTS} /> };

/** The stage over its call bar, as the call's column draws them: the bar centred under the tile. */
export const WithItsBar: Story = { render: () => <Column facts={BASE_FACTS} bar /> };

/** The agent speaking: its reply in the card under it, the words lit as they are said. */
export const AgentSpeaking: Story = {
  render: () => <Column facts={{ ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 },
    history: [BASE_HISTORY[0], { ...BASE_HISTORY[1], audio: "playing" }] }} />,
};

/** A long reply: three lines at a time, its pages following the voice, the end of the page before fading above. */
export const LongReply: Story = {
  render: () => <Column facts={{ ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-3", from: 160, to: 200 }, history: [...BASE_HISTORY,
    { segment: "h-3", thread: THREAD, role: "assistant", text: LONG_REPLY, name: "sidevoice-web", time: Date.now() - 5_000, session: "s1", seq: 3, audio: "playing" }] }} />,
};

/** The agent working, for longer than the 3 s Working waits before it shows. */
export const Working: Story = {
  render: () => <Column facts={{ ...BASE_FACTS, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS }} />,
};

/** You speaking: your turn rises at the tile's foot, its bars as they are heard. */
export const YouSpeaking: Story = {
  render: () => <Column facts={{ ...BASE_FACTS, userLive: true, userTurn: { id: "u", segment: "u", thread: THREAD }, pendingPhase: "listening" }} />,
};

/** Your turn being transcribed: the same five bars blink, no word. */
export const Transcribing: Story = {
  render: () => <Column facts={{ ...BASE_FACTS, userLive: false, userTurn: { id: "u", segment: "u", thread: THREAD }, pendingPhase: "transcribing" }} />,
};

/** The conversation can't receive (its agent holding what it is sent): the agent at rest, the state said in words. */
export const CantReceive: Story = { render: () => <Column facts={{ ...BASE_FACTS, ...callRow({ reach: { state: "holding" } }) }} /> };

/** The room cannot reach the agent: the wanted poster in its place. */
export const Unreachable: Story = { render: () => <Column facts={{ ...BASE_FACTS, ...callRow({ available: false, reach: { state: "offline" } }) }} /> };

/** In the room with no conversation on the stage: the tile asks to choose one. */
export const NoConversation: Story = { render: () => <Column facts={{ ...BASE_FACTS, roomBinding: null }} /> };

/** Not in the call yet: the conversation chosen, the stage waiting for the join. */
export const NotJoined: Story = { render: () => <Column facts={{ ...BASE_FACTS, ws: null, sessionId: null }} /> };

const noop = () => undefined;
const later = () => Promise.resolve(undefined);
/** A desktop app whose updater has its next version downloaded and ready. */
const UPDATE_READY = { updater: { status: async () => ({ state: "ready", version: "0.36.0" }), settings: async () => ({ mode: "automatic" }), setMode: async (mode: string) => ({ mode }),
  subscribe: () => noop, check: async () => ({ state: "ready", version: "0.36.0" }), download: later, cancel: later, restart: later } };

/** In the desktop app, its update downloaded: the notice hanging under the conversation's title over the tile's top edge,
 *  Restart, and its ×. */
export const UpdateReady: Story = { render: () => <AppHost members={UPDATE_READY}><Column facts={BASE_FACTS} /></AppHost> };

/** A phone: no title above the tile (the header has the conversations), the transcript's button in the tile's corner. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <Screen><SeededRoom facts={BASE_FACTS}><div className="call-column" style={{ height: "100%" }}><CallStage /><CallToolbar /></div></SeededRoom></Screen>,
};
