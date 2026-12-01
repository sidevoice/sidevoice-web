import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { TranscriptPanel } from "./TranscriptPanel";
import { CallToolbar } from "../call/CallToolbar";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, SeededRoom, type SeededLayout } from "../../journeys/catalogue-kit";
import { WORKING_SHOWN_AFTER_MS } from "../../state/room-session-state.js";
import "../call/call-view.css";

/* The transcript: the whole conversation behind the call bar's button, docked at the call's right on a desktop (a card 320px
 * wide, 12px off its edges), a sheet from the bottom over the dimmed call on a phone. Its head says "Transcript" and its ×;
 * the messages run in groups by who speaks, with their times, their delivery marks and a replay on the agent's; the live rows
 * (the agent working, your turn heard and transcribed) come last, and the text box is always under them. Each story is the
 * real panel on a room seeded the way the journeys' storyboard seeds it (a device paired with the NUC, in a call on
 * "sidevoice-web"), with the layout store of the catalogue's own holding it open. Sending and replaying ask the runtime,
 * which is not here. */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const at = (day: number, hour: number, minute: number) => Date.UTC(2026, 10, day, hour, minute);
const said = (seq: number, role: "user" | "assistant", text: string, time: number, extra: Record<string, unknown> = {}) =>
  ({ segment: `l-${seq}`, thread: THREAD, role, text, name: role === "assistant" ? "sidevoice-web" : "", time, session: "s1", seq, ...(role === "assistant" ? { audio: "played" } : {}), ...extra });

/** A conversation of two days: yesterday's short exchange, then this morning's long one, replies of every length. */
const LONG_HISTORY = [
  said(1, "user", "Can you look at why the settings dialog takes a second to open on my phone?", at(29, 18, 4)),
  said(2, "assistant", "It renders every section on open. I'll measure it first and come back with numbers.", at(29, 18, 5)),
  said(3, "user", "Thanks. Leave it for tomorrow.", at(29, 18, 6)),
  said(4, "user", "Morning. What did you find about the settings dialog?", at(30, 9, 2)),
  said(5, "assistant", "Opening it costs about 900 ms on a mid-range phone. Two thirds of that is the room behind it restyling while the dialog animates. Hiding the room while Settings is open brings it under 300 ms.", at(30, 9, 3)),
  said(6, "user", "Do it.", at(30, 9, 3)),
  said(7, "assistant", "Done: the room is content-visibility hidden while Settings is open, and the creatures pause. The suite passes.", at(30, 9, 11)),
  said(8, "user", "And the scroll position when I come back?", at(30, 9, 12)),
  said(9, "assistant", "Kept: nothing in the room resizes, so the transcript is where you left it.", at(30, 9, 12)),
  said(10, "user", "Great. Can you also check the transcript on a narrow window? The close button looked cut.", at(30, 9, 14)),
  said(11, "assistant", "It was: the head did not let the title shrink. The title now ellipsizes and the × keeps its 32 px. I added a test that draws the head at 320 px.", at(30, 9, 19)),
  said(12, "user", "Ship it, and write the release note.", at(30, 9, 20)),
  said(13, "assistant", "Release note drafted under Unreleased: “Settings open faster on phones; the transcript's head fits narrow windows.” Shall I open the pull request?", at(30, 9, 24)),
];

/** The agent busy on the person's turn for longer than Working waits before it shows. */
const WORKING = { harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS };

/** The panel docked as a desktop docks it: at the call's right, the call's height. */
function Docked({ facts, layout = { transcriptOpen: true }, children }: { facts: Record<string, unknown>; layout?: SeededLayout; children?: ReactNode }) {
  return <SeededRoom facts={facts} layout={layout}>
    <main className="call-layout" style={{ display: "flex", height: 640, maxWidth: 760, border: "1px solid var(--sv-border)", borderRadius: 12 }}>
      <div className="call-column" style={{ justifyContent: "flex-end" }}>{children}</div>
      <TranscriptPanel />
    </main>
  </SeededRoom>;
}

