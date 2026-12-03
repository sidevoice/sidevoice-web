import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Segmented, Switch } from "@sidevoice/ui/primitives";
import { CallCard } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallCommand, CallControlsHost, CallControlsState } from "./host";
import { cardSnapshot, row } from "../test/call-card";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { FLOATING_CARD_KEY, setFloatingCard, type CardSize } from "../state/floating-card";
import { setCaptions } from "../state/captions";
import { CARD_AVATARS, CARD_MUTED_MARKS, CardAvatarScope, CardMutedScope, type CardAvatar, type CardMuted } from "../lib/card-avatar";
import { translator } from "../i18n/translator";

/* The floating card's avatar format, its controls redrawn (an open decision, operator 2026-12-03: today's compact card under the
 * creature takes too much room and breaks the card, captions included). Each frame is the real card (CallCard) in its window, on a
 * host that plays the call back: Mute mutes, the conversations switch, captions turn on for every frame (one setting, as in the
 * app). At rest each option is the creature alone (and its captions, and the muted mark); point at the creature, Tab into a
 * frame, or tap it, and the controls come out near it; leave, or press Escape, and they go. No tooltips on the card (decided):
 * every control is named for assistive technology alone.
 *   Today — the compact card under the creature (the title card's first row and its controls).
 *   A arc — the controls fan out on an arc round the creature's lower half, inside its box.
 *   B pill — a small raised pill (the dock's look) grows out from under its feet.
 *   C rails — two short rails slide out at its flanks, inside its box.
 *   D orbit — the conversations on an open arc over the creature, the call's at the top (it opens the whole list, its count on it
 *     when there are more than the arc shows); picking a neighbour turns the ring until it reaches the top. The call's controls
 *     on the lower half's arc, the ring open between the two. Try it with 2, 5, 12 and 30 conversations.
 * The muted mark (the crossed-out microphone at rest): at its feet (today's), on its left or right side, or on a ring at its lower
 * left or right. "Hold open" shows every frame's controls out (the app's "Show the call controls always"); "No room below" puts
 * the card low on the screen, where its captions and lists open above it (decided: below unless there is no room); "Slow motion
 * ×5" plays every transition five times slower. Every frame keeps its place whatever its card shows (the card's window grows
 * around the creature in the app; here it may spill over the frame). The card's size is the page's preference (Settings › Floating
 * card), one for the whole board. The toolbar's Motion switch (still) and the browser's reduced motion show what each keeps: a fade. */

const NODE = "fp-nuc";
const key = (thread: string) => `${NODE}|${thread}`;
const TITLES = ["sidevoice-web", "brand/web", "landing", "docs", "mobile", "connector", "core", "desktop", "engine", "voice", "playground", "relay",
  "infrastructure", "release-notes", "onboarding", "pairing", "captions", "transcript", "settings", "crash-reports", "logs", "models", "updates",
  "permissions", "shortcuts", "agents", "machines", "telemetry", "website", "notes"];
/** `n` conversations, the call on the first: one can't receive, one has unread replies. */
const conversations = (n: number) => TITLES.slice(0, n).map((title, index) =>
  row("t-" + index, { title, selected: index === 0, reach: index === 2 ? "holding" : "listening", unread: index === 3 ? 1 : 0 }));
const person = (thread: string, title: string) =>
  ({ thread_id: thread, title, available: true, reach: { state: "listening" }, node: NODE, machine: { host: "NUC", id: "connector-nuc" }, harness: "claude-code" });
/** The room behind every frame: the call on the first conversation, the person speaking (their turn's pill is what captions show). */
const FACTS = {
  machinesReady: true, callNode: NODE, machineLinks: { [NODE]: { reach: "ok", via: "node" } },
  pairings: [{ fp: NODE, host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false }],
  roomBinding: { thread_id: "t-0", title: TITLES[0], binding_id: "b1" }, ws: {}, sessionId: "s1",
  people: TITLES.slice(0, 5).map((title, index) => person("t-" + index, title)),
  userTurn: { thread: key("t-0"), segment: "turn-1" }, pendingPhase: "listening", now: 10_000,
};

