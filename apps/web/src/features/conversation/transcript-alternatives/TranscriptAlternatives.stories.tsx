import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Heading, Segmented, Text } from "@sidevoice/ui/primitives";
import { CallStage } from "../../call/CallStage";
import { CallToolbar } from "../../call/CallToolbar";
import { TranscriptPanel } from "../TranscriptPanel";
import { Screen, SeededRoom, useSeededStores } from "../../../journeys/catalogue-kit";
import { CallLayoutContext } from "../../../state/call-layout";
import { RoomStoreContext } from "../../../state/room-store";
import { translator } from "../../../i18n/translator";
import { REPLY_STEPS, caseFacts, factsAt, type CASES, type Moment } from "./conversation";
import { Messages, Unrolled } from "./Unrolled";
import "../../call/call-view.css";
import "./transcript-alternatives.css";

/* Five ways the transcript could tell its two speakers apart, beside today's, to be looked at and chosen from. They are the
 * real components on one conversation: only `data-transcript-alt` on a story's wrapper and the stylesheet beside this file
 * change how they look, and neither is in the app. Once one is chosen this folder goes. */

type Look = "today" | "e" | "a" | "b" | "c" | "d";
const LOOKS: { look: Look; name: string; says: string }[] = [
  { look: "today", name: "Today", says: "Your words in a soft bubble, the agent's on the panel." },
  { look: "e", name: "E · Two bubbles", says: "Your bubble as today's; the agent's the same shape, in white." },
  { look: "a", name: "A · Interview", says: "No boxes. You ask in bold; the answer opens with its creature, like a printed initial." },
  { look: "b", name: "B · Balloon", says: "A drawn balloon each, in the creature's own fine line. Dashed where nobody heard it." },
  { look: "c", name: "C · Thread", says: "No boxes. One line goes from voice to voice: left the agent, right you. It breaks where the voice did." },
  { look: "d", name: "D · Script", says: "No boxes. A mark and a name open each turn: its creature, your voice. What happened is an aside." },
];