const meta = {
  title: "Product/Conversation/TranscriptPanel",
  component: TranscriptPanel,
  parameters: { layout: "padded", catalogue: { width: 380 } },
} satisfies Meta<typeof TranscriptPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open on a call's conversation: your question, the agent's reply with its time, replay and delivery mark. */
export const Open: Story = { render: () => <Docked facts={BASE_FACTS} /> };

/** Closed: the docked column is gone and the call takes the width; the call bar's transcript button at its right end opens
 *  it, and closes it again (press it here). */
export const Closed: Story = {
  parameters: { catalogue: { width: 760 } },
  render: () => <Docked facts={BASE_FACTS} layout={{ transcriptOpen: false }}><CallToolbar /></Docked>,
};

/** A long conversation over two days: the day's label between them, groups by who speaks, opened on the latest message. */
export const LongTranscript: Story = { render: () => <Docked facts={{ ...BASE_FACTS, history: LONG_HISTORY }} /> };

/** Nothing said yet in this conversation: only the text box. */
export const Empty: Story = { render: () => <Docked facts={{ ...BASE_FACTS, history: [] }} /> };

/** The agent working on your turn: its row last, the conversations' purple dot blinking, "Working…". */
export const Working: Story = { render: () => <Docked facts={{ ...BASE_FACTS, ...WORKING }} /> };

/** You speaking: your turn as a pill with the microphone and its bars as they are heard, and the × that takes it back. */
export const YouSpeaking: Story = {
  render: () => <Docked facts={{ ...BASE_FACTS, userLive: true, userTurn: { id: "u", segment: "u", thread: THREAD }, pendingPhase: "listening" }} />,
};

/** Your turn being transcribed: the same pill, its bars blinking, no word yet. */
export const Transcribing: Story = {
  render: () => <Docked facts={{ ...BASE_FACTS, userLive: false, userTurn: { id: "u", segment: "u", thread: THREAD }, pendingPhase: "transcribing" }} />,
};

/** The agent's reply being said: its words lit as the voice reaches them. */
export const AgentSpeaking: Story = {
  render: () => <Docked facts={{ ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 },
    history: [BASE_HISTORY[0], { ...BASE_HISTORY[1], audio: "playing" }] }} />,
};

/** Replies not heard whole: one cut off part-way (what was heard, then the rest), one not played at all (folded, its first
 *  line), and one saved while this device was away. */
export const NotHeard: Story = {
  render: () => <Docked facts={{ ...BASE_FACTS, history: [...BASE_HISTORY,
    { segment: "turn-partial", thread: THREAD, role: "assistant", text: "I found the failing setting and fixed it.", name: "sidevoice-web", time: Date.now() - 3_000, session: "s1", seq: 3, audio: "interrupted", hearing: "partial", heard_chars: 20, replayable: true },
    { segment: "turn-not-heard", thread: THREAD, role: "assistant", text: "The next result arrived with the agents muted.", name: "sidevoice-web", time: Date.now() - 2_000, session: "s1", seq: 4, audio: "text_only", audio_reason: "agents_muted", hearing: "not_heard", replayable: true },
    { segment: "turn-disconnected", thread: THREAD, role: "assistant", text: "The result arrived while your call was away.", name: "sidevoice-web", time: Date.now() - 1_000, session: "s1", seq: 5, audio: "text_only", audio_reason: "disconnected", hearing: "not_heard", globally_heard: false, replayable: true },
  ] }} />,
};

/** Out of the call (not joined): a browser outside the room reads no transcript, so only the text box shows, and no working
 *  row. */
export const OutOfTheCall: Story = {
  render: () => <Docked facts={{ ...BASE_FACTS, ...WORKING, ws: null, sessionId: null }} />,
};

/** A phone: a sheet from the bottom, 76% of the screen, over the dimmed call; dragged down by its grabber or its title. */
export const PhoneSheet: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <Screen><SeededRoom facts={{ ...BASE_FACTS, history: LONG_HISTORY }} layout={{ transcriptOpen: true }}>
    <main className="call-layout" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="call-column" />
      <TranscriptPanel />
    </main>
  </SeededRoom></Screen>,
};
