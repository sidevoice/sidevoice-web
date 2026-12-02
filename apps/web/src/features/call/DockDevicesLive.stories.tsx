import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Button, Segmented, Switch } from "@sidevoice/ui/primitives";
import { CallToolbar } from "./CallToolbar";
import { TurnPill } from "../conversation/TurnPill";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, desktopApp, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";
import { conversationKey } from "../../state/room-session-state.js";
import { DockDevicesScope, type DockDevices } from "../../lib/dock-devices";
import { LevelDisplayScope, type LevelDisplay } from "../../lib/level-display";
import { standInForAudio, startVoice, writeLevel, type MicrophoneAnswer, type VoiceDriver, type VoiceMoment } from "../../journeys/simulated-voice";
import "./call-view.css";
import "./stage-voice.css";

/* The dock's devices trigger (lib/dock-devices.ts) and where the microphone's level shows (lib/level-display.ts), LIVE: the room's
 * call bar exactly as the product draws it (CallToolbar: the microphone, its caret or badge, the panel it opens, ⋮), and over it the
 * person's turn bubble as the stage draws it (TurnPill), the level moving from a simulated voice — speech-like: phrases of
 * syllables with pauses between them, the same on every visit — or from this device's own microphone (through the host, the
 * call's own way). Still frames could not show the level (operator 2026-12-02: A, the small caret, looks good, but the
 * microphone's level must be seen moving to judge it).
 *
 * Today the level is drawn TWICE while the person speaks: in the bar (today's 44px button's five bars, or, with a caret, a badge
 * or ⋮, the accent disc behind the microphone's icon) and in the turn bubble on the stage (its microphone glyph and five bars
 * follow the voice too; the transcript's open turn is the same bubble). Each other level display draws it once:
 *   Disc in the mic — the disc behind the microphone's icon; the turn bubble's bars hold the brand mark's shape.
 *   Five bars at the mic — today's place: today's button keeps its bars; with a trigger option, a quiet meter of their own in
 *     the pill before the microphone. The turn bubble holds still.
 *   Turn bubble only — nothing in the bar; the bubble's bars follow the voice.
 * Every frame says which element shows the level; "Outline what shows the level" rings it. Where motion is reduced (the toolbar's
 * Motion: Still, or the system's setting) each option grows nothing and only brightens with the voice.
 *
 * The frames share one document: what the page finds by id is the first frame's (the panel opens beside its own trigger all the
 * same). The toolbar's "Dock devices" and "Level display" step aside here: each frame holds its own. */

const TRIGGERS: { look: DockDevices; name: string; short: string }[] = [
  { look: "current", name: "Today · 44px button", short: "Today" },
  { look: "caret", name: "A · small caret before the mic", short: "A" },
  { look: "badge", name: "B · caret badge on the mic", short: "B" },
  { look: "caret-end", name: "C · small caret after the mic", short: "C" },
  { look: "menu", name: "D · in the ⋮ menu", short: "D" },
];
const DISPLAYS: { look: LevelDisplay; name: string; short: string }[] = [
  { look: "current", name: "Today · bar and turn bubble (twice)", short: "Today (twice)" },
  { look: "disc", name: "Disc in the mic only", short: "Disc" },
  { look: "bars", name: "Five bars at the mic's start only", short: "Bars" },
  { look: "turn", name: "Turn bubble only (none in the bar)", short: "Turn bubble" },
];
const MOMENTS: { value: VoiceMoment; label: string }[] = [
  { value: "speaking", label: "Speaking" }, { value: "quiet", label: "Quiet" }, { value: "silent", label: "Silent" }, { value: "muted", label: "Muted" },
];

/** What shows the level for a trigger and a level display: in the bar (its bars or its disc) and/or the turn bubble. */
function shownBy(trigger: DockDevices, display: LevelDisplay): { bar: "bars" | "disc" | null; bubble: boolean } {
  const bar = display === "turn" ? null : display === "current" ? (trigger === "current" ? "bars" : "disc") : display;
  return { bar, bubble: display === "current" || display === "turn" };
}

