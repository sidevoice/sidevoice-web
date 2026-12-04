import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Segmented, Select, Switch } from "@sidevoice/ui/primitives";
import { CallCard } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallCommand, CallControlsHost, CallControlsState } from "./host";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { CARD_WIDTHS, FLOATING_CARD_KEY, setFloatingCard, type CardSize } from "../state/floating-card";
import { CARD_MARGIN } from "./card-shell";
import { openNeed, openSide } from "./open-side";
import { setCaptions } from "../state/captions";
import { CARD_MUTED_MARKS, CARD_OFFLINE_LOOKS, CardAvatarScope, CardMutedScope, CardOfflineScope, ORBIT_ITERATIONS, type CardAvatar, type CardMuted,
  type CardOffline } from "../lib/card-avatar";
import { translator } from "../i18n/translator";

/* The floating card's avatar format, its controls redrawn (an open decision, operator 2026-12-03: today's compact card under the
 * creature takes too much room and breaks the card, captions included). Each frame is the real card (CallCard) in its window, on a
 * host that plays the call back: Mute mutes, the conversations switch, captions turn on for every frame (one setting, as in the
 * app). At rest each option is the creature alone (and its captions, and the muted mark); point at the creature, Tab into a
 * frame, or tap it, and the controls come out near it; leave, press Escape, or click or tap anywhere outside it, and they go. No
 * tooltips on the card (decided): every control is named for assistive technology alone. A control that is on wears the dock's
 * colours (the accent's soft fill while its list or ⋯ is open, the muted red while muted), never the tonal's ochre (decided).
 *
 * The board (operator, 2026-12-04): the orbit's iterations side by side, D kept as the reference, and at its top the three open
 * choices — the orbit's iteration, the muted mark, and how the card looks while its call can't reach the agent.
 *   D orbit — the conversations on an open arc over the creature, the call's at the top (it opens the whole list, its count on it
 *     when there are more than the arc shows); picking a neighbour turns the ring until it reaches the top. The call's controls
 *     on the lower half's arc.
 *   D2 one open arc — round its sides and feet, open over its head: the conversations' button (the whole list) at its start, ×
 *     (hide for this call) at its end, the microphone, captions, skip, ⋯ and hang up between.
 *   D3 two arcs — over its head the conversations: the list's button at the top, the call's neighbours either side, turning as D's;
 *     under it the call's controls, × fixed at the right end.
 *   D4 compact orbit + bloom — five on the lower half, roomy (the conversations, the microphone, ⋯, hang up, ×); ⋯ blooms the
 *     second ones over the head (captions, skip, microphone and speaker, open Sidevoice, the card's settings).
 *   D5 strip + arc — the conversations as a strip over its head (the list's button, then the next three, sliding on as the call
 *     moves), the call's controls on the arc under it, × at the right end.
 * The muted mark (the crossed-out microphone at rest): at its feet (today's), on its sides, on a ring at its lower left (ring-left)
 * or right, and round ring-left: at eight, nine and ten o'clock, at eight a little inside or outside the ring or a size smaller,
 * tucked into its silhouette, or springing in as you mute. Choosing one turns Muted on.
 * Disconnected: unreachable (the agent offline) or reconnecting, in today's look (the grey face; nothing said) or one of four:
 * sign (the compact card's state line under it, as it was), dim (greyed, a status pill), asleep (napping, the sign), chip (a status
 * chip at its feet that stays while the controls are out, and they are only what still does something: the conversations, the
 * microphone, hang up, ×). Choosing a look while connected shows it unreachable.
 * "Hold open" shows every frame's controls out (the app's "Show the call controls always"); "No room below" puts the card low on
 * the screen, where its captions and lists open above it (decided: below unless there is no room); "Slow motion ×5" plays every
 * transition five times slower. Every frame keeps its place whatever its card shows (the card's window grows around the creature
 * in the app; here it may spill over the frame). The card's size is the page's preference (Settings › Floating card), one for the
 * whole board. The toolbar's Motion switch (still) and the browser's reduced motion show what each keeps: a fade. */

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
/** The room behind every frame: the call on the first conversation, the person speaking (their turn's pill is what captions show). */
const FACTS = {
  machinesReady: true, callNode: NODE, machineLinks: { [NODE]: { reach: "ok", via: "node" } },
  pairings: [{ fp: NODE, host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false }],
  roomBinding: { thread_id: "t-0", title: TITLES[0], binding_id: "b1" }, ws: {}, sessionId: "s1",
  people: people(false),
  userTurn: { thread: key("t-0"), segment: "turn-1" }, pendingPhase: "listening", now: 10_000,
};

