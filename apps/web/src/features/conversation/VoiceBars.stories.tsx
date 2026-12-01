import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { VoiceTake } from "@sidevoice/voice";
import { VoiceBars, type WaveformPhase } from "./VoiceBars";
import { TurnPill } from "./TurnPill";
import { TryTake } from "../settings/TryTake";
import { takeColumns } from "../settings/take-audio";
import { translator } from "../../i18n/translator";
import "../call/call-view.css";
import "../call/stage-voice.css";
import "../settings/model-prepare.css";
import "../settings/turn-try.css";

/* The voice drawn as bars: one component, four variants. Was five copies (T20): the live waveform (VoiceWaveform), the pill's
 * five bars (TurnPill's own), the call bar's five bars (MicWave), the floating card's five bars (its YourWave, a copy of
 * MicWave's CSS at another size) and a try's take (TryTake's own SVG, which re-declared the waveform's pitch). Each variant keeps
 * the render path its place needs (the wave and the mark move by transforms only, the meter reads a level the runtime writes with
 * no render: desktop#149); the pitch, the mark's shape, the rounded bar, reduced motion and the labels are written once. A
 * synthetic voice stands in for the microphone. Under prefers-reduced-motion the wave is five still bars and the mark holds its
 * shape: emulate the media query in the browser's devtools to see them. */

/** A voice-like level, 0 to 1, with pauses: two slow sines and a gate. */
const speech = () => {
  const now = performance.now();
  const gate = Math.sin(now / 1300) > -0.35 ? 1 : 0;
  return gate * Math.max(0, Math.min(1, Math.abs(Math.sin(now / 190) * Math.sin(now / 610)) * 1.15));
};

/** Stands in for the runtime: writes the level as `--mic-level` on the element every frame, as it does on #mic-control. */
function MicLevel({ children }: { children: ReactNode }) {
  const node = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => { node.current?.style.setProperty("--mic-level", speech().toFixed(3)); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <span ref={node} style={{ display: "inline-flex", color: "var(--sv-accent)" }}>{children}</span>;
}

/** The last five readings, ten a second, as the floating card samples its microphone. */
function useReadings() {
  const [levels, setLevels] = useState<number[]>([0, 0, 0, 0, 0]);
  useEffect(() => {
    const timer = window.setInterval(() => setLevels((previous) => [...previous.slice(1), speech()]), 100);
    return () => window.clearInterval(timer);
  }, []);
  return levels;
}

function CardMeter() {
  const levels = useReadings();
  return <span style={{ display: "inline-flex", color: "var(--sv-accent)" }}><VoiceBars variant="meter" size={16} levels={levels} /></span>;
}

/** Three seconds at the call's rate: speech, a pause, speech again, a tone shaped by a syllable-like envelope. */
function syntheticTake(): VoiceTake {
  const sampleRate = 16000, seconds = 3.2;
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let i = 0; i < samples.length; i++) {
    const at = i / sampleRate;
    const speaking = (at > 0.3 && at < 1.3) || (at > 1.75 && at < 2.8);
    const syllable = Math.abs(Math.sin(at * Math.PI * 4.2)) * (0.5 + 0.5 * Math.sin(at * 7.3));
    samples[i] = speaking ? 0.4 * syllable * Math.sin(2 * Math.PI * 190 * at) : 0.002 * Math.sin(2 * Math.PI * 50 * at);
  }
  const started = Date.UTC(2026, 10, 7, 10);
  return { sampleRate, samples, started_at: started, ended_at: started + seconds * 1000,
    turns: [{ turn_id: "turn-1", speech_ms: 300, pauses: [{ from_ms: 1300, to_ms: 1750 }], end_ms: 2900 }] };
}
const TAKE = syntheticTake();

function Label({ children }: { children: ReactNode }) {
  return <p className="catalogue-label">{children}</p>;
}

/** Listening for a while, then transcribing: what a turn does (the shape freezes, then breathes or blinks), over and over. */
function useTurnPhase() {
  const [phase, setPhase] = useState<WaveformPhase>("listening");
  useEffect(() => {
    const timer = window.setTimeout(() => setPhase((now) => (now === "listening" ? "transcribing" : "listening")), phase === "listening" ? 4000 : 2500);
    return () => window.clearTimeout(timer);
  }, [phase]);
  return phase;
}

