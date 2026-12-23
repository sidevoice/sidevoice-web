import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { TurnPill } from "./TurnPill";
import { MessageGroup } from "./MessageGroup";
import type { LiveRow, RunView } from "./transcript-blocks";
import { PersonTurn } from "../call/PersonTurn";
import type { ConversationView } from "../../state/room-types";
import { voiceType } from "../avatar/creature/stage-frame";
import { CancelTurn } from "./MessageBubble";

/* The person's open turn, one component (TurnPill) at every place that shows it. The floating card's copy is
 * drawn by PersonTurn, the transcript's by MessageGroup's live row (OpenTurn): both rendered here as the app renders them, so the two
 * can be compared side by side. Neither reads a level in the catalogue (there is no call), so their lines stand short, as in silence;
 * "With a level" feeds TurnPill one, as a voice try does.
 *
 * It is the person's bubble (Product/Conversation/Bubbles, "One bubble"), as tall as one line of it, with their voice in it: five
 * lines that follow it and that, once they stop speaking, turn and lie down as lines of text, blinking while it is written ("Phase
 * change" plays it). On the room's stage, where what is said stands on the page, it is that drawing with no box (`bare`). */

const THREAD = "fp-nuc|t-web";

/** A voice-like level, 0 to 1: two slow sines, so the bars ripple as speech does. */
const speech = () => {
  const now = performance.now();
  return Math.max(0, Math.min(1, Math.abs(Math.sin(now / 210) * Math.sin(now / 670)) * 1.1));
};

function Label({ children }: { children: ReactNode }) {
  return <p className="catalogue-label">{children}</p>;
}

/** The stage's pill (PersonTurn), in the floating card's docked column so it lays in the flow instead of
 *  under a creature. `person` is the stage's person type in px (StageVoice sets it from the tile, voiceType). */
function Stage({ phase, cancellable = true, person }: { phase: "listening" | "transcribing"; cancellable?: boolean; person?: number }) {
  const conversation: ConversationView = { thread: THREAD, messages: [], pendingText: "", pendingCancellable: cancellable, pendingPhase: phase };
  const style = person ? ({ "--fsP": `${person}px`, "--lhP": `${Math.round(person * 1.4286)}px` } as CSSProperties) : undefined;
  return <div className="docked-voice" style={{ ...style, justifyItems: "start" }}>
    <PersonTurn conversation={conversation} frozen />
  </div>;
}

/** The transcript's pill: a run of the person's with the open turn at its foot (MessageGroup), in the transcript's colours. */
function Transcript({ phase, cancellable = true }: { phase: "listening" | "transcribing"; cancellable?: boolean }) {
  return <div className="transcript" style={{ width: 320 }}>
    <TurnPill phase={phase} frozen action={cancellable ? <CancelTurn /> : undefined} />
  </div>;
}

/** The actual transcript composition, used where this catalogue story demonstrates live rows rather than a static comparison. */
function LiveTranscript({ live }: { live: LiveRow[] }) {
  const run: RunView = { id: "you", role: "user", name: "", messages: [], thread: null, live };
  return <div className="transcript" style={{ width: 320 }}><MessageGroup run={run} sig={JSON.stringify(live)} /></div>;
}

/** listening and transcribing in turn, every 1.6s, unless held (reduced motion: one drawing fades into the other). */
function useAlternating(hold: boolean) {
  const [phase, setPhase] = useState<"listening" | "transcribing">("listening");
  useEffect(() => {
    if (hold) return;
    const timer = window.setInterval(() => setPhase((now) => (now === "listening" ? "transcribing" : "listening")), 1600);
    return () => window.clearInterval(timer);
  }, [hold]);
  return phase;
}

const meta = {
  title: "Product/Conversation/TurnPill",
  parameters: { catalogue: { width: 600 } },
  component: TurnPill,
  args: { phase: "listening", size: "inline" },
  argTypes: {
    phase: { control: "inline-radio", options: ["listening", "transcribing"] },
    size: { control: "inline-radio", options: ["inline", "stage"] },
    level: { control: false },
    action: { control: false },
    children: { control: false },
    frozen: { control: "boolean" },
  },
} satisfies Meta<typeof TurnPill>;
export default meta;
type Story = StoryObj<typeof meta>;

/** TurnPill as the transcript draws it (OpenTurn: its class, and the × that takes the turn back), fed a level so its lines
 *  follow it. The transcript's column is 320px wide, and the pill keeps to its content inside it. */