const LABEL: Record<CardAvatar, string> = {
  current: "Today · compact card", arc: "A · arc", pill: "B · pill", rails: "C · rails", orbit: "D · orbit (reference)",
  "orbit-arc": "D2 · one open arc", "orbit-split": "D3 · two arcs", "orbit-bloom": "D4 · compact + ⋯ bloom", "orbit-strip": "D5 · strip + arc",
  "orbit-split-faces": "D3a · connected faces over, no ⋯", "orbit-split-card": "D3b · card controls over, no ⋯", "orbit-split-mix": "D3c · list, faces, × over, no ⋯",
};
const SHORT: Record<CardAvatar, string> = { current: "Today", arc: "A", pill: "B", rails: "C", orbit: "D", "orbit-arc": "D2", "orbit-split": "D3", "orbit-bloom": "D4", "orbit-strip": "D5",
  "orbit-split-faces": "D3a", "orbit-split-card": "D3b", "orbit-split-mix": "D3c" };
const MARK_LABEL: Record<CardMuted, string> = {
  foot: "At its feet (today)", "side-left": "Side · left", "side-right": "Side · right", "ring-left": "Ring · left (7:30)", "ring-right": "Ring · right",
  "ring-8": "Ring · 8 o'clock", "ring-9": "Ring · 9 o'clock", "ring-10": "Ring · 10 o'clock", "ring-8-in": "8 o'clock · inside the ring",
  "ring-8-out": "8 o'clock · outside the ring", "ring-8-small": "8 o'clock · smaller", tuck: "Tucked into its silhouette", pop: "8 o'clock · springs in",
};
const OFFLINE_LABEL: Record<CardOffline, string> = { today: "Today", sign: "Sign", dim: "Dimmed + pill", wanted: "WANTED poster", asleep: "Asleep + sign", chip: "Chip" };
/** The offline looks on the board: asleep is off it (operator, 2026-12-04: not for now; its code kept until he closes). */
const OFFLINE_SHOWN = CARD_OFFLINE_LOOKS.filter((look) => look !== "asleep");
type Away = "none" | "offline" | "reconnecting";
const AWAY_LABEL: Record<Away, string> = { none: "Connected", offline: "Unreachable", reconnecting: "Reconnecting" };
/** The orbit and its iterations: the board's subject; D3 and its variants first (operator, 2026-12-04: he likes D3 most). */
const ORBITS = ["orbit", ...ORBIT_ITERATIONS] as const satisfies readonly CardAvatar[];
const D3_FAMILY = ["orbit-split", "orbit-split-faces", "orbit-split-card", "orbit-split-mix"] as const satisfies readonly CardAvatar[];
const COUNTS = [2, 5, 12, 30] as const;
type Count = (typeof COUNTS)[number];
/** Each frame's place on the board at each size: room for the creature, its captions and its controls out (a list may spill over). */
const FRAME: Record<CardSize, { width: number; height: number }> = { s: { width: 230, height: 250 }, m: { width: 270, height: 300 }, l: { width: 330, height: 370 } };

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

interface Setup { muted: boolean; open: boolean; silent: boolean; low: boolean; count: Count; away: Away }
/** The simulated desktop's own say (OnADesktop): the room and the half the card is in, measured on its screen, and what the card
 *  asks of its window (its size, a drag). */
interface DesktopSay {
  room: NonNullable<CallControlsState["room"]>;
  place: NonNullable<CallControlsState["place"]>;
  layout(size: Parameters<CallControlsHost["layout"]>[0]): void;
  drag(phase: "start" | "move" | "end"): void;
}

