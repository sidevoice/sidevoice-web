import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AgentCaption, SentCaption } from "./StageCaptions";
import { LiveVoiceBalloon } from "./LiveVoiceBalloon";
import { TurnPill } from "../conversation/TurnPill";
import { CancelTurn } from "../conversation/MessageBubble";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { avatarFor, type AvatarMood } from "../avatar/avatar-spec";
import { stillAvatar } from "../avatar/avatar-state";
import { voiceType } from "../avatar/creature/stage-frame";
import { PERSON_BUBBLES, type PersonBubble } from "../../lib/person-bubble";
import { LONG_REPLY } from "../../journeys/shots";
import "./call-view.css";

/* What is said on the call's stage, as captions under the creature: the agent's reply in a card three lines tall, a page at a
 * time, its words lit as the voice says them, a tail up to the creature; the person's turn as the pill (the microphone and the
 * voice's bars, the bars alone blinking while it is transcribed, the × to take it back), then what they sent, cut to three lines,
 * with its delivery mark and a tucked corner on their side. These are the stage's own pieces (AgentCaption, SentCaption,
 * TurnPill) in a strip of the stage at a desktop tile's type (720 × 405: voiceType), the creature over them as a still face so
 * the tail has something to point at; the stage places them under the real creature by its framing (Product/Call/CallStage).
 * Each state holds still to be looked at; "Turn by turn" plays a whole exchange on a loop, to see them come and go (the Motion
 * switch and the system's reduced motion change how). The person's card follows the Person bubble switch. */

const THREAD = "fp-nuc|t-web";
const TYPE = voiceType(720, 405);
const SHORT_REPLY = "Done. The suite passes and the branch is pushed.";
const SAID = "Can you run the tests on the settings pane?";

/** A strip of the stage: its ground, the creature's face over the captions' place, and the captions at the tile's type. */
function Strip({ mood = "idle", height = 250, face = true, children }: { mood?: AvatarMood; height?: number; face?: boolean; children?: ReactNode }) {
  const voice = { "--vu": `${TYPE.u}px`, "--fsA": `${TYPE.agent}px`, "--lhA": `${TYPE.agentLine}px`, "--fsP": `${TYPE.person}px`, "--lhP": `${TYPE.personLine}px`,
    "--voice-top": face ? "92px" : "24px", "--voice-top-sent": face ? "92px" : "24px" } as CSSProperties;
  return (
    <div style={{ position: "relative", width: 720, height, overflow: "hidden", border: "1px solid var(--sv-border)", borderRadius: 24, background: "var(--sv-stage-bg)" }}>
      {face && <span style={{ position: "absolute", left: "50%", top: 6, width: 72, height: 72, marginLeft: -36 }}>
        <CharacterAvatar spec={avatarFor(THREAD)} state={stillAvatar(mood)} size="small" immediate />
      </span>}
      <div className="stage-voice" style={voice}>{children}</div>
    </div>
  );
}

/** Where the lit words end, a word at a time: the end of each word of `text`. */
const wordEnds = (text: string) => [...text.matchAll(/\S+/g)].map((match) => match.index! + match[0].length);