/** The same in words, for the frame's caption. */
function shownWords(trigger: DockDevices, display: LevelDisplay): string {
  const { bar, bubble } = shownBy(trigger, display);
  const inBar = bar === "disc" ? "the disc behind the mic's icon" : bar === "bars" ? (trigger === "current" ? "the five bars in the 44px button" : "the five bars before the mic") : null;
  if (inBar && bubble) return `Shows the level TWICE: ${inBar} + the turn bubble's bars`;
  if (inBar) return `Shows the level: ${inBar} (the turn bubble holds still)`;
  return "Shows the level: the turn bubble's bars (nothing in the bar)";
}

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const DEVICES = { inputs: [{ id: "mic-a", label: "MacBook Pro Microphone" }, { id: "mic-b", label: "Jabra Evolve2 65" }],
  outputs: [{ id: "out-a", label: "MacBook Pro Speakers" }, { id: "out-b", label: "Jabra Evolve2 65" }], input: "mic-b", output: null, outputSelectable: true };
const voiceState = (microphone: "muted" | "live") => ({ listening: "listening", recognising: 0, playback: "idle", microphone });
const IN_CALL = { machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true, voiceState: voiceState("live"), audioDevices: DEVICES };
const THREAD = conversationKey(NUC.fp, "t-web");

/** The room's facts for a moment of the voice: the microphone on or off, giving sound or not, and the person's turn open while
 *  they speak (the stage's bubble, the transcript's open turn), as the runtime would record them. */
const momentFacts = (moment: VoiceMoment, open: boolean) => ({
  micEnabled: moment !== "muted", voiceState: voiceState(moment === "silent" ? "muted" : "live"),
  userLive: open, userTurn: open ? { id: "live", segment: "live", thread: THREAD } : null, pendingPhase: open ? "listening" : "",
});

/** The voice, driven while the story is up: its level written on every microphone pill in `target` (`--mic-level`, which the bar's
 *  level reads, on the pill as the runtime writes it: nothing else is styled again per reading) and given to the turn's bars
 *  (window.sidevoiceAudio), its reading shown in `readout`. Paused, the bar keeps the last reading and the turn's bars hold their
 *  shape. Started again (a hot reload), it goes on as the controls say. */
function useLiveVoice(target: RefObject<HTMLElement | null>, readout: RefObject<HTMLElement | null>) {
  const [moment, setMoment] = useState<VoiceMoment>("speaking");
  const [playing, setPlaying] = useState(true);
  const [open, setOpen] = useState(false);
  const [mic, setMic] = useState<MicrophoneAnswer | null>(null);
  const driver = useRef<VoiceDriver | null>(null);
  const paused = useRef(false);
  const now = useRef(moment);
  useEffect(() => {
    const voice = startVoice({
      moment: now.current, paused: paused.current,
      onLevel: (level) => {
        for (const pill of target.current?.querySelectorAll<HTMLElement>(".mic-control") ?? []) writeLevel(pill, level);
        if (readout.current) readout.current.textContent = level.toFixed(2);
      },
      onTurn: setOpen,
    });
    driver.current = voice;
    // Paused, the turn's bars are given silence: silence adds no column, so they hold what they drew.
    const giveBack = standInForAudio(() => (paused.current ? 0 : voice.level()));
    return () => { voice.stop(); giveBack(); driver.current = null; setOpen(false); };
  }, [target, readout]);
  return {
    moment, open, playing, mic,
    choose(next: VoiceMoment) { setMoment(next); now.current = next; driver.current?.set(next); },
    play(on: boolean) { setPlaying(on); paused.current = !on; driver.current?.pause(!on); },
    async microphone(on: boolean) {
      if (!on) { driver.current?.closeMicrophone(); setMic(null); return; }
      const answer = await driver.current?.microphone();
      if (answer !== "closed") setMic(answer ?? null);
    },
  };
}

type LiveVoice = ReturnType<typeof useLiveVoice>;

const MICROPHONE_WORDS: Record<MicrophoneAnswer, string> = {
  listening: "Your microphone: Speaking and Quiet both follow your voice; the turn opens while it hears you.",
  app: "The voice runs in an app here, which opens the microphone itself: the simulated voice goes on.",
  denied: "The microphone was refused (this page's permission, or the catalogue's frame): the simulated voice goes on.",
  unavailable: "No microphone could be opened here: the simulated voice goes on.",
};

/** The voice's controls: play or pause, what the voice is doing, this device's microphone, and the reading now. */
function VoiceControls({ voice, readout }: { voice: LiveVoice; readout: RefObject<HTMLOutputElement | null> }) {
  const listening = voice.mic === "listening";
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      <Button size="sm" variant="secondary" onClick={() => voice.play(!voice.playing)}>{voice.playing ? "Pause" : "Play"}</Button>
      <Segmented<VoiceMoment> label="The voice" size="sm" value={voice.moment} onChange={voice.choose} items={MOMENTS} />
      <Button size="sm" variant="secondary" onClick={() => void voice.microphone(!listening)}>{listening ? "Back to the simulated voice" : "Use my microphone"}</Button>
      <span className="catalogue-label">level <output ref={readout} style={{ fontVariantNumeric: "tabular-nums" }} />{voice.open ? " · turn open" : ""}</span>
      {voice.mic && <p className="catalogue-label" style={{ flexBasis: "100%", margin: 0 }}>{MICROPHONE_WORDS[voice.mic]}</p>}
    </div>
  );
}

