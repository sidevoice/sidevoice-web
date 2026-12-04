import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Segmented, Select, Switch } from "@sidevoice/ui/primitives";
import { CallCard, SIDE_PANEL, sideFor } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallCommand, CallControlsHost, CallControlsState } from "./host";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { CARD_WIDTHS, FLOATING_CARD_KEY, setFloatingCard, type CardSize } from "../state/floating-card";
import { CARD_MARGIN } from "./card-shell";
import { openNeed, openSide } from "./open-side";
import { setCaptions } from "../state/captions";
import { CARD_CONVERSATIONS, CARD_MUTED_MARKS, CARD_TRANSCRIPT, CardConversationsScope, CardMutedScope, CardTranscriptScope, type CardConversations, type CardMuted,
  type CardTranscript } from "../lib/card-avatar";
import { BEAT_LABEL, captionsFactsAt, useCaptionsLoop, type Moment } from "../journeys/captions-loop";
import { translator } from "../i18n/translator";

/* The floating card's avatar format: its controls on a ring round the creature, D3b's four over its head and four under it (decided,
 * operator 2026-12-04). Each frame is the real card (CallCard) in its window, on a host that plays the call back: Mute mutes, the
 * conversations switch, back to the call and the rest act on nothing here. At rest the creature alone (and its captions, and the muted
 * mark); point at the creature, Tab into a frame, or tap it, and the controls come out; leave, press Escape, or click or tap anywhere
 * outside, and they go.
 *
 * Decided and shown everywhere: the ring (D3b: the conversations' list, back to the call, the card's settings and × over the head; the
 * microphone, captions, skip and hang up under it); no tooltips; a control that is on wears the dock's colours; the captions are the
 * room's lower third, docked under the creature (over it where there is no room below), the person's pill centred under it wherever
 * it fits; what the ring opens opens beside the card, snug against it, the card's own panel (its left; its right at the screen's left
 * edge: try "No room on the left", or snap the desktop's card to the left); unreachable, the stage's WANTED poster in its place.
 *
 * Still open, as pickers at the top of the board and of the desktop:
 *   Transcript button — a button that opens the transcript beside the card, as the list: a fifth over the head, a fifth under it
 *     (beside captions), or in the card's settings' place (four and four kept).
 *   Conversations — the list's button (D3b's), a stack (faces overlapped in one pill that opens the list), or faces in one pill
 *     (each switching, the list's button at its end).
 *   Muted mark — where the crossed-out microphone sits at rest, on the creature or on the poster. Choosing one turns Muted on.
 * And the creature's state, to see each with everything: at rest, listening (your pill), talking (the conversation playing, captions
 * running), working, unreachable (WANTED), reconnecting. */

const NODE = "fp-nuc";
const key = (thread: string) => `${NODE}|${thread}`;
const TITLES = ["sidevoice-web", "brand/web", "landing", "docs", "mobile", "connector", "core", "desktop", "engine", "voice", "playground", "relay",
  "infrastructure", "release-notes", "onboarding", "pairing", "captions", "transcript", "settings", "crash-reports", "logs", "models", "updates",
  "permissions", "shortcuts", "agents", "machines", "telemetry", "website", "notes"];
/** `n` conversations, the call on the first: one can't receive, one has unread replies. Keyed as the room keys them (its node and its
 *  thread), so the creature's mood follows what the room below says of it (unreachable). */
const conversations = (n: number) => TITLES.slice(0, n).map((title, index) =>
  row(key("t-" + index), { title, selected: index === 0, reach: index === 2 ? "holding" : "listening", unread: index === 3 ? 1 : 0 }));
const person = (thread: string, title: string, offline = false) =>
  ({ thread_id: thread, title, available: !offline, reach: { state: offline ? "offline" : "listening" }, node: NODE, machine: { host: "NUC", id: "connector-nuc" }, harness: "claude-code" });
const people = (offline: boolean) => TITLES.slice(0, 5).map((title, index) => person("t-" + index, title, offline && index === 0));
/** The room behind every frame: the call on the first conversation; what is said on it follows the creature's state (stateFacts). */
const FACTS = {
  machinesReady: true, callNode: NODE, machineLinks: { [NODE]: { reach: "ok", via: "node" } },
  pairings: [{ fp: NODE, host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false }],
  roomBinding: { thread_id: "t-0", title: TITLES[0], binding_id: "b1" }, ws: {}, sessionId: "s1",
  people: people(false), now: 10_000,
};
/** The call's conversation at a moment of the loop. */
const captionsAt = (moment: Moment) => captionsFactsAt(key("t-0"), moment, [], TITLES[0]);
/** A moment held still: the agent's words up (what the still sheets show). */
const STILL: Moment = { round: 0, beat: "after", playing: false };

