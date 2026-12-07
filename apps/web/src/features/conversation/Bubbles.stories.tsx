import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageGroup, TranscriptShown } from "./MessageGroup";
import { MessageBubble } from "./MessageBubble";
import type { RunView } from "./transcript-blocks";
import type { ChatMessage } from "../../state/room-types";
import { translator } from "../../i18n/translator";
import "./transcript.css";

/* The transcript's messages, as bubbles in runs: the agent's at the left, its creature's face over the foot of its run; the
 * person's at the right. A run is drawn as one shape on its speaker's side (every foot tucked toward them, every top after the
 * first too), each bubble a card with its edge and a soft layered shadow — the agent's white, the person's the accent's soft fill
 * (decided 2026-12-01, T40 B) — its time inside at its foot with the agent's replay or the person's delivery mark. A message that
 * arrives while the transcript is open rises into its place. These are the transcript's own runs (MessageGroup) in a column of its
 * width; the whole panel is Product/Conversation/TranscriptPanel. */

const THREAD = "fp-nuc|t-web";
const T0 = new Date(2026, 11, 1, 9, 2).getTime();
/** A message said `minutes` after the first; an agent's reply played to its end, heard, and able to be said again. */
const said = (seq: number, role: "user" | "assistant", text: string, minutes: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  segment: `b-${seq}`, thread: THREAD, role, text, name: role === "assistant" ? "sidevoice-web" : "", time: T0 + minutes * 60_000, session: "s1", seq,
  ...(role === "assistant" ? { audio: "playback_finished", hearing: "heard", replayable: true } : { delivery: "read" }), ...extra,
});
const run = (role: "user" | "assistant", messages: ChatMessage[], live: RunView["live"] = []): RunView =>
  ({ id: messages[0]?.segment ?? role, role, name: role === "assistant" ? "sidevoice-web" : "", thread: role === "assistant" ? THREAD : null, messages, live });

const LONG = "Opening it costs about 900 ms on a mid-range phone. Two thirds of that is the room behind it restyling while the dialog " +
  "animates: every conversation's card recomputes its layout, and the creatures keep drawing under the dimmed page. Hiding the room " +
  "while Settings is open brings it under 300 ms, and nothing in the room resizes, so the transcript is where you left it when you come back.";

/** The transcript's column: its panel's ground and width, the runs as its message list lays them. */
function Column({ children, width = 340 }: { children: ReactNode; width?: number }) {
  return (
    <div className="transcript" style={{ width, padding: "16px 12px 18px", border: "1px solid var(--tr-edge)", borderRadius: 22, background: "var(--tr-panel)", color: "var(--tr-ink)" }}>
      <div className="messages-content">{children}</div>
    </div>
  );
}
const Runs = ({ runs }: { runs: RunView[] }) => <>{runs.map((each, index) => <MessageGroup key={index} run={each} sig={String(index)} />)}</>;

const EXCHANGE = [
  run("user", [said(1, "user", "Can you look at why the settings dialog takes a second to open on my phone?", 0)]),
  run("assistant", [said(2, "assistant", "It renders every section on open. I'll measure it first and come back with numbers.", 1)]),
];

const meta = {
  title: "Product/Conversation/Bubbles",
  component: MessageBubble,
  tags: ["!autodocs"],
  parameters: { layout: "padded", catalogue: { width: 380 } },
  args: { message: EXCHANGE[0].messages[0], position: "only" },
} satisfies Meta<typeof MessageBubble>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The agent's and the person's: the person's at the right with its delivery mark, the agent's at the left with its replay, its
 *  face over the foot of its run, each run's foot tucked toward its speaker. */
export const AgentAndPerson: Story = { render: () => <Column><Runs runs={EXCHANGE} /></Column> };

/** Runs of several messages: one shape on the speaker's side, the first bubble's top round, the rest tucked where they meet. */
export const Grouped: Story = {
  render: () => <Column><Runs runs={[
    run("user", [said(1, "user", "Morning.", 0), said(2, "user", "What did you find about the settings dialog?", 0), said(3, "user", "And the scroll position?", 1)]),
    run("assistant", [said(4, "assistant", "Two things.", 2), said(5, "assistant", "Opening it costs about 900 ms; hiding the room behind it brings it under 300.", 2),
      said(6, "assistant", "The scroll is kept: nothing in the room resizes.", 2)]),
  ]} /></Column>,
};

/** A long reply: its words wrap in the bubble, no line ever wider than the column; past 25 lines it folds behind "See more". */
export const Long: Story = { render: () => <Column><Runs runs={[EXCHANGE[0], run("assistant", [said(2, "assistant", LONG, 1)])]} /></Column> };

/** What the person sent, with the mark of each delivery state: on its way, delivered, unconfirmed, read, and the warning where it
 *  did not go or may not have. The time and its mark sit at the bubble's foot, below the words' baseline (T47). */
export const WithReceipts: Story = {
  render: () => <Column><Runs runs={[run("user", ["pending", "delivered", "unconfirmed", "read", "uncertain", "not_sent"].map((delivery, index) =>
    said(index + 1, "user", `A message ${delivery.replace("_", " ")}.`, index, { delivery })))]} /></Column>,
};

