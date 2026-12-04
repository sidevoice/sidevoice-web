import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Button, Segmented } from "@sidevoice/ui/primitives";
import { CallToolbar } from "./CallToolbar";
import { TurnPill } from "../conversation/TurnPill";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, desktopApp, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";
import { conversationKey } from "../../state/room-session-state.js";
import { standInForAudio, startVoice, writeLevel, type MicrophoneAnswer, type VoiceDriver, type VoiceMoment } from "../../journeys/simulated-voice";
import "./call-view.css";
import "./stage-voice.css";

/* The room's call bar, the dock, LIVE: exactly as the product draws it (CallToolbar: the microphone's group — the devices' caret, the
 * level's meter, the microphone — captions, skip, the call, ⋮; the caret's panel), and over it the person's turn bubble as the stage
 * draws it (TurnPill), the meter moving from a simulated voice — speech-like: phrases of syllables with pauses between them, the
 * same on every visit — or from this device's own microphone (through the host, the call's own way). Decided (operator 2026-12-03):
 * A, the small caret before the microphone, and the meter, one thin bar snug against the microphone that fills with the voice; the
 * turn bubble's bars hold still while the person speaks (the level is drawn once, in the bar). The group is about as wide as the
 * call's button and never changes width: each frame measures the group and the dock as they are drawn and says if either ever
 * changed while it was up (speaking, quiet, hover, focus, the panel open, muted, silent). Where motion is reduced (the toolbar's
 * Motion: Still, or the system's setting) the meter does not fill, only brightens with the voice. */

const MOMENTS: { value: VoiceMoment; label: string }[] = [
  { value: "speaking", label: "Speaking" }, { value: "quiet", label: "Quiet" }, { value: "silent", label: "Silent" }, { value: "muted", label: "Muted" },
];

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

/** The voice, driven while the story is up: its level written on every microphone pill in `target` (`--mic-level`, which the meter
 *  reads, on the pill as the runtime writes it: nothing else is styled again per reading) and given to the page as the runtime's
 *  (window.sidevoiceAudio), its reading shown in `readout`. Paused, the meter keeps the last reading. Started again (a hot reload), it
 *  goes on as the controls say. */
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

/** The microphone's group (its pill), the call's button and the dock (the tray) in `frame`, measured as they are drawn: their width now,
 *  and whether the group or the dock ever changed while the frame was up (speaking, quiet, hover, focus, the panel open, muted,
 *  silent: they must not). */
function Widths({ frame }: { frame: RefObject<HTMLElement | null> }) {
  const [seen, setSeen] = useState<{ pill: [number, number]; dock: [number, number]; call: number } | null>(null);
  useEffect(() => {
    setSeen(null);
    const node = frame.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let pill: HTMLElement | null = null, dock: HTMLElement | null = null;
    const width = (node: Element | null | undefined) => Math.round((node?.getBoundingClientRect().width ?? 0) * 100) / 100;
    const take = () => {
      if (!pill?.isConnected || !dock?.isConnected) return;
      const p = width(pill), d = width(dock), call = width(dock.querySelector("#connect"));
      setSeen((was) => ({ pill: [Math.min(was?.pill[0] ?? p, p), Math.max(was?.pill[1] ?? p, p)], dock: [Math.min(was?.dock[0] ?? d, d), Math.max(was?.dock[1] ?? d, d)], call }));
    };
    const sizes = new ResizeObserver(take);
    // The bar may be drawn after the frame (the whole room), or drawn anew: measured whichever pill and dock it holds now.
    const bind = () => {
      const nextPill = node.querySelector<HTMLElement>(".mic-control"), nextDock = node.querySelector<HTMLElement>(".call-actions");
      if (nextPill === pill && nextDock === dock) return;
      sizes.disconnect();
      pill = nextPill; dock = nextDock;
      if (pill && dock) { sizes.observe(pill); sizes.observe(dock); take(); }
    };
    const drawn = new MutationObserver(bind);
    drawn.observe(node, { childList: true, subtree: true });
    bind();
    return () => { drawn.disconnect(); sizes.disconnect(); };
  }, [frame]);
  if (!seen) return null;
  const width = ([least, most]: [number, number]) => least === most ? `${least}px` : `${least}–${most}px CHANGED`;
  const steady = seen.pill[0] === seen.pill[1] && seen.dock[0] === seen.dock[1];
  return <p className="catalogue-label" data-widths={steady ? "steady" : "changed"} style={{ margin: 0, fontVariantNumeric: "tabular-nums", color: steady ? undefined : "var(--sv-danger-text, var(--sv-danger))" }}>
    mic group {width(seen.pill)} · call button {seen.call}px · dock {width(seen.dock)}{steady ? " · never changed" : ""}
  </p>;
}

