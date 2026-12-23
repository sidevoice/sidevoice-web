// As the app loads them (src/main.tsx); then this page's own.
import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../styles/app.css";
import "../features/call/call-view.css";
import "./pill.css";
import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { startInputModality } from "@sidevoice/ui";
import { Button, Heading, Segmented, Switch, Text } from "@sidevoice/ui/primitives";
import { setUiLanguage, translator } from "../i18n/translator";
import { setThemePreference, startPageTheme } from "../lib/theme";
import { startMotion } from "../lib/motion";
import { RoomProvider } from "../app/RoomProvider";
import { CallStage } from "../features/call/CallStage";
import { TranscriptWindow } from "../transcript-window/TranscriptWindow";
import { CallCard } from "../call-controls/CallCard";
import { CardWindow } from "../call-controls/CallCard.stories";
import { CARD_MARGIN } from "../call-controls/card-shell";
import type { CallControlsHost, CallControlsState } from "../call-controls/host";
import { cardSnapshot, row } from "../test/call-card";
import { CARD_FORMATS, CARD_WIDTHS, setFloatingCard, type CardFormat } from "../state/floating-card";
import { setCaptions } from "../state/captions";
import { createRoomStore } from "../state/room-store";
import { createCallLayoutStore } from "../state/call-layout";
import { speechLevels, standInForAudio, startVoice, type MicrophoneAnswer, type VoiceDriver } from "../journeys/simulated-voice";
import { setTurnLook, setTurnSpeed, type TurnLook } from "../features/conversation/turn-look";
import { AGENT, LISTENING_MS, THREAD, usePillLoop } from "./pill-loop";

/* TEMPORARY (pill.html): the person's pill in its two looks (features/conversation/turn-look.ts), in the three places it lives, as
 * the app draws them: the room's stage, the transcript and the desktop's floating card, on one room played by one clock
 * (pill-loop.ts). The voice is a simulated one, or this device's microphone, which only moves the lines: nothing is recorded or
 * sent. It goes, with the look that loses, once one is picked. */

const SLOW = 0.3;
const card = new URLSearchParams(location.search).get("card");
const FORMAT: CardFormat = (CARD_FORMATS as readonly string[]).includes(card ?? "") ? card as CardFormat : "avatar";

const NODE = THREAD.split("|")[0], CONVERSATION = THREAD.split("|")[1];
const ROOM = {
  machinesReady: true, callNode: NODE, machineLinks: { [NODE]: { reach: "ok", via: "node" } },
  pairings: [{ fp: NODE, host: "Casa", urls: [], device_id: "d-casa", paired_at: 1_700_000_000, revoked: false }],
  people: [{ thread_id: CONVERSATION, title: AGENT, available: true, reach: { state: "listening" }, node: NODE, machine: { host: "Casa", id: "c-casa" } }],
  roomBinding: { thread_id: CONVERSATION, title: AGENT, binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true,
  voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone: "live" },
};

/** Moments of a simulated voice from which it is still talking `ms` later: a turn ends on words, not in a pause. */
function endingInWords(speech: (time: number) => number, ms: number): number[] {
  const at: number[] = [];
  for (let from = 0; from < 12_000; from += 100) {
    if (speech(from) < 0.1 && [0, 80, 160, 240, 320].every((back) => speech(from + ms - back) > 0.4)) at.push(from);
  }
  return at.length ? at : [0];
}

/** The level the lines follow: a simulated voice while the person speaks (at the page's speed), or the microphone's. */
function useVoice(speaking: boolean, speed: number) {
  const [mic, setMic] = useState<MicrophoneAnswer | null>(null);
  const now = useRef({ speaking, speed, mic: false });
  now.current = { speaking, speed, mic: mic === "listening" };
  const driver = useRef<VoiceDriver | null>(null);
  useEffect(() => {
    const speech = speechLevels(11);
    const starts = endingInWords(speech, LISTENING_MS);
    let clock = 0, turns = 0, talked = false, last = performance.now();
    const voice = driver.current = startVoice({ moment: "quiet", onLevel: () => {}, onTurn: () => {} });
    const giveBack = standInForAudio(() => {
      const at = performance.now(), { speaking: talking, speed: rate, mic: own } = now.current;
      if (talking && !talked) clock = starts[(turns++ * 3) % starts.length]; else if (talking) clock += Math.min(100, at - last) * rate;
      talked = talking;
      last = at;
      return own ? voice.level() : talking ? speech(clock) : 0;
    });
    return () => { voice.stop(); giveBack(); };
  }, []);
  return {
    mic,
    async own(on: boolean) {
      if (!on) { driver.current?.closeMicrophone(); driver.current?.set("quiet"); setMic(null); return; }
      driver.current?.set("speaking");
      const answer = await driver.current?.microphone();
      if (answer && answer !== "closed") setMic(answer);
      if (answer !== "listening") driver.current?.set("quiet");
    },
  };
}