/** Rings what shows the level in a frame (the frame's data-bar / data-bubble), when asked. */
const OUTLINE = `
.live-level[data-outline][data-bar="disc"] .mic-level-disc,
.live-level[data-outline][data-bar="bars"] #mic-control .mic-wave,
.live-level[data-outline][data-bubble] .turn-bars { outline: 2px dashed var(--sv-focus); outline-offset: 3px; border-radius: 6px; }
.live-level[data-outline][data-bar="disc"] .mic-level-disc { border-radius: 50%; }`;

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13, margin: 0 }}>{title}</h3>{note && <p className="catalogue-label" style={{ margin: 0 }}>{note}</p>}</>;
}

/** One frame: a stage's foot with the person's turn bubble while their turn is open, as the stage draws it, over the room's call bar
 *  (the dock), the trigger and the level display its own. */
function LiveFrame({ trigger, display, open, outline }: { trigger: DockDevices; display: LevelDisplay; open: boolean; outline: boolean }) {
  const { bar, bubble } = shownBy(trigger, display);
  const name = TRIGGERS.find((each) => each.look === trigger)!.name, level = DISPLAYS.find((each) => each.look === display)!.name;
  return (
    <section aria-label={`${name}, ${level}`} className="live-level" data-bar={bar ?? undefined} data-bubble={bubble || undefined} data-outline={outline || undefined}
      style={{ display: "grid", gap: 4, alignContent: "start" }}>
      <Caption title={`${name} · ${level}`} note={shownWords(trigger, display)} />
      <DockDevicesScope look={trigger}>
        <LevelDisplayScope look={display}>
          <div className="call-column" style={{ height: 250, borderRadius: 4, outline: "1px solid var(--sv-border)" }}>
            <section className="call-stage">
              <div className="stage-slot">
                <div className="stage-tile stage-empty">
                  {open && <div className="stage-voice" style={{ "--voice-top": "40px" } as CSSProperties}>
                    <TurnPill className="vcap card person pill" size="stage" phase="listening" />
                  </div>}
                </div>
              </div>
            </section>
            <CallToolbar />
          </div>
        </LevelDisplayScope>
      </DockDevicesScope>
    </section>
  );
}

type Choice<Value> = Value | "all";

/** Every frame live: the triggers and the level displays to compare (one, or all), the voice's controls over them. */
function LiveGrid() {
  const stores = useSeededStores(IN_CALL);
  const levels = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const voice = useLiveVoice(levels, readout);
  const [trigger, setTrigger] = useState<Choice<DockDevices>>("caret");
  const [display, setDisplay] = useState<Choice<LevelDisplay>>("all");
  const [outline, setOutline] = useState(false);
  useEffect(() => { stores.store.patch(momentFacts(voice.moment, voice.open) as never); }, [stores.store, voice.moment, voice.open]);
  const triggers = TRIGGERS.filter((each) => trigger === "all" || each.look === trigger);
  const displays = DISPLAYS.filter((each) => display === "all" || each.look === display);
  // Wide enough for the dock and the transcript's button beside it (with the bars before the microphone, the widest pill).
  const columns = triggers.length === 1 ? "repeat(auto-fill, minmax(560px, 1fr))" : `repeat(${triggers.length}, minmax(580px, 1fr))`;
  return (
    <RoomStoreContext.Provider value={stores.store}>
      <CallLayoutContext.Provider value={stores.layout}>
        <style>{OUTLINE}</style>
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gap: 10, position: "sticky", top: 0, zIndex: 40, padding: "8px 0", background: "var(--sv-bg)" }}>
            <VoiceControls voice={voice} readout={readout} />
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <span className="catalogue-label">Trigger</span>
              <Segmented<Choice<DockDevices>> label="Trigger" size="sm" value={trigger} onChange={setTrigger}
                items={[{ value: "all", label: "All" }, ...TRIGGERS.map((each) => ({ value: each.look, label: each.short }))]} />
              <span className="catalogue-label">Level shows in</span>
              <Segmented<Choice<LevelDisplay>> label="Level shows in" size="sm" value={display} onChange={setDisplay}
                items={[{ value: "all", label: "All" }, ...DISPLAYS.map((each) => ({ value: each.look, label: each.short }))]} />
              <span className="catalogue-label" id="live-outline-label">Outline what shows the level</span>
              <Switch size="sm" checked={outline} onChange={setOutline} aria-labelledby="live-outline-label" />
            </div>
          </div>
          <div ref={levels} style={{ display: "grid", gridTemplateColumns: columns, gap: "20px 24px", overflowX: "auto" }}>
            {displays.flatMap((level) => triggers.map((each) => (
              <LiveFrame key={`${level.look}-${each.look}`} trigger={each.look} display={level.look} open={voice.open} outline={outline} />
            )))}
          </div>
        </div>
      </CallLayoutContext.Provider>
    </RoomStoreContext.Provider>
  );
}