function Turn({ variant }: { variant: "wave" | "mark" }) {
  const phase = useTurnPhase();
  return <div><Label>{`Turn: ${phase}`}</Label>{variant === "wave" ? <VoiceBars variant="wave" phase={phase} level={speech} />
    : <span style={{ fontSize: 26 }}><VoiceBars variant="mark" phase={phase} level={speech} /></span>}</div>;
}

const meta = {
  title: "Product/Voice bars",
  component: VoiceBars,
  args: { variant: "wave", phase: "listening" },
  argTypes: { variant: { control: false }, level: { control: false } },
  parameters: { catalogue: { width: 560 } },
} satisfies Meta<typeof VoiceBars>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The four variants side by side, each fed the same synthetic voice. */
export const Variants: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(160px, max-content) minmax(0, 1fr)", gap: "22px 28px", alignItems: "center" }}>
      <Label>wave · what was said, scrolling</Label><VoiceBars variant="wave" phase="listening" level={speech} />
      <Label>mark · the person's turn</Label><span style={{ fontSize: 26 }}><VoiceBars variant="mark" phase="listening" level={speech} /></span>
      <Label>meter · from --mic-level (call bar, 22px)</Label><MicLevel><VoiceBars variant="meter" /></MicLevel>
      <Label>meter · from readings (floating card, 16px)</Label><CardMeter />
      <Label>take · a recording, drawn once</Label><div style={{ width: 320, height: 40, color: "var(--sv-accent)" }}><VoiceBars variant="take" columns={takeColumns(TAKE, 64)} /></div>
    </div>
  ),
};

/** The wave: one column of history per ~55 ms, the newest at the right; silence adds no column, and transcribing keeps the last
 *  frame and only breathes. */
export const Wave: Story = {
  render: () => (
    <div className="catalogue-stack">
      <Turn variant="wave" />
      <div><Label>Transcribing from the start (nothing heard yet: the floor line)</Label><VoiceBars variant="wave" phase="transcribing" level={speech} /></div>
      <div><Label>Listening to silence</Label><VoiceBars variant="wave" phase="listening" level={() => 0} /></div>
    </div>
  ),
};

/** The sizes the wave is given where it shows: its own (13rem × 2.15rem), Settings' transcription try (9rem × 28px) and the
 *  end-of-turn try's row (6rem × 20px). The wrappers carry the classes those screens give it. */
export const WaveSizes: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div><Label>Own size (.voice-wave)</Label><VoiceBars variant="wave" phase="listening" level={speech} /></div>
      <div><Label>Settings · transcription try (.model-try .model-try-wave)</Label>
        <div className="model-try"><span className="model-try-wave" aria-hidden><VoiceBars variant="wave" phase="listening" level={speech} /></span></div></div>
      <div><Label>Settings · end-of-turn try (.turn-try .model-try-wave)</Label>
        <div className="turn-try"><span className="model-try-wave" aria-hidden><VoiceBars variant="wave" phase="listening" level={speech} /></span></div></div>
    </div>
  ),
};

/** The mark: five bars in the brand mark's shape, following the voice, blinking while it is transcribed; in its pill on the
 *  transcript and on the stage (TurnPill). */
export const Mark: Story = {
  render: () => (
    <div className="catalogue-stack">
      <Turn variant="mark" />
      <div><Label>TurnPill · inline (the transcript)</Label><div className="transcript"><TurnPill className="chat-bubble" data-role="user" phase="listening" level={speech} /></div></div>
      <div><Label>TurnPill · stage</Label><div className="docked-voice" style={{ justifyItems: "start" }}><TurnPill className="vcap card person pill" size="stage" phase="listening" level={speech} /></div></div>
    </div>
  ),
};

/** The take, in a try's player (TryTake): full, with its marks, and in the try's first row. */
export const Take: Story = {
  render: () => {
    const t = translator();
    return (
      <div className="catalogue-stack">
        <div style={{ width: 360 }}><TryTake take={TAKE} id="voice-bars-take" t={t} /></div>
        <div style={{ width: 360, display: "flex" }}><TryTake take={TAKE} id="voice-bars-take-inline" inline turns={false} t={t} /></div>
      </div>
    );
  },
};