const LABEL: Record<CardAvatar, string> = { current: "Today · compact card", arc: "A · arc", pill: "B · pill", rails: "C · rails", orbit: "D · orbit" };
const MARK_LABEL: Record<CardMuted, string> = { foot: "At its feet (today)", "side-left": "Side · left", "side-right": "Side · right", "ring-left": "Ring · left", "ring-right": "Ring · right" };
const COUNTS = [2, 5, 12, 30] as const;
type Count = (typeof COUNTS)[number];
/** Each frame's place on the board at each size: room for the creature, its captions and its controls out (a list may spill over). */
const FRAME: Record<CardSize, { width: number; height: number }> = { s: { width: 270, height: 250 }, m: { width: 310, height: 300 }, l: { width: 360, height: 370 } };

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

interface Setup { muted: boolean; open: boolean; silent: boolean; low: boolean; count: Count }

/** A host that plays the call back to the card: it starts as the board says, follows the board's switches, and answers the card's
 *  buttons. */
function useCallHost({ muted, open, silent, low, count }: Setup): CallControlsHost {
  const listeners = useRef(new Set<(state: CallControlsState) => void>());
  const current = useRef<CallControlsState>({
    call: cardSnapshot({ micEnabled: !muted, micSilent: silent, canSkip: true, participants: conversations(count) }),
    level: 0, pointerInside: null, alwaysExpanded: open, muteShortcut: "⌃⌥M",
  });
  const publish = (next: CallControlsState) => { current.current = next; for (const listener of listeners.current) listener(next); };
  useEffect(() => { publish({ ...current.current, call: { ...current.current.call, micEnabled: !muted, micSilent: silent } }); }, [muted, silent]);
  useEffect(() => { publish({ ...current.current, alwaysExpanded: open }); }, [open]);
  // Low on the screen: the host measures no room below, so what opens goes above (open-side.ts).
  useEffect(() => { publish({ ...current.current, room: low ? { left: 400, right: 400, below: 0, above: 800 } : undefined }); }, [low]);
  useEffect(() => {
    if (current.current.call.participants.length === count) return;
    const participants = conversations(count);
    publish({ ...current.current, call: { ...current.current.call, participants, conversation: participants[0].threadId, title: participants[0].title } });
  }, [count]);
  return useMemo<CallControlsHost>(() => ({
    subscribe: (listener) => { listeners.current.add(listener); listener(current.current); return () => { listeners.current.delete(listener); }; },
    run: (command) => publish(answer(current.current, command)),
    layout: () => {}, drag: () => {},
  }), []);
}

function LiveCard(setup: Setup) {
  const host = useCallHost(setup);
  return <CallCard host={host} t={translator()} />;
}

/** One frame: the card in its window, in one option and one muted mark, on a room of its own; its window at the top of a box of
 *  fixed size, centred, so the board never moves as a card opens, grows or switches. Mounted once it is near the screen (a sheet
 *  holds many creatures). */
function Frame({ look, mark, size, label, ...setup }: Setup & { look: CardAvatar; mark: CardMuted; size: CardSize; label: string }) {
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
  const [layout] = useState(() => createCallLayoutStore(null));
  return (
    <div>
      <p className="catalogue-label">{label}</p>
      <div ref={box} style={{ position: "relative", ...FRAME[size] } as CSSProperties}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1 }}>
          {near && <RoomStoreContext.Provider value={store}>
            <CallLayoutContext.Provider value={layout}>
              <CardAvatarScope look={look}><CardMutedScope look={mark}>
                <CardWindow><LiveCard {...setup} /></CardWindow>
              </CardMutedScope></CardAvatarScope>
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

/** Captions on for the board while it shows (one setting for every card, as in the app); off again after. */
function useCaptionsWhile(on: boolean) {
  useEffect(() => { setCaptions(on); }, [on]);
  useEffect(() => () => setCaptions(false), []);
}

/** The board: every option side by side, live, with the board's switches. */
function Board({ looks = CARD_AVATARS, initialCount = 5 }: { looks?: readonly CardAvatar[]; initialCount?: Count }) {
  const [size, setSize] = useState<CardSize>("m");
  const [count, setCount] = useState<Count>(initialCount);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptionsOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [silent, setSilent] = useState(false);
  const [low, setLow] = useState(false);
  const [slow, setSlow] = useState(false);
  const [mark, setMark] = useState<CardMuted>("foot");
  usePlaybackRate(slow ? 1 / 5 : 1);
  useCaptionsWhile(captions);
  return (
    <div className="catalogue-stack" style={{ gap: 20, maxWidth: "none" }}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Segmented<CardSize> label="Size" value={size} onChange={setSize} items={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]} />
        <Segmented<string> label="Conversations" value={String(count)} onChange={(next) => setCount(Number(next) as Count)} items={COUNTS.map((n) => ({ value: String(n), label: n + " conv." }))} />
        <Segmented<CardMuted> label="Muted mark" value={mark} onChange={setMark} items={CARD_MUTED_MARKS.map((value) => ({ value, label: MARK_LABEL[value] }))} />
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
          {looks.map((look) => <Frame key={look} label={LABEL[look]} look={look} mark={mark} size={size} muted={muted} open={open} silent={silent} low={low} count={count} />)}
        </div>
      </Sized>
    </div>
  );
}