const LABEL: Record<CardTranscript, string> = { over: "Transcript a fifth over the head", under: "Transcript a fifth under it", gear: "Transcript in the settings' place (4 + 4)" };
const SHORT: Record<CardTranscript, string> = { over: "Over", under: "Under", gear: "Settings' place" };
/** The creature's state a frame shows (the room's facts and the call's as the app would say them). */
type CreatureState = "rest" | "listening" | "talking" | "working" | "unreachable" | "reconnecting";
const STATES: CreatureState[] = ["rest", "listening", "talking", "working", "unreachable", "reconnecting"];
const STATE_LABEL: Record<CreatureState, string> = { rest: "At rest", listening: "Listening", talking: "Talking", working: "Working", unreachable: "Unreachable", reconnecting: "Reconnecting" };
/** What the room says in each state: the mood the stage would show (its preview, the room's own projection where none), and what is said. */
const QUIET = { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null };
function stateFacts(state: CreatureState, moment: Moment): Record<string, unknown> {
  const said = state === "talking" ? captionsAt(moment) : state === "listening" ? captionsAt({ round: 0, beat: "listening", playing: true }) : { ...captionsAt(STILL), ...QUIET };
  const preview = state === "rest" ? { mood: "idle" } : state === "listening" ? { mood: "listening" } : state === "working" ? { mood: "working" } : null;
  return { ...said, avatarPreview: preview, people: people(state === "unreachable") };
}
const DISPLAY_LABEL: Record<CardConversations, string> = { list: "List button", stack: "Stack · faces overlapped in one pill", pill: "Faces in one pill" };
const MARK_LABEL: Record<CardMuted, string> = {
  foot: "At its feet (today)", "side-left": "Side · left", "side-right": "Side · right", "ring-left": "Ring · left (7:30)", "ring-right": "Ring · right",
  "ring-8": "Ring · 8 o'clock", "ring-9": "Ring · 9 o'clock", "ring-10": "Ring · 10 o'clock", "ring-8-in": "8 o'clock · inside the ring",
  "ring-8-out": "8 o'clock · outside the ring", "ring-8-small": "8 o'clock · smaller", tuck: "Tucked into its silhouette", pop: "8 o'clock · springs in",
};
const COUNTS = [2, 5, 12, 30] as const;
type Count = (typeof COUNTS)[number];
/** Each frame's place on the board at each size: room for the creature, its captions and its controls out (a list may spill over). */
const FRAME: Record<CardSize, { width: number; height: number }> = { s: { width: 280, height: 290 }, m: { width: 320, height: 340 }, l: { width: 370, height: 410 } };

/** What the call does for a command, as the app would answer it: mute, switch conversation; the rest acts on nothing here. */
function answer(state: CallControlsState, command: CallCommand): CallControlsState {
  if (command.command === "toggle-mute") return { ...state, call: { ...state.call, micEnabled: !state.call.micEnabled } };
  if (command.command === "select-participant") {
    const participants = state.call.participants.map((one) => ({ ...one, selected: one.threadId === command.threadId }));
    const chosen = participants.find((one) => one.selected);
    return { ...state, call: { ...state.call, participants, conversation: command.threadId, title: chosen?.title ?? state.call.title } };
  }
  return state;
}

interface Setup { muted: boolean; open: boolean; silent: boolean; low: boolean; noLeft: boolean; count: Count; state: CreatureState }
/** The simulated desktop's own say (OnADesktop): the room and the half the card is in, measured on its screen, and what the card
 *  asks of its window (its size, a drag). */
interface DesktopSay {
  room: NonNullable<CallControlsState["room"]>;
  place: NonNullable<CallControlsState["place"]>;
  layout(size: Parameters<CallControlsHost["layout"]>[0]): void;
  drag(phase: "start" | "move" | "end"): void;
}

/** The call's own fields while it can't reach the agent: unreachable says it in its mood, reconnecting in busy. */
const awayCall = (state: CreatureState) => ({ mood: state === "unreachable" ? "offline" as const : "idle" as const, busy: state === "reconnecting",
  busyReason: state === "reconnecting" ? "reconnecting" as const : null });

/** The room the board's switches say: low on the screen (no room below: what opens goes above), at its left edge (no room on the
 *  left: the side panel goes right); neither, none told (the host's old rule). */