export const Playground: Story = {
  args: { cancellable: true } as never,
  argTypes: { cancellable: { control: "boolean", description: "Catalogue only: whether the × (CancelTurn) is given as `action`." } } as never,
  render: ({ cancellable, ...args }: Parameters<typeof TurnPill>[0] & { cancellable?: boolean }) => (
    <div className="transcript" style={{ width: 320, display: "grid", justifyItems: "end" }}>
      <TurnPill {...args} level={speech} action={cancellable ? <CancelTurn /> : undefined} />
    </div>
  ),
};

/** The two copies the audit flagged (DUPLICATES §1), now one component: the floating card's pill and the transcript's, in each phase,
 *  with the × that takes the turn back and without it. */
export const StageAndTranscript: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content max-content", gap: "20px 40px", alignItems: "center" }}>
      <Label>Floating card (PersonTurn)</Label><Label>Transcript pill (MessageGroup, OpenTurn)</Label>
      <Stage phase="listening" /><Transcript phase="listening" />
      <Stage phase="transcribing" /><Transcript phase="transcribing" />
      <Stage phase="listening" cancellable={false} /><Transcript phase="listening" cancellable={false} />
      <Stage phase="transcribing" cancellable={false} /><Transcript phase="transcribing" cancellable={false} />
    </div>
  ),
};

/** The stage's pill grows with the tile (its type is `voiceType`'s person size, 16 to 28px); the transcript's stays at 13px.
 *  At the stage's floor (the floating card's docked column) the stage pill is the smaller of the two. */
export const StageSizes: Story = {
  render: () => {
    const tiles: [string, number, number][] = [["Floating card (floor)", 0, 0], ["Tile 640 × 420", 640, 420], ["Tile 900 × 600", 900, 600], ["Tile 1280 × 860", 1280, 860]];
    return (
      <div className="catalogue-stack">
        {tiles.map(([name, w, h]) => {
          const person = w ? voiceType(w, h).person : 16;
          return <div key={name}><Label>{`${name}: person type ${Math.round(person * 10) / 10}px`}</Label><Stage phase="listening" person={person} /></div>;
        })}
        <div><Label>Transcript (fixed)</Label><Transcript phase="listening" /></div>
      </div>
    );
  },
};

/** The lines following a level (a voice try passes one; in a call none is given, and they follow the call's microphone). Still under
 *  reduced motion. */
export const WithLevel: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div><Label>Stage size, the stage card&apos;s surface</Label>
        <div className="docked-voice" style={{ justifyItems: "start" }}><TurnPill className="vcap person pill" size="stage" phase="listening" level={speech} /></div></div>
      <div><Label>Inline size, the transcript&apos;s surface</Label>
        <div className="transcript"><TurnPill phase="listening" level={speech} /></div></div>
      <div><Label>Frozen (the stage&apos;s measuring copy)</Label>
        <div className="transcript"><TurnPill phase="listening" frozen level={speech} /></div></div>
    </div>
  ),
};

/** What the transcript shows around the pill: the draft of a written turn, with the same × (CancelTurn). */
export const TranscriptLiveRows: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div><Label>Open turn, listening</Label><LiveTranscript live={[{ kind: "turn", phase: "listening", cancellable: true }]} /></div>
      <div><Label>Open turn, transcribing</Label><LiveTranscript live={[{ kind: "turn", phase: "transcribing", cancellable: true }]} /></div>
      {/* The person's own words (fixture data, not the product's). */}
      <div><Label>Draft (being said, not sent yet)</Label><LiveTranscript live={[{ kind: "draft", text: "Can you run the release checklist again", cancellable: true }]} /></div>
    </div>
  ),
};

/** The change, played: listening and transcribing in turn every 1.6s (Hold stops it). The lines turn and lie down
 *  in the room they stood in, so the pill keeps its width. Reduced motion: one drawing fades into the other. */
export const PhaseChange: Story = {
  name: "Phase change",
  args: { hold: false } as never,
  argTypes: { hold: { control: "boolean", description: "Catalogue only: stop the alternation." }, phase: { table: { disable: true } }, size: { table: { disable: true } } } as never,
  render: function Render(args) {
    const phase = useAlternating(Boolean((args as { hold?: boolean }).hold));
    return (
      <div className="catalogue-stack">
        <div className="docked-voice" style={{ justifyItems: "start" }}><TurnPill className="vcap person pill" size="stage" phase={phase} level={speech} action={<CancelTurn />} /></div>
        <div className="transcript" style={{ width: 320, display: "grid", justifyItems: "end" }}><TurnPill phase={phase} level={speech} action={<CancelTurn />} /></div>
        <div className="stage-captions" style={{ width: 320 }}><TurnPill className="vcap person pill" size="stage" bare phase={phase} level={speech} action={<CancelTurn />} /></div>
      </div>
    );
  },
};