/** What moves by itself in the three places goes at the page's speed: every animation of the pill and of what it becomes. */
function useSpeed(speed: number) {
  useEffect(() => {
    setTurnSpeed(speed);
    let frame = 0;
    const apply = () => {
      for (const one of document.getAnimations()) {
        const target = (one.effect as KeyframeEffect | null)?.target;
        if (target?.closest(".turn-mark, .turn-pill, [data-handed], .turn-ghost, .vcap, .chat-message-row") && one.playbackRate !== speed) one.playbackRate = speed;
      }
      if (speed !== 1) frame = requestAnimationFrame(apply);
    };
    apply();
    return () => cancelAnimationFrame(frame);
  }, [speed]);
}

/** The desktop's wallpaper: what is said has to read over any. */
type Wall = "light" | "dark" | "busy";
const wallAsked = new URLSearchParams(location.search).get("wall");

/** A computer's screen with the floating card on it, its creature resting in one place and its window grown round it, as the app does. */
function OnADesktop({ wall, cancel }: { wall: Wall; cancel(): void }) {
  const screen = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const node = screen.current!;
    const read = () => setSize({ w: node.clientWidth, h: node.clientHeight - 40 });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const [win, setWin] = useState({ width: 0, height: 0, x: CARD_MARGIN, y: CARD_MARGIN });
  const wide = Math.min(CARD_WIDTHS[FORMAT].m, size.w - 2 * CARD_MARGIN), tall = FORMAT === "pip" ? wide * 0.72 : FORMAT === "card" ? 90 : wide;
  const rest = { x: Math.max(CARD_MARGIN, (size.w - wide) * 0.5), y: Math.max(CARD_MARGIN, size.h * (FORMAT === "pip" ? 0.22 : 0.5)) };
  const room = { left: Math.round(rest.x - CARD_MARGIN), right: Math.round(size.w - rest.x - wide - CARD_MARGIN), above: Math.round(rest.y - CARD_MARGIN), below: Math.round(size.h - rest.y - tall - CARD_MARGIN) };
  const listeners = useRef(new Set<(state: CallControlsState) => void>());
  const state = useRef<CallControlsState>({ call: cardSnapshot({ participants: [row(THREAD, { title: AGENT, selected: true })] }), level: 0, pointerInside: null, alwaysExpanded: false, muteShortcut: "", room });
  const cancelled = useRef(cancel);
  cancelled.current = cancel;
  const told = JSON.stringify(room);
  useEffect(() => { state.current = { ...state.current, room: JSON.parse(told) }; for (const listener of listeners.current) listener(state.current); }, [told]);
  const host = useMemo<CallControlsHost>(() => ({
    subscribe: (listener) => { listeners.current.add(listener); listener(state.current); return () => { listeners.current.delete(listener); }; },
    run: (command) => { if (command.command === "cancel-input") cancelled.current(); }, drag: () => {},
    layout: (next) => setWin((was) => { const made = { width: next.width, height: next.height, x: next.card?.x ?? CARD_MARGIN, y: next.card?.y ?? CARD_MARGIN }; return JSON.stringify(was) === JSON.stringify(made) ? was : made; }),
  }), []);
  const left = Math.min(Math.max(0, rest.x - win.x), Math.max(0, size.w - win.width)), top = Math.max(0, rest.y - win.y);
  return (
    <div ref={screen} className="pill-frame pill-desktop" data-wall={wall}>
      <div className="pill-window" aria-hidden="true">{[34, 78, 70, 82, 58, 74, 40].map((width, i) => <span key={i} style={{ width: `${width}%` }} />)}</div>
      <div className="pill-taskbar" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} />)}</div>
      {size.w > 0 && <div style={{ position: "absolute", left, top, width: win.width || undefined, height: win.height || undefined }}><CardWindow><CallCard host={host} t={translator()} /></CardWindow></div>}
    </div>
  );
}

