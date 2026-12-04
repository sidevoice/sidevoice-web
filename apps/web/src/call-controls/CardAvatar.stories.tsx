import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Button, Segmented, Switch } from "@sidevoice/ui/primitives";
import { CallCard, sideFor } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallCommand, CallControlsHost, CallControlsState } from "./host";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { CARD_WIDTHS, FLOATING_CARD_KEY, setFloatingCard, type CardSize } from "../state/floating-card";
import { CARD_MARGIN } from "./card-shell";
import { openNeed, openSide } from "./open-side";
import { setCaptions } from "../state/captions";
import { TranscriptWindow } from "../transcript-window/TranscriptWindow";
import { BEAT_LABEL, captionsFactsAt, useCaptionsLoop, type Moment } from "../journeys/captions-loop";
import { translator } from "../i18n/translator";

/* The desktop floating card's avatar format, as decided (operator, 2026-12-04): its controls on a ring round the creature — the
 * conversations' list (the rail's count on its corner), back to the call, the card's settings and × over its head; the microphone,
 * captions, skip, the transcript's own window and hang up under it —, no tooltips, the dock's colours for what is on; the list opens
 * beside the card, snug, the card's own panel (on its left; on its right at the screen's left edge); the captions are the room's lower
 * third, the person's pill centred under the creature wherever it fits; muted, a crossed-out microphone at its feet; unreachable, the
 * stage's WANTED poster in its place. Each story is the real card (CallCard) on a host that plays the call back: Mute mutes, the
 * conversations switch, the transcript button opens its window (on the desktop), the rest acts on nothing here. Point at the creature,
 * Tab into it, or tap it, and the ring comes out; leave, press Escape, or click outside, and it goes. */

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
const COUNTS = [2, 5, 12, 30] as const;
type Count = (typeof COUNTS)[number];

/** What the call does for a command, as the app would answer it: mute, switch conversation; the rest acts on nothing here. */
function answer(state: CallControlsState, command: CallCommand): CallControlsState {
  if (command.command === "toggle-mute") return { ...state, call: { ...state.call, micEnabled: !state.call.micEnabled } };
  if (command.command === "select-participant") {
    const participants = state.call.participants.map((one) => ({ ...one, selected: one.threadId === command.threadId }));
    const chosen = participants.find((one) => one.selected);
    return { ...state, call: { ...state.call, participants, conversation: command.threadId, title: chosen?.title ?? state.call.title } };
  }
  if (command.command === "toggle-transcript") return { ...state, transcript: { open: !state.transcript?.open } };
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
    // The transcript's own window: offered, closed (its button on the ring toggles it).
    transcript: { open: false },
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

/** A room of a frame's own, following the creature's state (and, talking, the loop's `moment`): unreachable, the room lists the call's
 *  conversation offline (its creature's mood follows). */
function useFrameRoom(moment: Moment, state: CreatureState) {
  const [store] = useState(() => { const store = createRoomStore(); store.patch({ ...FACTS, ...stateFacts(state, moment) } as never); return store; });
  useLayoutEffect(() => { store.patch(stateFacts(state, moment) as never); }, [store, moment, state]);
  const [layout] = useState(() => createCallLayoutStore(null));
  return { store, layout };
}

/** The page's card preference at `size`, the format the avatar (put back after the story). */
function Sized({ size, children }: { size: CardSize; children: ReactNode }) {
  const [set, setSet] = useState(false);
  useLayoutEffect(() => { setFloatingCard({ format: "avatar", size }); setSet(true); }, [size]);
  return set ? children : null;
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

/** A window on the simulated desktop the person moves by its head and resizes by its corner, kept on the screen (the transcript's, as
 *  the app will draw it). */
function MovableWindow({ screen, start, children }: { screen: { width: number; height: number }; start: { x: number; y: number; width: number; height: number };
  children: ReactNode }) {
  const [box, setBox] = useState(start);
  const grab = useRef<{ x: number; y: number; box: typeof box; mode: "move" | "size" } | null>(null);
  const keep = (next: typeof box) => {
    const width = Math.max(260, Math.min(next.width, screen.width)), height = Math.max(220, Math.min(next.height, screen.height));
    return { width, height, x: Math.min(Math.max(0, next.x), screen.width - width), y: Math.min(Math.max(0, next.y), screen.height - height) };
  };
  const down = (mode: "move" | "size") => (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button > 0 || (mode === "move" && (event.target as Element).closest("button"))) return;
    grab.current = { x: event.clientX, y: event.clientY, box, mode };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };
  const move = (event: ReactPointerEvent<HTMLElement>) => {
    const from = grab.current;
    if (!from) return;
    const dx = event.clientX - from.x, dy = event.clientY - from.y;
    setBox(keep(from.mode === "move" ? { ...from.box, x: from.box.x + dx, y: from.box.y + dy } : { ...from.box, width: from.box.width + dx, height: from.box.height + dy }));
  };
  const up = () => { grab.current = null; };
  return (
    <div style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height, borderRadius: 12, overflow: "hidden", zIndex: 5,
      boxShadow: "0 0 0 1px rgb(42 26 64 / 16%), 0 18px 44px rgb(20 12 40 / 35%)" }}
      onPointerDown={(event) => { if ((event.target as Element).closest(".transcript-head")) down("move")(event); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {children}
      <span aria-hidden="true" onPointerDown={down("size")} onPointerMove={move} onPointerUp={up}
        style={{ position: "absolute", right: 0, bottom: 0, width: 16, height: 16, cursor: "nwse-resize", background: "linear-gradient(135deg, transparent 50%, rgb(42 26 64 / 28%) 50%)" }} />
    </div>
  );
}

/** The card, live, alone: its state picked, a conversation playing; the transcript button toggles (its window is the desktop story's). */
function LiveCard() {
  const [state, setState] = useState<CreatureState>("talking");
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(5);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptionsOn] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [open, setOpen] = useState(false);
  const [low, setLow] = useState(false);
  const [noLeft, setNoLeft] = useState(false);
  useCaptionsWhile(captions);
  const moment = useCaptionsLoop(playing);
  return (
    <div className="catalogue-stack" style={{ gap: 18, maxWidth: "none" }}>
      <Picker label="Creature state">
        <Segmented<CreatureState> label="Creature state" value={state} onChange={setState} items={STATES.map((value) => ({ value, label: STATE_LABEL[value] }))} />
      </Picker>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        <Playback playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <Toggle label="Muted" checked={muted} onChange={setMuted} />
        <Toggle label="Captions" checked={captions} onChange={setCaptionsOn} />
        <Toggle label="Hold open" checked={open} onChange={setOpen} />
        <Toggle label="No room below" checked={low} onChange={setLow} />
        <Toggle label="No room on the left" checked={noLeft} onChange={setNoLeft} />
      </div>
      <Sized size={size}>
        <LiveFrame key={size} size={size} moment={moment} setup={{ muted, open, silent: false, low, noLeft, count, state }} />
      </Sized>
    </div>
  );
}