const meta = {
  title: "Product/Call/Captions",
  component: AgentCaption,
  tags: ["!autodocs"],
  parameters: { layout: "padded", catalogue: { width: 740 } },
  args: { text: SHORT_REPLY, spoken: 0 },
} satisfies Meta<typeof AgentCaption>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Between turns: nothing is said, so nothing shows under the creature (the stage's badge is at its foot instead). */
export const Idle: Story = { render: () => <Strip mood="idle" height={160} /> };

/** The agent saying a short reply: its card under the creature, the tail up to it, the words said so far lit and the rest quiet. */
export const SpeakingShort: Story = {
  render: () => <Strip mood="speaking"><AgentCaption text={SHORT_REPLY} spoken={wordEnds(SHORT_REPLY)[4]} /></Strip>,
};

/** A long reply: three lines at a time, the page holding the last word heard, the end of the page before peeking above it. */
export const LongPaging: Story = {
  render: () => <Strip mood="speaking"><AgentCaption text={LONG_REPLY} spoken={wordEnds(LONG_REPLY)[30]} /></Strip>,
};

/** You speaking: your turn's pill, the microphone and the voice's bars, and the × that takes it back. */
export const YouSpeaking: Story = {
  render: () => <Strip mood="listening" height={170}>
    <TurnPill className="vcap card person pill" size="stage" phase="listening" action={<CancelTurn />} />
  </Strip>,
};

/** Your turn being transcribed: the same pill, the bars alone, blinking (no word: a screen reader hears "Transcribing" once). */
export const Transcribing: Story = {
  render: () => <Strip mood="listening" height={170}>
    <TurnPill className="vcap card person pill" size="stage" phase="transcribing" action={<CancelTurn />} />
  </Strip>,
};

/** What you sent, for its moment: your words, cut at three lines, and the mark that says it was read. */
export const Sent: Story = { render: () => <Strip mood="idle" height={190}><SentCaption text={SAID} delivery="read" /></Strip> };

/** The conversation can't receive what you said: your card says so with the warning in place of the ticks ("Not sent"; and
 *  "Delivery unconfirmed" when the room could not tell). The stage's title says why (Product/Call/CallStage, Can't receive). */
export const CantReceive: Story = {
  render: () => <div style={{ display: "grid", gap: 16 }}>
    <Strip mood="idle" height={170}><SentCaption text={SAID} delivery="not_sent" /></Strip>
    <Strip mood="idle" height={170} face={false}><SentCaption text={SAID} delivery="uncertain" /></Strip>
  </div>,
};

type Beat = { step: "pill" | "transcribing" | "sent" | "reply" | "gone"; spoken: number; leaving: boolean; round: number };

/** A whole exchange, on a loop: your pill, transcribed, what you sent popping out of it; the reply cutting in, lit word by word;
 *  its last words held, then lifting away. The timings are a little quicker than the stage's own (PAGE_MS, AGENT_LINGER_MS). */
function TurnByTurnLoop() {
  const ends = wordEnds(LONG_REPLY).slice(0, 34);
  const [beat, setBeat] = useState<Beat>({ step: "pill", spoken: 0, leaving: false, round: 0 });
  useEffect(() => {
    const next = (ms: number, to: Partial<Beat>) => window.setTimeout(() => setBeat((was) => ({ ...was, ...to })), ms);
    let timer: number;
    if (beat.step === "pill") timer = next(1800, { step: "transcribing" });
    else if (beat.step === "transcribing") timer = next(1100, { step: "sent" });
    else if (beat.step === "sent") timer = next(1600, { step: "reply", spoken: 0 });
    else if (beat.step === "reply" && !beat.leaving) {
      const at = ends.findIndex((end) => end > beat.spoken);
      timer = at < 0 ? next(1400, { leaving: true }) : next(beat.spoken ? 210 : 420, { spoken: ends[at] });
    } else if (beat.step === "reply") timer = next(500, { step: "gone", leaving: false });
    else timer = next(900, { step: "pill", spoken: 0, round: beat.round + 1 });
    return () => window.clearTimeout(timer);
  }, [beat]);
  const said = LONG_REPLY.slice(0, ends.at(-1));
  return <Strip mood={beat.step === "reply" ? "speaking" : beat.step === "gone" ? "idle" : "listening"}>
    {(beat.step === "pill" || beat.step === "transcribing") && <TurnPill key={`pill-${beat.round}`} className="vcap card person pill" size="stage"
      phase={beat.step === "pill" ? "listening" : "transcribing"} action={<CancelTurn />} />}
    {(beat.step === "sent" || beat.step === "reply") && <SentCaption key={`sent-${beat.round}`} text={SAID} delivery="read" leaving={beat.step === "reply"} />}
    {beat.step === "reply" && <AgentCaption key={`reply-${beat.round}`} text={said} spoken={beat.spoken} leaving={beat.leaving} />}
  </Strip>;
}
export const TurnByTurn: Story = { render: () => <TurnByTurnLoop /> };

const BUBBLE_LABELS: Record<PersonBubble, string> = { white: "A · white, as the agent's (today)", soft: "B · the accent's soft fill", fill: "C · the palette's person fill" };

/** The person's card under each option of the open Person bubble decision, side by side (the toolbar's switch sets it for every
 *  story; the transcript's messages follow it too: Product/Conversation/Bubbles). */
export const PersonBubbleOptions: Story = {
  render: () => <div style={{ display: "grid", gap: 16 }}>
    {/* Each option set on its own column ("white" too, so the toolbar's choice on the page does not reach it: the nearest wins). */}
    {PERSON_BUBBLES.map((look) => <div key={look} data-sv-person-bubble={look} style={{ display: "grid", gap: 6 }}>
      <span style={{ font: "var(--sv-font-sm) var(--sv-font-sans)", color: "var(--sv-text-muted)" }}>{BUBBLE_LABELS[look]}</span>
      <Strip mood="idle" height={150} face={false}><SentCaption text={SAID} delivery="read" /></Strip>
    </div>)}
  </div>,
};

/** The earlier balloon look (2026-10-15), drawn only by PersonTurn's default "balloon" look, which the stage no longer asks for
 *  (it draws the cards above since 2026-11-04): the person's balloon, in their own fill and the bichos' ink, its tail out to the
 *  corner, while they speak and while it is transcribed. Kept here to be reviewed until it is decided whether it goes. */
export const EarlierBalloonLook: Story = {
  render: () => <div style={{ display: "grid", gap: 24, width: 420, padding: 8 }}>
    <div className="person-turns" data-inline=""><LiveVoiceBalloon phase="listening" /></div>
    <div className="person-turns" data-inline=""><LiveVoiceBalloon phase="transcribing" /></div>
  </div>,
};
