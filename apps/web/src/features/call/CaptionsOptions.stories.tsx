import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button, PopoverSurface, Section } from "@sidevoice/ui/primitives";
import { CallStage } from "./CallStage";
import { CallToolbar } from "./CallToolbar";
import { CaptionsPanel, CaptionsSettings } from "./CaptionsChoice";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";
import { CaptionsChoiceScope, CaptionsLookScope, type CaptionsChoice, type CaptionsLook } from "../../lib/captions-look";
import { DEFAULT_CAPTIONS_OPTIONS, setCaptions, setCaptionsOptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import "./call-view.css";

/* The open decisions on the call's captions (operator 2026-12-02: options for his own captions and the agent's, and how a person
 * chooses them). Every frame is the real stage (CallStage) over its call bar, on a room seeded as the journeys' storyboard seeds
 * it, holding one option in its own scope (lib/captions-look.ts; the paint: stage-voice.css "The captions' looks"); the
 * toolbar's "Captions" and "Captions choice" put one option on the rest of the catalogue, and step aside on this page.
 *
 *   Today          — white cards under the creature, the reply's tail up to it, three lines a page; the person's pill, then what they
 *                    sent in their soft fill, in the same place. One turn's card at a time.
 *   A · lower third — classic subtitles: one dark box at the stage's foot for both speakers, the speaker's name over the words in
 *                    their colour; two lines a page.
 *   B · split       — the agent's reply under the creature (today's surface card), the person's turn in the stage's bottom end
 *                    corner (where a picture of them would be) in their soft fill.
 *   C · karaoke     — a light translucent band under the creature, larger type: the line being said under the one before (faded), the
 *                    agent's words appearing as they are said (whole lines where motion is still).
 *   D · minimal     — no box: light text with a soft shadow over a shade rising from the tile's foot; two lines a page.
 *   E · bubble      — comic speech balloons: the agent's in its creature's skin and ink, tail up to it; the person's in their
 *                    lila at the bottom end, its tail out of the tile's corner toward them.
 *
 * Every option keeps today's clocks (a card comes in, lingers, is cut by the other speaker's turn and lifts away) and today's room
 * for the cards under the creature. The person's words come whole once transcribed (the voice gives no words while they speak:
 * their pill shows the voice instead). "Live" plays a conversation, the person and the agent taking turns, on a loop: Pause holds
 * it (the agent's words where they are). The choice stories show where a person picks whose words show and their size; what they
 * pick here is kept as the app keeps it (this browser), and put back to today's when the story closes. */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const T0 = Date.now() - 20_000;
const EXCHANGES = [
  { said: "Can you run the tests on the settings pane?",
    reply: "Done. Two tests fail in the settings pane, both about the Save button that no longer exists. Shall I update them?" },
  { said: "Yes, update them, then push the branch and open the pull request.",
    reply: "Both tests are updated and the whole suite passes. The branch is pushed and the pull request is open for review." },
];

interface Option { look: CaptionsLook; name: string; note: string }
const OPTIONS: Option[] = [
  { look: "current", name: "Today", note: "white cards under the creature · reply's tail up to it · 3 lines · the person's soft card in the same place" },
  { look: "lower-third", name: "A · Lower third", note: "one dark box at the foot for both · speaker's name in their colour · 2 lines · white 9:1" },
  { look: "split", name: "B · Split", note: "agent under the creature (surface) · you in the bottom end corner (soft fill) · taking turns" },
  { look: "karaoke", name: "C · Karaoke", note: "light translucent band · ¼ larger · line said under the one before (faded) · words appear (whole when still)" },
  { look: "minimal", name: "D · Minimal", note: "no box · light text, soft shadow, over a shade from the tile's foot · 2 lines" },
  { look: "bubble", name: "E · Bubble", note: "comic balloons · agent's in its skin and ink, tail up · yours in lila at the end, tail to the corner" },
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

/** Every option at once, on one clock. */
function EveryLook({ phone = false }: { phone?: boolean }) {
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <div>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <div style={{ display: "grid", gridTemplateColumns: phone ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 28 }}>
        {OPTIONS.map((option) => (
          <section key={option.look} aria-label={option.name}>
            <Caption title={option.name} note={option.note} />
            <CaptionsLookScope look={option.look}><LiveColumn moment={moment} height={phone ? 720 : 420} phone={phone} /></CaptionsLookScope>
          </section>
        ))}
      </div>
    </div>
  );
}

/** One option, live. */
function OneLook({ look, phone = false }: { look: CaptionsLook; phone?: boolean }) {
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  const option = OPTIONS.find((each) => each.look === look)!;
  return (
    <div>
      <Caption title={option.name} note={option.note} />
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <CaptionsLookScope look={look}><LiveColumn moment={moment} height={phone ? 760 : 560} phone={phone} /></CaptionsLookScope>
    </div>
  );
}

/** The moments, each option a row: your turn open, what you sent, the agent part-way through a reply (its first sentence said),
 *  the agent part-way through its second exchange (the page turned). All held still but what you sent, which shows for its
 *  moment only (PAGE_MS, then it lifts away, as on the stage): that frame says it again every few seconds. */
const STILLS: { name: string; moment: Moment | "sent" }[] = [
  { name: "You speaking", moment: { round: 0, beat: "listening", playing: false } },
  { name: "What you sent (again every few seconds)", moment: "sent" },
  { name: "The agent speaking", moment: { round: 0, beat: "speaking", playing: true, at: 62 } },
  { name: "Later in a longer reply (the page turned)", moment: { round: 1, beat: "speaking", playing: true, at: 112 } },
];

/** Your turn transcribed and sent, over and over: what you sent pops in, stays its moment and lifts away. */
function useSentAgain(): Moment {
  const [at, setAt] = useState<{ round: number; beat: Beat }>({ round: 0, beat: "transcribing" });
  useEffect(() => {
    const timer = window.setTimeout(() => setAt(({ round, beat }) => beat === "transcribing" ? { round, beat: "sent" } : { round: round + 1, beat: "transcribing" }),
      at.beat === "transcribing" ? 500 : 4200);
    return () => window.clearTimeout(timer);
  }, [at]);
  return useMemo(() => ({ round: at.round, beat: at.beat, playing: false }), [at]);
}

function SentAgain() {
  return <LiveColumn moment={useSentAgain()} height={520} />;
}

function Stills({ looks }: { looks: Option[] }) {
  return (
    <div style={{ display: "grid", gap: 36 }}>
      {looks.map((option) => (
        <section key={option.look} aria-label={option.name}>
          <Caption title={option.name} note={option.note} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
            {STILLS.map((still) => (
              <div key={still.name}>
                <p className="catalogue-label">{still.name}</p>
                <CaptionsLookScope look={option.look}>{still.moment === "sent" ? <SentAgain /> : <LiveColumn moment={still.moment} height={520} />}</CaptionsLookScope>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** What a person picks in a choice story is put back to today's (both, medium, on) once it closes. */
function ChoicesReset({ children }: { children: ReactNode }) {
  useEffect(() => () => { setCaptionsOptions(DEFAULT_CAPTIONS_OPTIONS); setCaptions(true); }, []);
  return <>{children}</>;
}

interface ChoiceOption { choice: CaptionsChoice; name: string; note: string }
const CHOICES: ChoiceOption[] = [
  { choice: "toggle", name: "Today · the button alone", note: "the captions button turns them on and off · nothing else to choose (both speakers, medium)" },
  { choice: "menu", name: "Menu · caret beside the captions button", note: "the button still toggles in one press · a 24px caret (28px touch) opens a panel over the bar: whose words, size" },
  { choice: "settings", name: "Settings › Call › Captions", note: "the button as today · Settings holds on/off, whose words (both, the agent, you) and the size" },
];

/** A choice beside the stage it changes: the bar (with the menu's panel drawn open and still where it opens), or Settings' group. */
/** The menu's panel drawn open and still where the popover opens it (one open popover closes the next): centred over the caret,
 *  8px above it, the caret in its open look. */
function OpenPanel() {
  const t = translator();
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const frame = box.current?.parentElement, caret = frame?.querySelector(".captions-caret");
    if (!frame || !caret) return;
    caret.setAttribute("aria-expanded", "true");
    const outer = frame.getBoundingClientRect(), at = caret.getBoundingClientRect();
    setPlace({ position: "absolute", bottom: outer.bottom - at.top + 8, left: at.left + at.width / 2 - outer.left, transform: "translateX(-50%)", zIndex: 30 });
  }, []);
  return <div ref={box} style={place ?? { position: "absolute", visibility: "hidden" }}>
    <PopoverSurface label={t("captions.options")} className="captions-panel"><CaptionsPanel /></PopoverSurface>
  </div>;
}

function ChoiceFrame({ option, look, moment }: { option: ChoiceOption; look: CaptionsLook; moment: Moment }) {
  const t = translator();
  return (
    <section aria-label={option.name}>
      <Caption title={option.name} note={option.note} />
      <CaptionsChoiceScope look={option.choice}>
        <CaptionsLookScope look={look}>
          <div style={{ display: "grid", gridTemplateColumns: option.choice === "settings" ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
            <div style={{ position: "relative" }}>
              <LiveColumn moment={moment} height={440} />
              {option.choice === "menu" && <OpenPanel />}
            </div>
            {option.choice === "settings" && <Section id="call" title={t("settings.section.call")}><CaptionsSettings t={t} /></Section>}
          </div>
        </CaptionsLookScope>
      </CaptionsChoiceScope>
    </section>
  );
}

function Choices({ look }: { look: CaptionsLook }) {
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <ChoicesReset>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <div style={{ display: "grid", gap: 32 }}>
        {CHOICES.map((option) => <ChoiceFrame key={option.choice} option={option} look={look} moment={moment} />)}
      </div>
    </ChoicesReset>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Captions options",
  component: CallStage,
  tags: ["!autodocs"],
  // Each frame holds its own option: the page's root keeps today's (the toolbar's steps aside).
  parameters: { layout: "padded", captionsFrames: true, catalogue: { width: 900 } },
  globals: DESKTOP,
} satisfies Meta<typeof CallStage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every option side by side on a desktop's stage, one conversation playing in all of them: you speak, your turn is transcribed and
 *  sent, the agent answers, word by word, and so on. Pause holds every frame where it is. */
export const SideBySide: Story = { name: "Side by side · desktop, live", render: () => <EveryLook /> };

/** Every option on a phone's stage, one under the other, on one clock. */
export const SideBySidePhone: Story = { name: "Side by side · phone, live", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <EveryLook phone /> };

/** Each option held at four moments: your turn open (the pill), what you sent, the agent part-way through its reply, and later in a
 *  longer one (the page turned). Three options a page: a browser draws a dozen or so creatures at once (WebGL contexts). */
export const Moments: Story = { name: "Moments · Today, A, B", parameters: { catalogue: { width: 1300 } }, render: () => <Stills looks={OPTIONS.slice(0, 3)} /> };
export const MomentsMore: Story = { name: "Moments · C, D, E", parameters: { catalogue: { width: 1300 } }, render: () => <Stills looks={OPTIONS.slice(3)} /> };

export const Today: Story = { name: "Today · desktop", render: () => <OneLook look="current" /> };
export const TodayPhone: Story = { name: "Today · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="current" phone /> };
export const LowerThird: Story = { name: "A · Lower third · desktop", render: () => <OneLook look="lower-third" /> };
export const LowerThirdPhone: Story = { name: "A · Lower third · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="lower-third" phone /> };
export const Split: Story = { name: "B · Split · desktop", render: () => <OneLook look="split" /> };
export const SplitPhone: Story = { name: "B · Split · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="split" phone /> };
export const Karaoke: Story = { name: "C · Karaoke · desktop", render: () => <OneLook look="karaoke" /> };
export const KaraokePhone: Story = { name: "C · Karaoke · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="karaoke" phone /> };
export const Minimal: Story = { name: "D · Minimal · desktop", render: () => <OneLook look="minimal" /> };
export const MinimalPhone: Story = { name: "D · Minimal · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="minimal" phone /> };
export const Bubble: Story = { name: "E · Bubble · desktop", render: () => <OneLook look="bubble" /> };
export const BubblePhone: Story = { name: "E · Bubble · phone", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <OneLook look="bubble" phone /> };

/** How a person chooses (the second open decision): today's lone button; a caret beside it opening a panel over the bar (drawn open
 *  and still here, where it opens; the real caret in the bar opens the same); or Settings › Call › Captions. Each is live: pick
 *  "the agent" or "you", or a size, and the stage above changes at once (today's look; the toolbar's Captions switch steps aside
 *  here, so the look is today's). */
export const Choice: Story = { name: "Choice · how a person picks", render: () => <Choices look="current" /> };