const boardRoom = (low: boolean, noLeft: boolean) => low || noLeft ? { left: noLeft ? 0 : 400, right: 400, below: low ? 0 : 800, above: low ? 800 : 0 } : undefined;

/** A host that plays the call back to the card: it starts as the board says, follows the board's switches, and answers the card's
 *  buttons. */
function useCallHost({ muted, open, silent, low, noLeft, count, state }: Setup, desktop?: DesktopSay): CallControlsHost {
  const listeners = useRef(new Set<(state: CallControlsState) => void>());
  const current = useRef<CallControlsState>({
    call: cardSnapshot({ micEnabled: !muted, micSilent: silent, canSkip: true, participants: conversations(count), ...awayCall(state) }),
    level: 0, pointerInside: null, alwaysExpanded: open, muteShortcut: "⌃⌥M", room: desktop ? undefined : boardRoom(low, noLeft),
  });
  const publish = (next: CallControlsState) => { current.current = next; for (const listener of listeners.current) listener(next); };
  useEffect(() => { publish({ ...current.current, call: { ...current.current.call, micEnabled: !muted, micSilent: silent } }); }, [muted, silent]);
  useEffect(() => { publish({ ...current.current, alwaysExpanded: open }); }, [open]);
  useEffect(() => { publish({ ...current.current, call: { ...current.current.call, ...awayCall(state) } }); }, [state]);
  // The room: the board's switches, or on the simulated desktop its own, measured.
  const room = desktop ? JSON.stringify([desktop.room, desktop.place]) : null;
  useEffect(() => {
    if (room) { const [measured, place] = JSON.parse(room); publish({ ...current.current, room: measured, place }); return; }
    publish({ ...current.current, room: boardRoom(low, noLeft) });
  }, [low, noLeft, room]);
  const says = useRef(desktop);
  says.current = desktop;
  useEffect(() => {
    if (current.current.call.participants.length === count) return;
    const participants = conversations(count);
    publish({ ...current.current, call: { ...current.current.call, participants, conversation: participants[0].threadId, title: participants[0].title } });
  }, [count]);
  return useMemo<CallControlsHost>(() => ({
    subscribe: (listener) => { listeners.current.add(listener); listener(current.current); return () => { listeners.current.delete(listener); }; },
    run: (command) => publish(answer(current.current, command)),
    layout: (size) => says.current?.layout(size), drag: (phase) => says.current?.drag(phase),
  }), []);
}

function LiveCard({ desktop, ...setup }: Setup & { desktop?: DesktopSay }) {
  const host = useCallHost(setup, desktop);
  return <CallCard host={host} t={translator()} />;
}

/** The open choices a frame draws (each a Scope over the card, whatever the page's root says). */
interface Choices { transcript: CardTranscript; display: CardConversations; mark: CardMuted }

function Scoped({ transcript, display, mark, children }: Choices & { children: ReactNode }) {
  return <CardTranscriptScope look={transcript}><CardConversationsScope look={display}><CardMutedScope look={mark}>{children}</CardMutedScope></CardConversationsScope></CardTranscriptScope>;
}

/** A room of a frame's own, following the creature's state (and, talking, the loop's `moment`): unreachable, the room lists the call's
 *  conversation offline (its creature's mood follows). */
function useFrameRoom(moment: Moment, state: CreatureState) {
  const [store] = useState(() => { const store = createRoomStore(); store.patch({ ...FACTS, ...stateFacts(state, moment) } as never); return store; });
  useLayoutEffect(() => { store.patch(stateFacts(state, moment) as never); }, [store, moment, state]);
  const [layout] = useState(() => createCallLayoutStore(null));
  return { store, layout };
}

/** One frame: the card in its window, in one set of choices, on a room of its own; its window at the top of a box of fixed size,
 *  centred, so the board never moves as a card opens, grows or switches. Mounted once it is near the screen (a sheet holds many
 *  creatures). */
function Frame({ choices, size, label, moment, ...setup }: Setup & { choices: Choices; size: CardSize; label: string; moment: Moment }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const node = box.current;
    if (near || !node) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setNear(true); }, { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  const { store, layout } = useFrameRoom(moment, setup.state);
  // Beside the creature, the frame keeps room for the panel on the side it opens.
  const side = sideFor(boardRoom(setup.low, setup.noLeft), size);
  const width = FRAME[size].width + (side ? SIDE_PANEL[size] + 6 : 0);
  return (
    <div>
      <p className="catalogue-label">{label}</p>
      <div ref={box} style={{ position: "relative", width, height: FRAME[size].height } as CSSProperties}>
        {/* Beside the creature the window grows toward the panel's side, as the app grows it: the creature's column keeps its edge. */}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: side === "left" ? "flex-end" : side === "right" ? "flex-start" : "center", zIndex: 1 }}>
          {near && <RoomStoreContext.Provider value={store}>
            <CallLayoutContext.Provider value={layout}>
              <Scoped {...choices}><CardWindow><LiveCard {...setup} /></CardWindow></Scoped>
            </CallLayoutContext.Provider>
          </RoomStoreContext.Provider>}
        </div>
      </div>
    </div>
  );
}