/** Where the time goes (T47): always at the bubble's foot, never level with a line of words nor centred on one — at the end of the
 *  last line where it fits there, on a line of its own at the foot's end where it does not; with one line or many, on the person's
 *  ticks and on the agent's replay, after a reply cut off, and over a note. (A reply being said has no time yet: it gets it once it is
 *  over, as any other.) Which of these take a line of their own depends on the face's widths at this column's. */
export const TimeAtTheFoot: Story = {
  render: () => <Column><Runs runs={[
    run("user", [
      said(1, "user", "Ship it.", 0),
      said(2, "user", "Can you also check the transcript on a narrow window? The close button looked cut.", 0),
      said(3, "user", "And the scroll position when I come back to it after the settings dialog has been open for a while?", 1),
    ]),
    run("assistant", [
      said(4, "assistant", "Done.", 2),
      said(5, "assistant", "It was: the head did not let the title shrink. The title now ellipsizes and the × keeps its 32 px.", 2),
      said(6, "assistant", "I found the failing setting and fixed it. The suite passes now.", 3, { audio: "interrupted", hearing: "partial", heard_chars: 20, interrupted: true }),
      said(7, "assistant", "Release note drafted under Unreleased.", 3),
    ]),
    run("user", [said(8, "user", "Thanks, merge it.", 4, { delivery: "not_sent", deliveryNote: translator()("session.delivery.notReached") })]),
  ]} /></Column>,
};

/** Replies not heard: one cut off part-way (what was heard, then the rest quiet with its tag), and one never played, folded in a
 *  grey bubble to its first line (press it to open it). */
export const Unheard: Story = {
  render: () => <Column><Runs runs={[EXCHANGE[0], run("assistant", [
    said(2, "assistant", "I found the failing setting and fixed it. The suite passes now.", 1, { audio: "interrupted", hearing: "partial", heard_chars: 20, interrupted: true }),
    said(3, "assistant", "The next result arrived with the agents muted: the release branch is ready for review.", 2, { audio: "text_only", audio_reason: "agents_muted", hearing: "not_heard" }),
  ])]} /></Column>,
};

/** A reply being said: its words lit as the voice reaches them, the rest quiet; it gets its time once it is over. */
export const KaraokePlaying: Story = {
  render: () => <Column><Runs runs={[EXCHANGE[0], run("assistant", [said(2, "assistant", "It renders every section on open. I'll measure it first and come back with numbers.", 1,
    { playback: "playing", karaoke: { from: 34, to: 52 }, replayable: false })])]} /></Column>,
};

/** Live rows at the foot: the person's turn as the pill, and the agent working on it. */
export const LiveRows: Story = {
  render: () => <Column><Runs runs={[EXCHANGE[0], run("assistant", [EXCHANGE[1].messages[0]], [{ kind: "working" }]),
    run("user", [], [{ kind: "turn", phase: "listening", cancellable: true }])]} /></Column>,
};

/** Messages arriving while the transcript is open: each rises into its place from its speaker's corner (here on a loop). The ones
 *  there when it opens hold still. */
function Arriving() {
  const shown = useRef(true);
  const lines = [
    said(1, "user", "Ship it, and write the release note.", 0),
    said(2, "assistant", "Release note drafted under Unreleased.", 1),
    said(3, "assistant", "Shall I open the pull request?", 1),
    said(4, "user", "Yes, please.", 2),
  ];
  const [count, setCount] = useState(1);
  useEffect(() => {
    const timer = window.setTimeout(() => setCount((n) => (n >= lines.length ? 1 : n + 1)), count >= lines.length ? 2400 : 1300);
    return () => window.clearTimeout(timer);
  }, [count, lines.length]);
  const now = lines.slice(0, count);
  const runs: RunView[] = [];
  for (const message of now) {
    const last = runs.at(-1);
    if (last?.role === message.role) last.messages.push(message);
    else runs.push(run(message.role, [message]));
  }
  return <Column><TranscriptShown.Provider value={shown}>
    {runs.map((each, index) => <MessageGroup key={`${index}-${each.messages[0].segment}`} run={each} sig={each.messages.map((m) => m.segment).join()} />)}
  </TranscriptShown.Provider></Column>;
}
export const ArrivingMessages: Story = { render: () => <Arriving /> };

/** The person's bubble (decided: the accent's soft fill) with its delivery marks, beside the agent's white card: the body ink and
 *  the muted time hold AA on the soft fill (ui/styles/tokens.css --sv-person-bubble-*). The stage's sent card wears it too
 *  (Product/Call/Lower third captions). */
export const PersonBubble: Story = {
  render: () => <Column><Runs runs={[
    run("user", [said(1, "user", "Morning.", 0, { delivery: "delivered" }), said(2, "user", "What did you find about the settings dialog?", 0)]),
    run("assistant", [said(3, "assistant", "Opening it costs about 900 ms; hiding the room behind it brings it under 300.", 1)]),
    run("user", [said(4, "user", "Do it.", 2, { delivery: "not_sent" })]),
  ]} /></Column>,
};