/** The desktop app with the microphone allowed: the room's microphone notices are drawn the same whatever the browser showing
 *  the catalogue allows. (It runs no voice of its own: "Use my microphone" opens this page's.) */
const microphoneApp = () => ({ ...desktopApp(), microphone: { state: async () => "granted", request: async () => "granted" } });
const ROOM = { ...BASE_FACTS, micEnabled: true, voiceState: voiceState("live"), audioDevices: DEVICES };

/** The whole room, live: the stage's own turn bubble (the person's turn opened on the call's conversation while they speak) and
 *  the dock, one trigger and one level display at a time. */
function LiveRoom({ height }: { height: number }) {
  const stores = useSeededStores(ROOM);
  const levels = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const voice = useLiveVoice(levels, readout);
  const [trigger, setTrigger] = useState<DockDevices>("caret");
  const [display, setDisplay] = useState<LevelDisplay>("current");
  useEffect(() => { stores.store.patch(momentFacts(voice.moment, voice.open) as never); }, [stores.store, voice.moment, voice.open]);
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 10 }}>
        <VoiceControls voice={voice} readout={readout} />
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <Segmented<DockDevices> label="Trigger" size="sm" value={trigger} onChange={setTrigger} items={TRIGGERS.map((each) => ({ value: each.look, label: each.short }))} />
          <Segmented<LevelDisplay> label="Level shows in" size="sm" value={display} onChange={setDisplay} items={DISPLAYS.map((each) => ({ value: each.look, label: each.short }))} />
        </div>
        <Caption title={`${TRIGGERS.find((each) => each.look === trigger)!.name} · ${DISPLAYS.find((each) => each.look === display)!.name}`} note={shownWords(trigger, display)} />
        <div ref={levels} style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>
          <DockDevicesScope look={trigger}>
            <LevelDisplayScope look={display}>
              <RoomPage facts={ROOM} height={height} stores={stores} />
            </LevelDisplayScope>
          </DockDevicesScope>
        </div>
      </div>
    </AppHost>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <p className="catalogue-label" style={{ maxWidth: 980, margin: "0 0 12px" }}>{children}</p>;
}

const meta = {
  title: "Product/Call/Dock devices · live",
  // A plain id: the title's middle dot would stay in the address.
  id: "product-call-dock-devices-live",
  component: App,
  tags: ["!autodocs"],
  // Each frame holds its own trigger and level display: the page's root keeps today's (the toolbar's step aside).
  parameters: { layout: "padded", dockDevicesFrames: true, levelDisplayFrames: true },
  globals: { viewport: { value: "desktop", isRotated: false } },
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The bar as the product draws it, live, with the turn bubble over it: pick a trigger (A, the small caret, by default) and compare
 *  where the level shows, or all of them at once. Rest on a caret to open its panel; ⋮ opens its menu (D's holds the panel). */
export const Live: Story = {
  name: "Side by side · live",
  render: () => <>
    <Lead>The level moves from a simulated voice (Pause holds a frame) or from your microphone. Today the level is drawn twice while you speak: in the bar and in the turn bubble. Each other row draws it once; the caption says where.</Lead>
    <LiveGrid />
  </>,
};

/** The whole desktop room, live: the stage's own turn bubble and the dock. */
export const Desktop: Story = {
  name: "Desktop room · live",
  render: () => <LiveRoom height={720} />,
};

/** The whole phone room, live: the tray takes the screen's width (its buttons down to 40px; a caret or a badge its touch size where
 *  the pointer is coarse). */
export const Phone: Story = {
  name: "Phone room · live",
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: () => <LiveRoom height={760} />,
};