/** The wrapper that turns an alternative on; the names a script opens its turns with are the interface's words. */
function Alternative({ look, className, children }: { look: Look; className?: string; children: ReactNode }) {
  const names = { "--alt-you": JSON.stringify(translator()("stage.you")), "--alt-agent": JSON.stringify("sidevoice-web") } as CSSProperties;
  return <div className={className} data-transcript-alt={look === "today" || look === "e" ? undefined : look} data-transcript-two={look === "e" || undefined} style={names}>{children}</div>;
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The room at a moment: the reply's words light as its voice reaches them, over and over; `live` goes on through your turn,
 *  its transcription and the agent working on it. */
function useMoment(first: Moment, live: boolean) {
  const { store, layout } = useSeededStores(factsAt(first), { transcriptOpen: true, sidebarCollapsed: true });
  useEffect(() => {
    if (reduced() || (first !== "saying" && !live)) return;
    let timer = 0;
    const go = (moment: Moment, step: number) => {
      store.patch(factsAt(moment, { said: REPLY_STEPS[step] }) as never);
      const [next, wait]: [() => void, number] = moment === "saying"
        ? step < REPLY_STEPS.length - 1 ? [() => go("saying", step + 1), 300] : [() => go(live ? "listening" : "saying", 0), 1400]
        : moment === "listening" ? [() => go("transcribing", 0), 3200]
          : moment === "transcribing" ? [() => go("working", 0), 2000] : [() => go("saying", 0), 3200];
      timer = window.setTimeout(next, wait);
    };
    timer = window.setTimeout(() => go(first, 5), 600);
    return () => window.clearTimeout(timer);
  }, [store, first, live]);
  return { store, layout };
}

function Room({ moment, live = false, children }: { moment: Moment; live?: boolean; children: ReactNode }) {
  const { store, layout } = useMoment(moment, live);
  return <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>{children}</CallLayoutContext.Provider></RoomStoreContext.Provider>;
}

const NOW: { moment: Moment; name: string }[] = [
  { moment: "listening", name: "You are speaking" },
  { moment: "transcribing", name: "Your words being written" },
  { moment: "working", name: "The agent working" },
];

/** One look: its name, the conversation, and what its foot shows at the other live moments. */
function Specimen({ look, name, says }: (typeof LOOKS)[number]) {
  return <Alternative look={look} className="alt-specimen">
    <div className="alt-caption"><Heading level={2}>{name}</Heading><Text size="sm" tone="muted">{says}</Text></div>
    <Unrolled />
    {NOW.map(({ moment, name: label }) => <div key={moment}>
      <p className="catalogue-label">{label}</p>
      <SeededRoom facts={factsAt(moment, { tail: true })}><div className="transcript alt-panel"><Messages /></div></SeededRoom>
    </div>)}
  </Alternative>;
}

/** The call as the room lays it out: its stage and bar, and the real transcript docked beside them; its sheet on a phone. */
function Call({ look, moment = "saying", live }: { look: Look; moment?: Moment; live: boolean }) {
  return <Room moment={moment} live={live} key={`${look}-${moment}-${live}`}>
    <Alternative look={look} className="alt-call">
      <Screen><main className="call-layout">
        <div className="call-column"><CallStage /><CallToolbar /></div>
        <TranscriptPanel />
      </main></Screen>
    </Alternative>
  </Room>;
}

const meta = {
  title: "Product/Conversation/Transcript alternatives",
  component: TranscriptPanel,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof TranscriptPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
type CallStory = StoryObj<{ moment: Moment; live: boolean }>;

type Shown = "all" | "now" | keyof typeof CASES;
const SHOWN: { value: Shown; label: string }[] = [
  { value: "all", label: "All" }, { value: "long", label: "Long" }, { value: "cut", label: "Cut off" },
  { value: "unheard", label: "Not heard" }, { value: "unsent", label: "Not sent" }, { value: "now", label: "Live" },
];

/** One look at a time, its whole conversation down the page, and the switch over it to change the look in the same place. */
function OneByOne() {
  const [look, setLook] = useState<Look>("e");
  const [shown, setShown] = useState<Shown>("all");
  const each = LOOKS.find((one) => one.look === look)!;
  return <Room moment="saying"><div className="alt-one">
    <div className="alt-switch"><Segmented<Look> label="Transcript" value={look} onChange={setLook} items={LOOKS.map((one) => ({ value: one.look, label: one.name.split(" · ").pop()! }))} />
      <Segmented<Shown> label="What happens" size="sm" value={shown} onChange={setShown} items={SHOWN} /></div>
    {shown === "all" ? <Specimen key={look} {...each} /> : <Alternative key={look + shown} look={look} className="alt-specimen">
      <div className="alt-caption"><Heading level={2}>{each.name}</Heading><Text size="sm" tone="muted">{each.says}</Text></div>
      {shown === "now" ? NOW.map(({ moment, name }) => <div key={moment}><p className="catalogue-label">{name}</p>
        <SeededRoom facts={factsAt(moment, { tail: true })}><div className="transcript alt-panel"><Messages /></div></SeededRoom></div>)
        : <SeededRoom facts={caseFacts(shown)}><div className="transcript alt-panel"><Messages /></div></SeededRoom>}
    </Alternative>}
  </div></Room>;
}

/** The whole conversation in one look, and the switch to the others. */
export const WholeConversation: Story = { render: () => <OneByOne /> };

/** Today's and the five, side by side on one conversation (one under another on a phone). */
export const SideBySide: Story = {
  render: () => <Room moment="saying"><div className="alt-board">{LOOKS.map((each) => <Specimen key={each.look} {...each} />)}</div></Room>,
};

const full = (look: Look): CallStory => ({
  args: { moment: "saying", live: true },
  argTypes: {
    moment: { control: "inline-radio", options: ["saying", "listening", "transcribing", "working"], description: "What happens at the conversation's foot (where it starts, when live)" },
    live: { control: "boolean", description: "Goes on through the moments, over and over" },
  },
  render: ({ moment, live }) => <Call look={look} moment={moment} live={live} />,
});

/** Today's, in the call: the reply being said, then your turn, its transcription and the agent working, over and over. */
export const Today: CallStory = full("today");
/** E: a bubble each: yours as today's, the agent's the same shape in white, tucked toward its creature. */
export const ETwoBubbles: CallStory = { ...full("e"), name: "E · Two bubbles" };
/** A: no boxes. What you say is set as an interview's question, bold; the answer runs the panel's whole width and its creature
 *  stands where a printed page puts its initial. Your open turn is the stage's bare ink, where the question will be. */
export const AInterview: CallStory = { ...full("a"), name: "A · Interview" };
/** B: a balloon each, in a fine line. The agent's is as wide as the panel with its creature standing on it; yours is as wide as
 *  what you said, its tail to your side. Solid is heard, dashed is not. Your open turn is the stage's ink in an empty balloon. */
export const BBalloon: CallStory = { ...full("b"), name: "B · Balloon" };
/** C: no boxes. One thread runs beside whoever speaks and crosses at each change of voice; it is drawn as the reply is said and
 *  dotted from where it was cut. Your open turn is the stage's ink at the thread's end. */
export const CThread: CallStory = { ...full("c"), name: "C · Thread" };
/** D: no boxes. One column, as a play is printed: a mark and the name open the turn, what happened is an aside in brackets, a short
 *  exchange takes a line each. Your mark is your voice: the bars of your open turn stay in the margin as its words come. */
export const DScript: CallStory = { ...full("d"), name: "D · Script" };