/** One card in its window on a room of its own; its window grows toward the list's side, as the app grows it. */
function LiveFrame({ size, moment, setup }: { size: CardSize; moment: Moment; setup: Setup }) {
  const { store, layout } = useFrameRoom(moment, setup.state);
  const host = useCallHost(setup);
  const side = sideFor(boardRoom(setup.low, setup.noLeft), size);
  return (
    <div style={{ position: "relative", width: 720, height: 460 }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: side === "left" ? "flex-end" : "flex-start", paddingInline: 120 }}>
        <RoomStoreContext.Provider value={store}>
          <CallLayoutContext.Provider value={layout}>
            <CardWindow><CallCard host={host} t={translator()} /></CardWindow>
          </CallLayoutContext.Provider>
        </RoomStoreContext.Provider>
      </div>
    </div>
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
 *  to the card (its captions go below unless there is no room: open-side.ts; its list beside it, on the side with room). Its ring's
 *  transcript button opens the transcript's own window, as the app will (drag it by its head, resize it by its corner, close it by its
 *  × or the button again). Drag the creature to move it; snap it to a corner, an edge or the centre; the screen clips what would fall
 *  off it, as a real one does. Captions on, a conversation playing; the creature's state at the top. */
function Desktop() {
  const [screen, setScreen] = useState<Screen>("1440x900");
  const [W, H] = SCREENS[screen];
  const workH = H - TASKBAR;
  const [muted, setMuted] = useState(false);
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
  const host = useCallHost({ muted, open, silent: false, low: false, noLeft: false, count, state }, desktop);
  // The transcript's window: shown while the host says so; where it stands and how big, the person's (it starts beside the card).
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  useEffect(() => host.subscribe((now) => setTranscriptOpen(!!now.transcript?.open)), [host]);
  const t = translator();
  // What the card works out from the same room (open-side.ts, CallCard sideFor), said under the snaps.
  const opens = openSide(place, room, openNeed("avatar")) === "down" ? "below" : "above";
  const listOpens = "beside it, on its " + sideFor(room, size);
  return (
    <div className="catalogue-stack" style={{ gap: 14, maxWidth: "none" }}>
      <Picker label="Creature state">
        <Segmented<CreatureState> label="Creature state" value={state} onChange={setState} items={STATES.map((value) => ({ value, label: STATE_LABEL[value] }))} />
      </Picker>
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
                <CardWindow><CallCard host={host} t={t} /></CardWindow>
              </CallLayoutContext.Provider>
            </RoomStoreContext.Provider>
          </div>
          {transcriptOpen && <RoomStoreContext.Provider value={store}>
            <MovableWindow screen={{ width: W, height: workH }} start={{ x: Math.max(16, wx - 376), y: Math.max(16, wy), width: 360, height: 460 }}>
              <TranscriptWindow onClose={() => host.run({ command: "toggle-transcript" })} t={t} />
            </MovableWindow>
          </RoomStoreContext.Provider>}
        </div>
      </Sized>
    </div>
  );
}

const meta = {
  title: "Product/Call/Floating card · avatar",
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  beforeEach: () => {
    const before = localStorage.getItem(FLOATING_CARD_KEY);
    setFloatingCard({ format: "avatar" });
    return () => { if (before === null) localStorage.removeItem(FLOATING_CARD_KEY); else localStorage.setItem(FLOATING_CARD_KEY, before); };
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The card, live: pick the creature's state, point at it, press its ring. */
export const Live: Story = { name: "Live", render: () => <LiveCard /> };
/** The card on a simulated desktop: drag it, snap it to each corner and edge, open its list and the transcript's window. */
export const OnADesktop: Story = { name: "On a desktop · drag and snap", parameters: { layout: "fullscreen" }, render: () => <div style={{ padding: 16 }}><Desktop /></div> };