/** Every option, at rest and open, mic on and muted, at one size: a still sheet to compare (the board above is live). */
function Sheet({ size }: { size: CardSize }) {
  useCaptionsWhile(true);
  return (
    <Sized size={size}>
      <div className="catalogue-stack" style={{ gap: 16, maxWidth: "none" }}>
        {CARD_AVATARS.map((look) => (
          <div key={look} className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
            {([[false, false], [true, false], [false, true], [true, true]] as const).map(([muted, open]) => (
              <Frame key={String(muted) + open} label={`${LABEL[look]} · ${open ? "open" : "at rest"}${muted ? " · muted" : ""}`} look={look} mark="foot" size={size}
                muted={muted} open={open} silent={false} low={false} count={5} />
            ))}
          </div>
        ))}
      </div>
    </Sized>
  );
}

/** The orbit with 2, 5, 12 and 30 conversations, its controls out: the open arc never closes into a ring; past three, the call's own
 *  at the top carries the count and opens the whole list. Press a neighbour to turn the ring. */
function OrbitCounts({ size }: { size: CardSize }) {
  return (
    <Sized size={size}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
        {COUNTS.map((count) => <Frame key={count} label={`${count} conversations`} look="orbit" mark="foot" size={size} muted={false} open silent={false} low={false} count={count} />)}
      </div>
    </Sized>
  );
}

/** The muted mark's places, at rest, muted (at rest every option is the creature alone: the place is the same in all). */
function Marks({ size }: { size: CardSize }) {
  return (
    <Sized size={size}>
      <div className="catalogue-row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
        {CARD_MUTED_MARKS.map((mark) => <Frame key={mark} label={MARK_LABEL[mark]} look="orbit" mark={mark} size={size} muted open={false} silent={false} low={false} count={5} />)}
      </div>
    </Sized>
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

/** Live, side by side: point at a creature (or Tab into a frame) to bring its controls out; press them. The switches act on every frame. */
export const SideBySide: Story = { name: "Side by side · live", render: () => <Board /> };
/** The orbit alone, live, with the board's switches (start at 12 conversations). */
export const OrbitLive: Story = { name: "D · orbit · live", render: () => <Board looks={["orbit"]} initialCount={12} /> };
/** The orbit with 2, 5, 12 and 30 conversations, at M, S and L. */
export const OrbitConversations: Story = { name: "D · orbit · 2, 5, 12, 30 conversations", render: () => <OrbitCounts size="m" /> };
export const OrbitConversationsSmall: Story = { name: "D · orbit · conversations · small", render: () => <OrbitCounts size="s" /> };
export const OrbitConversationsLarge: Story = { name: "D · orbit · conversations · large", render: () => <OrbitCounts size="l" /> };
/** The smallest creature (120px; 24px buttons). */
export const Small: Story = { name: "Small · at rest and open", render: () => <Sheet size="s" /> };
/** The largest creature (220px; 40px buttons). */
export const Large: Story = { name: "Large · at rest and open", render: () => <Sheet size="l" /> };
/** Where the muted mark sits at rest: feet, side left/right, ring left/right; small and large. */
export const MutedMarkSmall: Story = { name: "Muted mark · small", render: () => <Marks size="s" /> };
export const MutedMarkLarge: Story = { name: "Muted mark · large", render: () => <Marks size="l" /> };