/** The page's card preference at `size`, the format the avatar (put back after the story). */
function Sized({ size, children }: { size: CardSize; children: ReactNode }) {
  const [set, setSet] = useState(false);
  useLayoutEffect(() => { setFloatingCard({ format: "avatar", size }); setSet(true); }, [size]);
  return set ? children : null;
}

/** Every animation on the page played at `rate` while it is on, as Foundations/Motion's slow motion does: a transition started by
 *  a hover, a keyframe, all alike. */
function usePlaybackRate(rate: number) {
  useEffect(() => {
    if (typeof document.getAnimations !== "function") return;
    const all = () => document.getAnimations();
    if (rate === 1) { for (const animation of all()) animation.playbackRate = 1; return; }
    let frame = 0;
    const slow = () => { for (const animation of all()) if (animation.playbackRate !== rate) animation.playbackRate = rate; };
    const tick = () => { slow(); frame = requestAnimationFrame(tick); };
    document.addEventListener("transitionrun", slow);
    document.addEventListener("animationstart", slow);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("transitionrun", slow);
      document.removeEventListener("animationstart", slow);
      for (const animation of all()) animation.playbackRate = 1;
    };
  }, [rate]);
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(next: boolean): void }) {
  return <label className="catalogue-row" style={{ gap: 8, margin: 0 }}><Switch checked={checked} onChange={onChange} aria-label={label} /><span className="catalogue-label" style={{ margin: 0 }}>{label}</span></label>;
}

/** A picker with its name over it, for the board's top row. */
function Picker({ label, children }: { label: string; children: ReactNode }) {
  return <div style={{ display: "grid", gap: 4, justifyItems: "start" }}><span className="catalogue-label" style={{ margin: 0 }}>{label}</span>{children}</div>;
}

/** Captions on for the board while it shows (one setting for every card, as in the app); off again after. */
function useCaptionsWhile(on: boolean) {
  useEffect(() => { setCaptions(on); }, [on]);
  useEffect(() => () => setCaptions(false), []);
}

/** The conversation's loop and its Play / Pause, what is happening said beside it. */
function Playback({ playing, onToggle, moment }: { playing: boolean; onToggle(): void; moment: Moment }) {
  return (
    <div className="catalogue-row" style={{ gap: 8, alignItems: "center" }}>
      <Button size="sm" variant="secondary" onClick={onToggle}>{playing ? "Pause captions" : "Play captions"}</Button>
      <span className="catalogue-label" style={{ margin: 0 }} aria-live="polite">{BEAT_LABEL[moment.beat]}</span>
    </div>
  );
}

type Pick = "all" | CardTranscript;
type Rest = Omit<Choices, "transcript">;

/** The open choices and the creature's state, as pickers (the board's top row and the desktop's). */
function ChoicePickers({ pick, choices, set, state, setState, all = true }: { pick: Pick; choices: Rest; set(next: Partial<Rest> & { pick?: Pick }): void;
  state: CreatureState; setState(next: CreatureState): void; all?: boolean }) {
  return (
    <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
      <Picker label="Transcript button">
        <Segmented<Pick> label="Transcript button" value={pick} onChange={(next) => set({ pick: next })}
          items={[...(all ? [{ value: "all" as const, label: "All three" }] : []), ...CARD_TRANSCRIPT.map((value) => ({ value, label: SHORT[value] }))]} />
      </Picker>
      <Picker label="Conversations">
        <Segmented<CardConversations> label="Conversations" value={choices.display} onChange={(next) => set({ display: next })}
          items={CARD_CONVERSATIONS.map((value) => ({ value, label: DISPLAY_LABEL[value] }))} />
      </Picker>
      <Picker label="Muted mark">
        <Select aria-label="Muted mark" size="sm" value={choices.mark} onValueChange={(next) => set({ mark: next as CardMuted })} style={{ minWidth: 200 }}
          options={CARD_MUTED_MARKS.map((value) => ({ value, label: MARK_LABEL[value] }))} />
      </Picker>
      <Picker label="Creature state">
        <Segmented<CreatureState> label="Creature state" value={state} onChange={setState} items={STATES.map((value) => ({ value, label: STATE_LABEL[value] }))} />
      </Picker>
    </div>
  );
}