/** The call's own fields while it can't reach the agent: unreachable says it in its mood, reconnecting in busy. */
const awayCall = (away: Away) => ({ mood: away === "offline" ? "offline" as const : "idle" as const, busy: away === "reconnecting", busyReason: away === "reconnecting" ? "reconnecting" as const : null });

/** A host that plays the call back to the card: it starts as the board says, follows the board's switches, and answers the card's
 *  buttons. */
function useCallHost({ muted, open, silent, low, count, away }: Setup, desktop?: DesktopSay): CallControlsHost {
  const listeners = useRef(new Set<(state: CallControlsState) => void>());
  const current = useRef<CallControlsState>({
    call: cardSnapshot({ micEnabled: !muted, micSilent: silent, canSkip: true, participants: conversations(count), ...awayCall(away) }),
    level: 0, pointerInside: null, alwaysExpanded: open, muteShortcut: "⌃⌥M",
  });
  const publish = (next: CallControlsState) => { current.current = next; for (const listener of listeners.current) listener(next); };
  useEffect(() => { publish({ ...current.current, call: { ...current.current.call, micEnabled: !muted, micSilent: silent } }); }, [muted, silent]);
  useEffect(() => { publish({ ...current.current, alwaysExpanded: open }); }, [open]);
  useEffect(() => { publish({ ...current.current, call: { ...current.current.call, ...awayCall(away) } }); }, [away]);
  // Low on the screen: the host measures no room below, so what opens goes above (open-side.ts). On the simulated desktop, its own.
  const room = desktop ? JSON.stringify([desktop.room, desktop.place]) : null;
  useEffect(() => {
    if (room) { const [measured, place] = JSON.parse(room); publish({ ...current.current, room: measured, place }); return; }
    publish({ ...current.current, room: low ? { left: 400, right: 400, below: 0, above: 800 } : undefined });
  }, [low, room]);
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

/** One frame: the card in its window, in one option, one muted mark and one offline look, on a room of its own; its window at the
 *  top of a box of fixed size, centred, so the board never moves as a card opens, grows or switches. Mounted once it is near the
 *  screen (a sheet holds many creatures). */
function Frame({ look, mark, offline = "today", size, label, ...setup }: Setup & { look: CardAvatar; mark: CardMuted; offline?: CardOffline; size: CardSize; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const node = box.current;
    if (near || !node) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setNear(true); }, { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  const [store] = useState(() => { const store = createRoomStore(); store.patch(FACTS as never); return store; });
  // Unreachable: the room lists the call's conversation offline (its creature's mood follows).
  useEffect(() => { store.patch({ people: people(setup.away === "offline") } as never); }, [store, setup.away]);
  const [layout] = useState(() => createCallLayoutStore(null));
  return (
    <div>
      <p className="catalogue-label">{label}</p>
      <div ref={box} style={{ position: "relative", ...FRAME[size] } as CSSProperties}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1 }}>
          {near && <RoomStoreContext.Provider value={store}>
            <CallLayoutContext.Provider value={layout}>
              <CardAvatarScope look={look}><CardMutedScope look={mark}><CardOfflineScope look={offline}>
                <CardWindow><LiveCard {...setup} /></CardWindow>
              </CardOfflineScope></CardMutedScope></CardAvatarScope>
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

type Focus = "d3" | "all" | (typeof ORBITS)[number];

/** The board: the orbit and its iterations side by side (or the one picked, alone), live, the three open choices at its top. */
function Board({ looks = ORBITS, pickers = true, initialCount = 5 }: { looks?: readonly CardAvatar[]; pickers?: boolean; initialCount?: Count }) {
  const [focus, setFocus] = useState<Focus>(pickers ? "d3" : "all");
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(initialCount);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptionsOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [silent, setSilent] = useState(false);
  const [low, setLow] = useState(false);
  const [slow, setSlow] = useState(false);
  const [mark, setMark] = useState<CardMuted>("foot");
  const [offline, setOffline] = useState<CardOffline>("today");
  const [away, setAway] = useState<Away>("none");
  usePlaybackRate(slow ? 1 / 5 : 1);
  useCaptionsWhile(captions);
  const frames: readonly CardAvatar[] = focus === "all" ? looks : focus === "d3" ? D3_FAMILY : [focus];
  return (
    <div className="catalogue-stack" style={{ gap: 20, maxWidth: "none" }}>
      {pickers && <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 24, alignItems: "flex-end" }}>
        <Picker label="Orbit iteration">
          <Segmented<Focus> label="Orbit iteration" value={focus} onChange={setFocus}
            items={[{ value: "d3", label: "D3 + variants" }, { value: "all", label: "All" }, ...ORBITS.map((look) => ({ value: look, label: SHORT[look] }))]} />
        </Picker>
        <Picker label="Muted mark">
          <Select aria-label="Muted mark" size="sm" value={mark} onValueChange={(next) => { setMark(next as CardMuted); setMuted(true); }}
            options={CARD_MUTED_MARKS.map((value) => ({ value, label: MARK_LABEL[value] }))} style={{ minWidth: 220 }} />
        </Picker>
        <Picker label="Disconnected look">
          <Segmented<CardOffline> label="Disconnected look" value={offline} onChange={(next) => { setOffline(next); if (away === "none" && next !== "today") setAway("offline"); }}
            items={OFFLINE_SHOWN.map((value) => ({ value, label: OFFLINE_LABEL[value] }))} />
        </Picker>
        <Picker label="Connection">
          <Segmented<Away> label="Connection" value={away} onChange={setAway} items={(["none", "offline", "reconnecting"] as const).map((value) => ({ value, label: AWAY_LABEL[value] }))} />
        </Picker>
      </div>}
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        {!pickers && <Segmented<CardMuted> label="Muted mark" value={mark} onChange={setMark} items={CARD_MUTED_MARKS.slice(0, 5).map((value) => ({ value, label: MARK_LABEL[value] }))} />}
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <Toggle label="Muted" checked={muted} onChange={setMuted} />
        <Toggle label="Mic silent" checked={silent} onChange={setSilent} />
        <Toggle label="Captions" checked={captions} onChange={setCaptionsOn} />
        <Toggle label="Hold open" checked={open} onChange={setOpen} />
        <Toggle label="No room below" checked={low} onChange={setLow} />
        <Toggle label="Slow motion ×5" checked={slow} onChange={setSlow} />
      </div>
      <Sized size={size}>
        <div key={size} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
          {frames.map((look) => <Frame key={look} label={LABEL[look]} look={look} mark={mark} offline={offline} size={size} muted={muted} open={open} silent={silent}
            low={low} count={count} away={away} />)}
        </div>
      </Sized>
    </div>
  );
}

/** Today's card and the orbit with its iterations, at rest and open, mic on and muted, at one size: a still sheet to compare (the board
 *  above is live). */
function Sheet({ size, looks = ["current", ...ORBITS] }: { size: CardSize; looks?: readonly CardAvatar[] }) {
  useCaptionsWhile(true);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {looks.map((look) => (
          <div key={look} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {([[false, false], [true, false], [false, true], [true, true]] as const).map(([muted, open]) => (
              <Frame key={String(muted) + open} label={`${LABEL[look]} · ${open ? "open" : "at rest"}${muted ? " · muted" : ""}`} look={look} mark="foot" size={size}
                muted={muted} open={open} silent={false} low={false} count={5} away="none" />
            ))}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** The orbit and each iteration with 2, 5, 12 and 30 conversations, their controls out: the list's button carries the count where
 *  some are not on the ring. Press a neighbour to turn the ring (D, D3) or slide the strip (D5). */
function OrbitCounts({ size }: { size: CardSize }) {
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {ORBITS.map((look) => (
          <div key={look} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
            {COUNTS.map((count) => <Frame key={count} label={`${SHORT[look]} · ${count} conversations`} look={look} mark="foot" size={size} muted={false} open silent={false} low={false}
              count={count} away="none" />)}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** The muted mark's places, at rest, muted (at rest every option is the creature alone: the place is the same in all). */
function Marks({ size }: { size: CardSize }) {
  return (
    <Sized size={size}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
        {CARD_MUTED_MARKS.map((mark) => <Frame key={mark} label={MARK_LABEL[mark]} look="orbit-arc" mark={mark} size={size} muted open={false} silent={false} low={false} count={5} away="none" />)}
      </div>
    </Sized>
  );
}

/** Every offline look on the board, unreachable and reconnecting, at rest and with the controls out (D3's ring). */
function OfflineLooks({ size, look = "orbit-split" }: { size: CardSize; look?: CardAvatar }) {
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {OFFLINE_SHOWN.map((offline) => (
          <div key={offline} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {([["offline", false], ["offline", true], ["reconnecting", false], ["reconnecting", true]] as const).map(([away, open]) => (
              <Frame key={away + open} label={`${OFFLINE_LABEL[offline]} · ${AWAY_LABEL[away].toLowerCase()} · ${open ? "open" : "at rest"}`} look={look} mark="foot" offline={offline}
                size={size} muted={false} open={open} silent={false} low={false} count={5} away={away} />
            ))}
          </div>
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
 *  to the card (what opens goes below unless there is no room: open-side.ts). Drag the creature to move it; snap it to a corner, an
 *  edge or the centre; the screen clips what would fall off it, as a real one does. */
function Desktop() {
  const [screen, setScreen] = useState<Screen>("1440x900");
  const [W, H] = SCREENS[screen];
  const workH = H - TASKBAR;
  const [look, setLook] = useState<CardAvatar>("orbit-split");
  const [mark, setMark] = useState<CardMuted>("foot");
  const [offline, setOffline] = useState<CardOffline>("today");
  const [away, setAway] = useState<Away>("none");
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(5);
  const [muted, setMuted] = useState(false);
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
  const [store] = useState(() => { const store = createRoomStore(); store.patch(FACTS as never); return store; });
  useEffect(() => { store.patch({ people: people(away === "offline") } as never); }, [store, away]);
  const [layout] = useState(() => createCallLayoutStore(null));
  // What the card works out from the same room (open-side.ts), said under the snaps.
  const opens = openSide(place, room, openNeed("avatar", look !== "current", false)) === "down" ? "below" : "above";
  return (
    <div className="catalogue-stack" style={{ gap: 14, maxWidth: "none" }}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
        <Picker label="Orbit iteration">
          <Select aria-label="Orbit iteration" size="sm" value={look} onValueChange={(next) => setLook(next as CardAvatar)} style={{ minWidth: 240 }}
            options={(["current", ...ORBITS] as const).map((value) => ({ value, label: LABEL[value] }))} />
        </Picker>
        <Picker label="Muted mark">
          <Select aria-label="Muted mark" size="sm" value={mark} onValueChange={(next) => { setMark(next as CardMuted); setMuted(true); }} style={{ minWidth: 220 }}
            options={CARD_MUTED_MARKS.map((value) => ({ value, label: MARK_LABEL[value] }))} />
        </Picker>
        <Picker label="Disconnected look">
          <Segmented<CardOffline> label="Disconnected look" value={offline} onChange={(next) => { setOffline(next); if (away === "none" && next !== "today") setAway("offline"); }}
            items={OFFLINE_SHOWN.map((value) => ({ value, label: OFFLINE_LABEL[value] }))} />
        </Picker>
        <Picker label="Connection">
          <Segmented<Away> label="Connection" value={away} onChange={setAway} items={(["none", "offline", "reconnecting"] as const).map((value) => ({ value, label: AWAY_LABEL[value] }))} />
        </Picker>
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<Screen> label="Screen" value={screen} onChange={setScreen} items={(Object.keys(SCREENS) as Screen[]).map((value) => ({ value, label: value.replace("x", " × ") }))} />
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        <Toggle label="Muted" checked={muted} onChange={setMuted} />
        <Toggle label="Captions" checked={captions} onChange={setCaptionsOn} />
        <Toggle label="Hold open" checked={open} onChange={setOpen} />
      </div>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Snap to</span>
        {SNAPS.map(([to, name]) => <Button key={to} variant="secondary" size="sm" onClick={() => snap(to)}>{name}</Button>)}
        <span className="catalogue-label" style={{ margin: 0 }}>
          room ← {Math.round(room.left)} → {Math.round(room.right)} ↑ {Math.round(room.above)} ↓ {Math.round(room.below)} · captions and lists open {opens}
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
                <CardAvatarScope look={look}><CardMutedScope look={mark}><CardOfflineScope look={offline}>
                  <CardWindow><LiveCard key={look} desktop={desktop} muted={muted} open={open} silent={false} low={false} count={count} away={away} /></CardWindow>
                </CardOfflineScope></CardMutedScope></CardAvatarScope>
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
  // Every frame holds its own option (a Scope): the page's root keeps today's.
  parameters: { layout: "padded", cardAvatarFrames: true },
  beforeEach: () => {
    const before = localStorage.getItem(FLOATING_CARD_KEY);
    setFloatingCard({ format: "avatar" });
    return () => { if (before === null) localStorage.removeItem(FLOATING_CARD_KEY); else localStorage.setItem(FLOATING_CARD_KEY, before); };
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Live, side by side: the orbit and its iterations, the three open choices at the top (orbit iteration, muted mark, disconnected
 *  look). Point at a creature (or Tab into a frame, or tap it) to bring its controls out; press them; click outside to put them away. */
export const SideBySide: Story = { name: "Orbit iterations · live", render: () => <Board /> };
/** The card on a simulated desktop: drag it, snap it to each corner and edge, and see where its controls, captions and lists open. */
export const OnADesktop: Story = { name: "On a desktop · drag and snap", parameters: { layout: "fullscreen" }, render: () => <div style={{ padding: 16 }}><Desktop /></div> };
/** The earlier options (today, A arc, B pill, C rails, D orbit) as the operator first saw them: kept until he closes. */
export const EarlierOptions: Story = { name: "Earlier options · A, B, C, D", render: () => <Board looks={["current", "arc", "pill", "rails", "orbit"]} pickers={false} /> };
/** The orbit alone, live, with the board's switches (start at 12 conversations). */
export const OrbitLive: Story = { name: "D · orbit · live", render: () => <Board looks={["orbit"]} initialCount={12} /> };
/** The orbit and its iterations with 2, 5, 12 and 30 conversations, at M, S and L. */
export const OrbitConversations: Story = { name: "Orbit iterations · 2, 5, 12, 30 conversations", render: () => <OrbitCounts size="m" /> };
export const OrbitConversationsSmall: Story = { name: "Orbit iterations · conversations · small", render: () => <OrbitCounts size="s" /> };
export const OrbitConversationsLarge: Story = { name: "Orbit iterations · conversations · large", render: () => <OrbitCounts size="l" /> };
/** The smallest creature (120px; 24px buttons). */
export const Small: Story = { name: "Small · at rest and open", render: () => <Sheet size="s" /> };
/** The largest creature (220px; 40px buttons). */
export const Large: Story = { name: "Large · at rest and open", render: () => <Sheet size="l" /> };
/** Where the muted mark sits at rest: today's and the earlier four, and round ring-left; small, medium and large. */
export const MutedMarkSmall: Story = { name: "Muted mark · small", render: () => <Marks size="s" /> };
export const MutedMarkMedium: Story = { name: "Muted mark · medium", render: () => <Marks size="m" /> };
export const MutedMarkLarge: Story = { name: "Muted mark · large", render: () => <Marks size="l" /> };
/** The disconnected looks, unreachable and reconnecting, at rest and open. */
export const Disconnected: Story = { name: "Disconnected looks", render: () => <OfflineLooks size="m" /> };
export const DisconnectedSmall: Story = { name: "Disconnected looks · small", render: () => <OfflineLooks size="s" /> };
