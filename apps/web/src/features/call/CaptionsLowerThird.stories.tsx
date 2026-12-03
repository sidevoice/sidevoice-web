import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Section } from "@sidevoice/ui/primitives";
import { CallStage } from "./CallStage";
import { CallToolbar } from "./CallToolbar";
import { CaptionsSettings } from "./CaptionsSettings";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";
import { DEFAULT_CAPTIONS_OPTIONS, setCaptions, setCaptionsOptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import "./call-view.css";

/* The call's captions as decided (operator 2026-12-03), on the real stage (CallStage) over its call bar, on a room seeded as the
 * journeys' storyboard seeds it, playing a conversation on a loop (Pause holds it):
 *   - the lower third: one dark box at the stage's foot for both speakers, two lines a page, no names; what you sent in your lila
 *     with a lila hairline, the agent's words white; your pill the same box in the same place, the microphone turning into the
 *     transcript's lines while your turn is transcribed (the pill never changes size). The box is painted over the stage: the
 *     creature never moves or shrinks for it.
 *   - chosen in Settings › Call › Captions: on or off, whose words show (both, the agent, you) and their size; the call bar's
 *     captions button only turns them on and off.
 * The desktop app's floating card keeps its own cards (Product/Call/Captions). */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const T0 = Date.now() - 20_000;
const EXCHANGES = [
  { said: "Can you run the tests on the settings pane?",
    reply: "Done. Two tests fail in the settings pane, both about the Save button that no longer exists. Shall I update them?" },
  { said: "Yes, update them, then push the branch and open the pull request.",
    reply: "Both tests are updated and the whole suite passes. The branch is pushed and the pull request is open for review." },
];

type Beat = "listening" | "transcribing" | "sent" | "speaking" | "after";
const BEATS: Beat[] = ["listening", "transcribing", "sent", "speaking", "after"];
/** How long each beat lasts: the agent's words at the stage's speaking pace (speech-chunks.ts PACE, 15 a second). */
const beatMs = (beat: Beat, round: number) => beat === "listening" ? 2200 : beat === "transcribing" ? 1000 : beat === "sent" ? 2200
  : beat === "after" ? 2600 : Math.ceil(EXCHANGES[round % EXCHANGES.length].reply.length / 15 * 1000) + 300;

interface Moment { round: number; beat: Beat; playing: boolean; at?: number }

/** The room's facts at a moment of the conversation: the turn before it kept (so what was sent last is not taken for new), the
 *  person's turn open, transcribed or sent, the agent's reply sounding (from `at`, or the start) or done. */
function factsAt({ round, beat, playing, at }: Moment): Record<string, unknown> {
  const turn = (r: number) => {
    const exchange = EXCHANGES[r % EXCHANGES.length];
    return {
      user: { segment: `u-${r}`, thread: THREAD, role: "user", text: exchange.said, name: "", time: T0 + r * 2000, session: "s1", seq: 10 + r * 2, delivery: "read" },
      agent: { segment: `a-${r}`, thread: THREAD, role: "assistant", text: exchange.reply, name: "sidevoice-web", time: T0 + r * 2000 + 1000, session: "s1", seq: 11 + r * 2 },
    };
  };
  const before = round > 0 ? [turn(round - 1).user, { ...turn(round - 1).agent, audio: "played" }] : [];
  const history = [...BASE_HISTORY, ...before];
  const { user, agent } = turn(round);
  const open = { id: user.segment, segment: user.segment, thread: THREAD };
  switch (beat) {
    case "listening": return { userLive: true, userTurn: open, pendingPhase: "listening", botLive: false, karaokeState: null, history };
    case "transcribing": return { userLive: false, userTurn: open, pendingPhase: "transcribing", botLive: false, karaokeState: null, history };
    case "sent": return { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null, history: [...history, user] };
    case "speaking": return { userLive: false, userTurn: null, pendingPhase: "", botLive: playing,
      karaokeState: { segment: agent.segment, from: at ?? 0, to: at ?? agent.text.length }, history: [...history, user, { ...agent, audio: "playing" }] };
    default: return { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null, history: [...history, user, { ...agent, audio: "played" }] };
  }
}

/** The conversation's clock, one for every frame on the page: the beat it is at, moving on while it plays. */
function useConversation(playing: boolean): Moment {
  const [at, setAt] = useState({ round: 0, beat: 0 });
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt(({ round, beat }) => beat + 1 < BEATS.length ? { round, beat: beat + 1 } : { round: round + 1, beat: 0 }),
      beatMs(BEATS[at.beat], at.round));
    return () => window.clearTimeout(timer);
  }, [playing, at]);
  return useMemo(() => ({ round: at.round, beat: BEATS[at.beat], playing }), [at, playing]);
}