function Place({ title, control, children }: { title: string; control?: ReactNode; children: ReactNode }) {
  return <section className="pill-place" aria-label={title}><header><Text size="sm" tone="muted">{title}</Text>{control}</header>{children}</section>;
}

function PillPage() {
  const [look, setLook] = useState<TurnLook>("a");
  const [slow, setSlow] = useState(false);
  const speed = slow ? SLOW : 1;
  const [wall, setWall] = useState<Wall>(wallAsked === "dark" || wallAsked === "busy" ? wallAsked : "light");
  const [byHand, setByHand] = useState(false);
  const loop = usePillLoop(byHand, speed);
  const voice = useVoice(loop.beat === "listening", speed);
  const [store] = useState(() => { const made = createRoomStore(); made.patch({ ...ROOM, ...loop.facts } as never); return made; });
  const [layout] = useState(() => createCallLayoutStore(null));
  useLayoutEffect(() => { store.patch(loop.facts as never); }, [store, loop.facts]);
  useSpeed(speed);
  const cancel = useRef(loop.cancel);
  cancel.current = loop.cancel;
  useLayoutEffect(() => { window.sidevoiceActions = { cancelInput: async () => cancel.current() } as unknown as typeof window.sidevoiceActions; }, []);
  // The turn the loop takes back: the stage's × is pressed, as a person presses it.
  useEffect(() => {
    if (!loop.cancels) return;
    const timer = setTimeout(() => {
      const button = document.querySelector<HTMLButtonElement>(".stage-captions .turn-cancel");
      button?.animate([{ transform: "none" }, { transform: "scale(.8)" }, { transform: "none" }], { duration: 260 / speed });
      setTimeout(() => button?.click(), 200 / speed);
    }, 1900 / speed);
    return () => clearTimeout(timer);
  }, [loop.cancels, speed]);
  const t = translator();
  return (
    <RoomProvider store={store} layout={layout} runtime={false}>
      <main className="pill-page">
        <header className="pill-bar">
          <Heading level={1} size="md">Tu voz y su texto</Heading>
          <Segmented<TurnLook> label="Opción" value={look} onChange={(next) => { setLook(next); setTurnLook(next); }} items={[{ value: "a", label: "A · Cinco rayas" }, { value: "b", label: "B · Micrófono y onda" }]} />
          <Segmented<"loop" | "mic"> label="Voz" value={byHand ? "mic" : "loop"} onChange={(next) => { const own = next === "mic"; setByHand(own); void voice.own(own); if (own && loop.beat !== "listening") loop.restart(); }}
            items={[{ value: "loop", label: "Automático" }, { value: "mic", label: "Con mi micrófono" }]} />
          {byHand && <Button size="sm" variant="primary" disabled={loop.beat !== "listening"} onClick={loop.send}>Enviar</Button>}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Switch checked={slow} onChange={setSlow} aria-label="Cámara lenta" /><Text as="span" size="sm">Cámara lenta</Text></label>
          <Text size="sm" tone="muted">{voice.mic && voice.mic !== "listening" ? "No se ha podido abrir el micrófono: sigue la voz simulada." : byHand ? "Habla y pulsa Enviar. Tu voz solo mueve las rayas: no se graba ni se envía." : ""}</Text>
        </header>
        <div className="pill-places">
          <Place title="En la llamada"><div className="pill-frame"><div className="call-column"><CallStage /></div></div></Place>
          <Place title="En el transcript"><div className="pill-frame"><TranscriptWindow onClose={() => {}} t={t} /></div></Place>
          <Place title="En la tarjeta flotante" control={<Segmented<Wall> label="Fondo" size="sm" value={wall} onChange={setWall} items={[{ value: "light", label: "Claro" }, { value: "dark", label: "Oscuro" }, { value: "busy", label: "Recargado" }]} />}><OnADesktop wall={wall} cancel={() => cancel.current()} /></Place>
        </div>
      </main>
    </RoomProvider>
  );
}

setThemePreference("light");
setUiLanguage("es");
setCaptions(true);
setFloatingCard({ format: FORMAT, size: "m" });
startPageTheme();
startMotion();
startInputModality();
createRoot(document.getElementById("root")!).render(<PillPage />);