/** The pickers' state: the transcript button's place picked (or all three), the rest of the choices, Muted turned on with a mark. */
function useChoices(initial: Pick) {
  const [pick, setPick] = useState<Pick>(initial);
  const [choices, setChoices] = useState<Rest>({ display: "list", mark: "foot" });
  const [muted, setMuted] = useState(false);
  const set = (next: Partial<Rest> & { pick?: Pick }) => {
    if (next.pick) setPick(next.pick);
    if (next.mark) setMuted(true);
    setChoices((was) => ({ ...was, ...Object.fromEntries(Object.entries(next).filter(([name]) => name !== "pick")) }));
  };
  return { pick, choices, set, muted, setMuted };
}

/** The board: the transcript button's three places side by side (or the one picked, alone), live, the open choices and the creature's
 *  state at its top, captions on and a conversation playing. */
function Board() {
  const { pick, choices, set, muted, setMuted } = useChoices("all");
  const [state, setState] = useState<CreatureState>("talking");
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(5);
  const [captions, setCaptionsOn] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [open, setOpen] = useState(false);
  const [silent, setSilent] = useState(false);
  const [low, setLow] = useState(false);
  const [noLeft, setNoLeft] = useState(false);
  const [slow, setSlow] = useState(false);
  usePlaybackRate(slow ? 1 / 5 : 1);
  useCaptionsWhile(captions);
  const moment = useCaptionsLoop(playing);
  const frames: readonly CardTranscript[] = pick === "all" ? CARD_TRANSCRIPT : [pick];
  return (
    <div className="catalogue-stack" style={{ gap: 20, maxWidth: "none" }}>
      <ChoicePickers pick={pick} choices={choices} set={set} state={state} setState={setState} />
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations count" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        <Playback playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <Toggle label="Muted" checked={muted} onChange={setMuted} />
        <Toggle label="Mic silent" checked={silent} onChange={setSilent} />
        <Toggle label="Captions" checked={captions} onChange={setCaptionsOn} />
        <Toggle label="Hold open" checked={open} onChange={setOpen} />
        <Toggle label="No room below" checked={low} onChange={setLow} />
        <Toggle label="No room on the left" checked={noLeft} onChange={setNoLeft} />
        <Toggle label="Slow motion ×5" checked={slow} onChange={setSlow} />
      </div>
      <Sized size={size}>
        <div key={size} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
          {frames.map((transcript) => <Frame key={transcript} label={LABEL[transcript]} choices={{ transcript, ...choices }} size={size} moment={moment} muted={muted} open={open}
            silent={silent} low={low} noLeft={noLeft} count={count} state={state} />)}
        </div>
      </Sized>
    </div>
  );
}

const STILL_CHOICES = { display: "list", mark: "foot" } as const satisfies Rest;