/** The dock, live: a stage's foot with the person's turn bubble while their turn is open, as the stage draws it, over the room's call
 *  bar. */
function LiveDock() {
  const stores = useSeededStores(IN_CALL);
  const levels = useRef<HTMLElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const voice = useLiveVoice(levels, readout);
  useEffect(() => { stores.store.patch(momentFacts(voice.moment, voice.open) as never); }, [stores.store, voice.moment, voice.open]);
  return (
    <RoomStoreContext.Provider value={stores.store}>
      <CallLayoutContext.Provider value={stores.layout}>
        <div style={{ display: "grid", gap: 12, maxWidth: 720 }}>
          <VoiceControls voice={voice} readout={readout} />
          <section ref={levels} aria-label="The dock, live" style={{ display: "grid", gap: 4, alignContent: "start" }}>
            <Widths frame={levels} />
            <div className="call-column" style={{ height: 250, borderRadius: 4, outline: "1px solid var(--sv-border)" }}>
              <section className="call-stage">
                <div className="stage-slot">
                  <div className="stage-tile stage-empty">
                    {voice.open && <div className="stage-voice" style={{ "--voice-top": "40px" } as CSSProperties}>
                      <TurnPill className="vcap card person pill" size="stage" phase="listening" />
                    </div>}
                  </div>
                </div>
              </section>
              <CallToolbar />
            </div>
          </section>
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
 *  the dock. */
function LiveRoom({ height }: { height: number }) {
  const stores = useSeededStores(ROOM);
  const levels = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const voice = useLiveVoice(levels, readout);
  useEffect(() => { stores.store.patch(momentFacts(voice.moment, voice.open) as never); }, [stores.store, voice.moment, voice.open]);
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 10 }}>
        <VoiceControls voice={voice} readout={readout} />
        <Widths frame={levels} />
        <div ref={levels} style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>
          <RoomPage facts={ROOM} height={height} stores={stores} />
        </div>
      </div>
    </AppHost>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <p className="catalogue-label" style={{ maxWidth: 980, margin: "0 0 12px" }}>{children}</p>;
}

const meta = {
  title: "Product/Call/Dock · live",
  // A plain id: the title's middle dot would stay in the address.
  id: "product-call-dock-live",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: { viewport: { value: "desktop", isRotated: false } },
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The bar as the product draws it, live, with the turn bubble over it. Rest on the caret to open its panel; ⋮ opens its menu. */
export const Live: Story = {
  name: "Dock · live",
  render: () => <>
    <Lead>The meter moves from a simulated voice (Pause holds a frame) or from your microphone. Rest the pointer on the caret, or Tab to it, while it speaks: the group keeps its width, and the line above the frame says so.</Lead>
    <LiveDock />
  </>,
};

/** The whole desktop room, live: the stage's own turn bubble and the dock. */
export const Desktop: Story = {
  name: "Desktop room · live",
  render: () => <LiveRoom height={720} />,
};

/** The whole phone room, live: the tray takes the screen's width (its buttons down to 40px; the caret its touch size where the pointer
 *  is coarse). */
export const Phone: Story = {
  name: "Phone room · live",
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: () => <LiveRoom height={760} />,
};