/** The stage over its bar on a room of its own, following `moment` (the room's facts patched as it moves on). */
function LiveColumn({ moment, height, phone = false }: { moment: Moment; height: CSSProperties["height"]; phone?: boolean }) {
  const stores = useSeededStores({ ...BASE_FACTS, ...factsAt({ round: 0, beat: "after", playing: false }) });
  useLayoutEffect(() => { stores.store.patch(factsAt(moment) as never); }, [stores.store, moment]);
  const column = <div className="call-column" style={{ height: phone ? "100%" : height }}><CallStage /><CallToolbar /></div>;
  return (
    <RoomStoreContext.Provider value={stores.store}>
      <CallLayoutContext.Provider value={stores.layout}>
        {phone ? <Screen height={height}>{column}</Screen>
          : <div style={{ maxWidth: 820, border: "1px solid var(--sv-border)", borderRadius: 12, overflow: "hidden" }}>{column}</div>}
      </CallLayoutContext.Provider>
    </RoomStoreContext.Provider>
  );
}

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{title}</h3>{note && <p className="catalogue-label">{note}</p>}</>;
}

/** Play and pause, and what is happening now. */
function Controls({ playing, onToggle, moment }: { playing: boolean; onToggle: () => void; moment: Moment }) {
  const now = { listening: "You speaking", transcribing: "Your turn transcribed", sent: "What you sent", speaking: "The agent speaking", after: "The agent done" }[moment.beat];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
      <Button size="sm" variant="secondary" onClick={onToggle}>{playing ? "Pause" : "Play"}</Button>
      <span className="catalogue-label" style={{ margin: 0 }} aria-live="polite">{now}</span>
    </div>
  );
}


const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

/** The stage live, desktop or phone. */
function Live({ phone = false }: { phone?: boolean }) {
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <div style={phone ? { padding: 12 } : undefined}>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <LiveColumn moment={moment} height={phone ? 760 : 560} phone={phone} />
    </div>
  );
}

/** What a person picks here is put back to today's (both, medium, on) once the story closes. */
function ChoicesReset({ children }: { children: ReactNode }) {
  useEffect(() => () => { setCaptionsOptions(DEFAULT_CAPTIONS_OPTIONS); setCaptions(true); }, []);
  return <>{children}</>;
}

/** Settings' Captions group beside the stage it changes, live. */
function InSettings() {
  const t = translator();
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <ChoicesReset>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <LiveColumn moment={moment} height={460} />
        <Section id="call" title={t("settings.section.call")}><CaptionsSettings t={t} /></Section>
      </div>
    </ChoicesReset>
  );
}

const meta = {
  title: "Product/Call/Lower third captions",
  component: CallStage,
  tags: ["!autodocs"],
  parameters: { layout: "padded", catalogue: { width: 900 } },
  globals: DESKTOP,
} satisfies Meta<typeof CallStage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop's stage, live: you speak (your pill), your turn is transcribed and sent (your lila box), the agent answers (its white
 *  words lit as said, two lines a page), and so on. Pause holds it. */
export const Desktop: Story = { name: "Desktop · live", render: () => <Live /> };

/** A phone's stage, live: the box over the transcript's button, the whole width but its inset. */
export const Phone: Story = { name: "Phone · live", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <Live phone /> };

/** Settings › Call › Captions beside the stage: turn them off, show only the agent or only you, or change the size, and the stage
 *  follows at once. */
export const Settings: Story = { name: "Settings › Call › Captions", parameters: { catalogue: { width: 1200 } }, render: () => <InSettings /> };