/** The transcript button's three places at rest and open, mic on and muted, at one size: a still sheet to compare. */
function Sheet({ size }: { size: CardSize }) {
  useCaptionsWhile(true);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {CARD_TRANSCRIPT.map((transcript) => (
          <div key={transcript} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {([[false, false], [true, false], [false, true], [true, true]] as const).map(([muted, open]) => (
              <Frame key={String(muted) + open} label={`${LABEL[transcript]} · ${open ? "open" : "at rest"}${muted ? " · muted" : ""}`} choices={{ transcript, ...STILL_CHOICES }} size={size}
                moment={STILL} muted={muted} open={open} silent={false} low={false} noLeft={false} count={5} state="rest" />
            ))}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** Every conversations display with each transcript button place, the controls out (5 conversations). */
function Displays({ size }: { size: CardSize }) {
  useCaptionsWhile(false);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {CARD_CONVERSATIONS.map((display) => (
          <div key={display} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {CARD_TRANSCRIPT.map((transcript) => <Frame key={transcript} label={`${DISPLAY_LABEL[display]} · ${SHORT[transcript]}`} choices={{ transcript, ...STILL_CHOICES, display }} size={size}
              moment={STILL} muted={false} open silent={false} low={false} noLeft={false} count={5} state="rest" />)}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** Each conversations display with 2, 5, 12 and 30 conversations, the controls out: the list's button carries the count where some
 *  are not shown. */
function Counts({ size }: { size: CardSize }) {
  useCaptionsWhile(false);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {CARD_CONVERSATIONS.map((display) => (
          <div key={display} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
            {COUNTS.map((count) => <Frame key={count} label={`${DISPLAY_LABEL[display]} · ${count} conversations`} choices={{ transcript: "over", ...STILL_CHOICES, display }} size={size}
              moment={STILL} muted={false} open silent={false} low={false} noLeft={false} count={count} state="rest" />)}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** The muted mark's places, at rest, muted: on the creature, and on the WANTED poster (unreachable), each the same way on what is drawn. */
function Marks({ size }: { size: CardSize }) {
  useCaptionsWhile(false);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {(["rest", "unreachable"] as const).map((state) => (
          <div key={state} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {CARD_MUTED_MARKS.map((mark) => <Frame key={mark} label={`${MARK_LABEL[mark]} · ${STATE_LABEL[state].toLowerCase()}`} choices={{ transcript: "over", ...STILL_CHOICES, mark }} size={size}
              moment={STILL} muted open={false} silent={false} low={false} noLeft={false} count={5} state={state} />)}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** Unreachable (the WANTED poster in the creature's place) and reconnecting, at rest and open, muted and not. */
function DisconnectedSheet({ size }: { size: CardSize }) {
  useCaptionsWhile(false);
  return (
    <Sized size={size}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
        {([["unreachable", false, false], ["unreachable", true, false], ["unreachable", false, true], ["unreachable", true, true], ["reconnecting", false, false], ["reconnecting", true, true]] as const)
          .map(([state, muted, open]) => (
            <Frame key={state + muted + open} label={`${STATE_LABEL[state]}${muted ? " · muted" : ""} · ${open ? "open" : "at rest"}`} choices={{ transcript: "over", ...STILL_CHOICES }}
              size={size} moment={STILL} muted={muted} open={open} silent={false} low={false} noLeft={false} count={5} state={state} />
          ))}
      </div>
    </Sized>
  );
}

/** The simulated desktop's screens: a laptop's and two larger ones (CSS pixels), the taskbar's height off the work area. */
const SCREENS = { "1440x900": [1440, 900], "1280x800": [1280, 800], "1024x640": [1024, 640] } as const;
type Screen = keyof typeof SCREENS;
const TASKBAR = 44;
/** How far from the work area's edges a snap rests the creature. */
const SNAP_GAP = 16;
const SNAPS = [["tl", "Top left"], ["t", "Top"], ["tr", "Top right"], ["l", "Left"], ["c", "Centre"], ["r", "Right"], ["bl", "Bottom left"], ["b", "Bottom"], ["br", "Bottom right"]] as const;
type Snap = (typeof SNAPS)[number][0];
/** The creature's resting place kept inside a W × H work area with its window's shadow margin round it. */
const keepOn = (W: number, H: number, body: number, x: number, y: number) =>
  ({ x: Math.min(Math.max(CARD_MARGIN, x), W - body - CARD_MARGIN), y: Math.min(Math.max(CARD_MARGIN, y), H - body - CARD_MARGIN) });

/** The card on a simulated desktop (operator, 2026-12-04): a screen with a wallpaper and a taskbar, the real card in its window as
 *  the app places it — its creature resting where it was dropped or snapped, its window grown round it and moved in only where it
 *  would reach past the work area (the creature with it), the room above, below and to each side measured on this screen and told
 *  to the card (its captions go below unless there is no room: open-side.ts; the list too, or beside it on the side with room: the
 *  "List opens" picker). Drag the creature to move it; snap it to a corner, an edge or the centre; the screen clips what would
 *  fall off it, as a real one does. Captions on, a conversation playing. */
function Desktop() {
  const [screen, setScreen] = useState<Screen>("1440x900");
  const [W, H] = SCREENS[screen];
  const workH = H - TASKBAR;
  const { pick, choices, set, muted, setMuted } = useChoices("over");
  const transcript: CardTranscript = pick === "all" ? "over" : pick;
  const [state, setState] = useState<CreatureState>("talking");
  const [playing, setPlaying] = useState(true);
  const moment = useCaptionsLoop(playing);
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(5);
  const [captions, setCaptionsOn] = useState(true);
  const [open, setOpen] = useState(false);
  useCaptionsWhile(captions);
  const body = CARD_WIDTHS.avatar[size];
  // Where the creature rests (its box's top left on the screen), and what the card last asked of its window.
  const [rest, setRest] = useState({ x: W - body - SNAP_GAP - 120, y: SNAP_GAP + 80 });
  const [win, setWin] = useState<{ width: number; height: number; card: { x: number; y: number } } | null>(null);
  const snap = (to: Snap) => {
    const x = to.endsWith("l") ? SNAP_GAP : to.endsWith("r") ? W - body - SNAP_GAP : (W - body) / 2;
    const y = to.startsWith("t") ? SNAP_GAP : to.startsWith("b") ? workH - body - SNAP_GAP : (workH - body) / 2;
    setRest({ x: Math.round(x), y: Math.round(y) });
  };
  // A new screen or size keeps the creature inside the work area.
  // (The creature keeps its window's shadow margin from the edges, as the app's window does: the window never has to move it in.)
  const keep = (x: number, y: number) => keepOn(W, workH, body, x, y);
  useEffect(() => { setRest((now) => keepOn(W, workH, body, now.x, now.y)); }, [W, workH, body]);
  // The window round the creature, moved in where it would reach past the work area (as the app moves it).
  const card = win?.card ?? { x: CARD_MARGIN, y: CARD_MARGIN };
  const width = win?.width ?? body + 2 * CARD_MARGIN, height = win?.height ?? body + 2 * CARD_MARGIN;
  const wx = Math.min(Math.max(0, rest.x - card.x), Math.max(0, W - width));
  const wy = Math.min(Math.max(0, rest.y - card.y), Math.max(0, workH - height));
  // The room from the creature's resting box to the work area's edges, less the window's shadow margin; its half for the old rule.
  const room = { left: Math.max(0, rest.x - CARD_MARGIN), right: Math.max(0, W - rest.x - body - CARD_MARGIN),
    above: Math.max(0, rest.y - CARD_MARGIN), below: Math.max(0, workH - rest.y - body - CARD_MARGIN) };
  const place = { vertical: rest.y + body / 2 < workH / 2 ? "upper" as const : "lower" as const, horizontal: rest.x + body / 2 < W / 2 ? "left" as const : "right" as const };
  // A drag: the pointer's moves from where it was pressed, the creature following within the work area.
  const pointer = useRef({ x: 0, y: 0 });
  const dragFrom = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null);
  useEffect(() => {
    const track = (event: PointerEvent) => { pointer.current = { x: event.clientX, y: event.clientY }; };
    document.addEventListener("pointermove", track, true);
    document.addEventListener("pointerdown", track, true);
    return () => { document.removeEventListener("pointermove", track, true); document.removeEventListener("pointerdown", track, true); };
  }, []);
  const restNow = useRef(rest);
  restNow.current = rest;
  const desktop: DesktopSay = {
    room, place,
    layout: (next) => setWin((was) => {
      const made = { width: next.width, height: next.height, card: { x: next.card?.x ?? CARD_MARGIN, y: next.card?.y ?? CARD_MARGIN } };
      return was && JSON.stringify(was) === JSON.stringify(made) ? was : made;
    }),
    drag: (phase) => {
      if (phase === "start") dragFrom.current = { ...pointer.current, rx: restNow.current.x, ry: restNow.current.y };
      else if (phase === "move" && dragFrom.current) {
        const from = dragFrom.current;
        setRest(keep(from.rx + pointer.current.x - from.x, from.ry + pointer.current.y - from.y));
      } else dragFrom.current = null;
    },
  };
  const { store, layout } = useFrameRoom(moment, state);
  // What the card works out from the same room (open-side.ts, CallCard sideFor), said under the snaps.
  const opens = openSide(place, room, openNeed("avatar")) === "down" ? "below" : "above";
  const listOpens = "beside it, on its " + sideFor(room, size);
  return (
    <div className="catalogue-stack" style={{ gap: 14, maxWidth: "none" }}>
      <ChoicePickers pick={pick} choices={choices} set={set} state={state} setState={setState} all={false} />
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<Screen> label="Screen" value={screen} onChange={setScreen} items={(Object.keys(SCREENS) as Screen[]).map((value) => ({ value, label: value.replace("x", " × ") }))} />
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        <Toggle label="Muted" checked={muted} onChange={setMuted} />
        <Toggle label="Captions" checked={captions} onChange={setCaptionsOn} />
        <Toggle label="Hold open" checked={open} onChange={setOpen} />
        <Playback playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Snap to</span>
        {SNAPS.map(([to, name]) => <Button key={to} variant="secondary" size="sm" onClick={() => snap(to)}>{name}</Button>)}
        <span className="catalogue-label" style={{ margin: 0 }}>
          room ← {Math.round(room.left)} → {Math.round(room.right)} ↑ {Math.round(room.above)} ↓ {Math.round(room.below)} · captions open {opens} · the list opens {listOpens}
        </span>
      </div>
      <Sized size={size}>
        {/* The screen: a wallpaper, the taskbar, and the card's window over them; what falls off the screen is clipped, as on a real one. */}
        <div style={{ position: "relative", width: W, height: H, overflow: "hidden", borderRadius: 10, boxShadow: "0 0 0 1px rgb(0 0 0 / 18%), 0 18px 50px rgb(0 0 0 / 25%)",
          background: "radial-gradient(120% 90% at 20% 10%, #8fb9e8 0%, #6a7fc9 38%, #4b3f8f 70%, #2a2350 100%)" }}>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: TASKBAR, display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
            background: "rgb(20 18 32 / 72%)", backdropFilter: "blur(14px)" }}>
            {Array.from({ length: 7 }, (_, index) => <span key={index} style={{ width: 26, height: 26, borderRadius: 7, background: index === 3 ? "#f2c14e" : "rgb(255 255 255 / 22%)" }} />)}
          </div>
          <div style={{ position: "absolute", left: wx, top: wy, width, height }}>
            <RoomStoreContext.Provider value={store}>
              <CallLayoutContext.Provider value={layout}>
                <Scoped transcript={transcript} {...choices}>
                  <CardWindow><LiveCard desktop={desktop} muted={muted} open={open} silent={false} low={false} noLeft={false} count={count} state={state} /></CardWindow>
                </Scoped>
              </CallLayoutContext.Provider>
            </RoomStoreContext.Provider>
          </div>
        </div>
      </Sized>
    </div>
  );
}

const meta = {
  title: "Product/Call/Floating card · avatar options",
  tags: ["!autodocs"],
  // Every frame holds its own choices (Scopes): the page's root keeps today's.
  parameters: { layout: "padded", cardAvatarFrames: true },
  beforeEach: () => {
    const before = localStorage.getItem(FLOATING_CARD_KEY);
    setFloatingCard({ format: "avatar" });
    return () => { if (before === null) localStorage.removeItem(FLOATING_CARD_KEY); else localStorage.setItem(FLOATING_CARD_KEY, before); };
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Live, side by side: the transcript button's three places, the open choices at the top (transcript button, conversations, muted mark)
 *  and the creature's state, captions on and a conversation playing. Point at a creature (or Tab into a frame, or tap it) to bring its
 *  controls out; press them; click outside to put them away. */
export const SideBySide: Story = { name: "Ring · live", render: () => <Board /> };
/** The card on a simulated desktop: drag it, snap it to each corner and edge, and see where its controls, captions and lists open. */
export const OnADesktop: Story = { name: "On a desktop · drag and snap", parameters: { layout: "fullscreen" }, render: () => <div style={{ padding: 16 }}><Desktop /></div> };
/** Every conversations display with each transcript button place, the controls out. */
export const ConversationsDisplays: Story = { name: "Conversations display × transcript button", render: () => <Displays size="m" /> };
/** Each conversations display with 2, 5, 12 and 30 conversations, at M, S and L. */
export const Conversations: Story = { name: "Conversations · 2, 5, 12, 30", render: () => <Counts size="m" /> };
export const ConversationsSmall: Story = { name: "Conversations · small", render: () => <Counts size="s" /> };
export const ConversationsLarge: Story = { name: "Conversations · large", render: () => <Counts size="l" /> };
/** The smallest creature (120px; 24px buttons). */
export const Small: Story = { name: "Small · at rest and open", render: () => <Sheet size="s" /> };
/** The largest creature (220px; 40px buttons). */
export const Large: Story = { name: "Large · at rest and open", render: () => <Sheet size="l" /> };
/** Where the muted mark sits at rest, on the creature and on the poster; small, medium and large. */
export const MutedMarkSmall: Story = { name: "Muted mark · small", render: () => <Marks size="s" /> };
export const MutedMarkMedium: Story = { name: "Muted mark · medium", render: () => <Marks size="m" /> };
export const MutedMarkLarge: Story = { name: "Muted mark · large", render: () => <Marks size="l" /> };
/** The disconnected looks, unreachable and reconnecting, at rest and open. */
/** Unreachable (the WANTED poster) and reconnecting, at rest and open, muted and not, in each D3 variant. */
export const Disconnected: Story = { name: "Disconnected · WANTED poster", render: () => <DisconnectedSheet size="m" /> };
export const DisconnectedSmall: Story = { name: "Disconnected · small", render: () => <DisconnectedSheet size="s" /> };
