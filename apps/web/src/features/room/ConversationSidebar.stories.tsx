import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ConversationSidebar, type RailCountLook } from "./ConversationSidebar";
import { RoomHeader } from "./RoomHeader";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext, createCallLayoutStore, type CallLayoutState } from "../../state/call-layout";

/* The room's conversations on a desktop: at the column's head the brand (a 28px mark and the wordmark) with the control
 * that collapses the list into its rail at the logo row's end (sidevoice-web#645); then the heading (its icon, its title
 * and how many there are), and the list grouped by machine (its connected mark on the machine's icon), each conversation
 * a card with its agent popping out of a square, its harness, its state in words. The rail mirrors the list row by row:
 * the control comes to the logo's slot, the heading keeps its icon and its count (a badge on the icon's corner there, T41),
 * a machine keeps its icon, a card its creature (without its square), New conversation its "+" and the foot its gear; only
 * the width changes, and the words go. Seeded with a room
 * in a call on the NUC: the call's own conversation, one working, one that can't receive, one with a reply not seen yet,
 * and one on a machine that is away. Drawn inside the room's shell (`.room-shell`), where a desktop shows the brand; the
 * layout store is the catalogue's own (nothing read from or saved to this browser's storage), so the control collapses
 * and expands this specimen. Pressing a row asks the runtime, which is not here: nothing happens. */

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const WORKSTATION = { fp: "fp-ws", host: "Workstation", urls: [], device_id: "d-ws", paired_at: 1_700_000_000, revoked: false };
const person = (node: typeof NUC, thread_id: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node: node.fp, machine: { host: node.host, id: "connector-" + node.fp },
    harness: "claude-code", engine: { model: "claude-opus-5-5", effort: "high" }, ...extra });

const ROOM = {
  machinesReady: true, pairings: [NUC, WORKSTATION], callNode: NUC.fp,
  machineLinks: { [NUC.fp]: { reach: "ok", via: "node" }, [WORKSTATION.fp]: { reach: "offline", via: "node" } },
  ws: {}, sessionId: "s1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
  people: [
    person(NUC, "t-web", "sidevoice-web"),
    person(NUC, "t-release", "Release notes for 0.3", { harness: "codex", engine: { model: "gpt-6-astra", effort: "medium" } }),
    person(NUC, "t-notes", "notes", { harness: "cursor", reach: { state: "holding" } }),
    person(NUC, "t-review", "Review of PR #109"),
    person(WORKSTATION, "t-old", "Old experiment"),
  ],
  harness: { "fp-nuc|t-release": true }, workingSince: { "fp-nuc|t-release": 0 }, now: 10_000,
  history: [{ segment: "r-1", thread: "fp-nuc|t-review", role: "assistant", text: "The review is done.", name: "Review of PR #109", time: Date.UTC(2026, 10, 7, 10), session: "s1", seq: 1 }],
  roomSeen: {},
};

type Layout = Partial<Pick<CallLayoutState, "sidebarCollapsed" | "conversationsOpen">>;

/** The room's two stores for a specimen: the room's seeded with `facts`, and a layout store of the catalogue's own. */
function useStores(facts: Record<string, unknown>, layout: Layout) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(facts as never);
    return store;
  });
  const [layoutStore] = useState(() => {
    const layoutStore = createCallLayoutStore(null);
    layoutStore.setState(layout);
    return layoutStore;
  });
  return { store, layout: layoutStore };
}

/** The room's store seeded with `facts`, and a layout store of the catalogue's own (`collapsed`: the rail), inside the
 *  room's shell so the brand row and its control are drawn as on a desktop. */
function Room({ facts, collapsed = false, style, children }: { facts: Record<string, unknown>; collapsed?: boolean; style?: CSSProperties; children: ReactNode }) {
  const { store, layout } = useStores(facts, { sidebarCollapsed: collapsed });
  return <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>
    <div className="room-shell" style={{ display: "flex", height: 560, border: "1px solid var(--sv-border)", width: "max-content", ...style }}>{children}</div>
  </CallLayoutContext.Provider></RoomStoreContext.Provider>;
}

const meta = {
  title: "Product/Room/ConversationSidebar",
  component: ConversationSidebar,
  parameters: {
    layout: "padded",
    docs: { description: { component: [
      "The conversations' column: brand and its collapse control, the heading with how many there are, the list by machine, New conversation, Settings.",
      "",
      "**Before / after (T9, night shift 2026-12-01).**",
      "",
      "- **Before:** collapsing swapped things mid-fold. The words vanished at once (`display: none`) while the text re-wrapped in the narrowing column; New conversation turned from a button into a different `+` button and Settings from a wide button into an icon button; the control grew from 32 to 40px as it jumped to the logo's slot; the avatars moved sideways (the rail was 84px, its avatars centred, the open list's 2px off). The heading wore its count as a separate chip (a Badge with an icon). The chosen row was an `aria-pressed` toggle, a row waiting while the call moved was faded to 60%, and the ⋯ had no tooltip.",
      "- **After:** the column narrows and nothing else changes place or height. Everything that leads a row stands on one column, the avatars' (40px in): the logo, the heading's icon, the machines' icons, the creatures, the `+` and the gear; the rail is twice that (80px, plus its 1px edge), so that column is the rail's middle. The list keeps its open width while the column folds over it (nothing re-wraps); each row narrows on the same 260ms curve; the words fade out in the first 120ms and back in over the last 120ms. The control is one md IconButton that rides the column's end edge into the logo's slot, its chevron crossfading round. New conversation and Settings are the same buttons all the way, their words fading (their name is their tooltip in the rail). The count is part of the title and slides beside the icon as the title folds away. The chosen row is `aria-current` with a bar at its start (a cue beyond colour); a row that needs you is ringed amber per the status rule (3:1 edge); while the call moves the rows keep their colours and the one it moves to shows a spinner on its avatar. Reduced motion: the width jumps, the words still fade; `data-motion=\"still\"`: all at once.",
      "",
      "",
      "**Before / after (T41, 2026-12-01).**",
      "",
      "- **Before:** in the rail the count floated to the right of the conversations icon, a loose number. A short, wide creature (whose width cap keeps its head inside its square) showed the top half of its square above it: a lighter rounded box, read as a clipped hover.",
      "- **After:** in the rail the count is a count Badge (xs, ringed in the rail's ground) on the icon's top-right corner, as a notification count: its start edge on the avatars' column, growing away from the icon, \"99+\" past 99, none at 0; the heading's words and count fade and stay its name (\"Conversations 5\"). It comes in once the words have gone (fading, popping from .6 on the snappy spring) and leaves first as the list opens. Open, the count is part of the title as before. In the rail a card is just its creature: its square fades with the card's frame, so only the chosen row has a shape behind it (and a hovered one, the whole pill). Its look is the human's to pick: `Rail count options`.",
      "",
      "The `Transition` story plays the fold, slowed down if you like, with the avatars' column and the rows' tops drawn as guides.",
    ].join("\n") } },
  },
  args: { blocked: false },
} satisfies Meta<typeof ConversationSidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open: the brand, and the control that collapses the list at the logo row's end. */
export const Expanded: Story = {
  render: (args) => <Room facts={ROOM}><ConversationSidebar {...args} /></Room>,
};

/** Collapsed to its rail: the control to expand it in the logo's slot, the heading's icon with the count on its corner,
 *  the machines' icons and the creatures, each where the open list has it; New conversation's "+" and Settings' gear on the
 *  same column. */
export const Rail: Story = {
  render: (args) => <Room facts={ROOM} collapsed><ConversationSidebar {...args} /></Room>,
};

/** `n` conversations on the NUC, the call's own first: for the counts. */
function roomOf(n: number) {
  return { ...ROOM, harness: {}, workingSince: {}, history: [],
    people: Array.from({ length: n }, (_, index) => index === 0 ? person(NUC, "t-web", "sidevoice-web")
      : person(NUC, `t-n${index}`, `${TITLES[index % TITLES.length]} ${index}`, { harness: HARNESSES[index % HARNESSES.length] })) };
}

/** The rail's count on the heading's icon (T41), as a notification count: one digit a circle, two a pill, past 99 "99+"
 *  (here 100), never wider than the rail; the heading's name says the whole count. Each rail's top only. */
export const RailCounts: Story = {
  name: "Rail counts (1, 3, 12, 99+)",
  render: (args) => <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
    {[1, 3, 12, 100].map((n) => <div key={n} style={{ display: "grid", gap: 6 }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{n} conversation{n === 1 ? "" : "s"}</p>
      <Room facts={roomOf(n)} collapsed style={{ height: 240 }}><ConversationSidebar {...args} /></Room>
    </div>)}
  </div>,
};

const LOOKS: { look: RailCountLook; name: string }[] = [
  { look: "neutral", name: "A · neutral solid (default)" },
  { look: "accent", name: "B · accent solid (as the gear's \"new\" count)" },
  { look: "soft", name: "C · neutral soft" },
];

/** Decision for the human (T41): the rail count's look. A, the default, is the count recipe's solid in the neutral tone (a
 *  fact, not news); B is the accent of the gear's count, which says "new" (beside it a total reads as new conversations); C
 *  is the quietest, the soft neutral (its fill is close to the rail's ground: the number carries it). Each at 3 and 12; the
 *  toolbar's theme shows them in Grafito. */
export const RailCountOptions: Story = {
  name: "Rail count options",
  render: (args) => <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
    {LOOKS.map(({ look, name }) => <div key={look} style={{ display: "grid", gap: 6 }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
      <div style={{ display: "flex", gap: 12 }}>
        {[3, 12].map((n) => <Room key={n} facts={roomOf(n)} collapsed style={{ height: 240 }}><ConversationSidebar {...args} countLook={look} /></Room>)}
      </div>
    </div>)}
  </div>,
};

/** Folds and unfolds by itself (or press the control). Slow motion stretches the fold five times; the guides are the
 *  avatars' column (40px in: the rail's middle) and each row's top as the open list has it, so nothing seen leaving them
 *  has moved. Reduced motion and the toolbar's Motion "still" take the movement away (see the description). */
export const Transition: Story = {
  render: (args) => <TransitionDemo><ConversationSidebar {...args} /></TransitionDemo>,
};

function TransitionDemo({ children }: { children: ReactNode }) {
  const { store, layout } = useStores(ROOM, { sidebarCollapsed: false });
  const [auto, setAuto] = useState(true);
  const [slow, setSlow] = useState(false);
  const [guides, setGuides] = useState(true);
  const frame = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<number[]>([]);
  // Each row's top in the open list, measured once it is drawn: the horizontal guides.
  useLayoutEffect(() => {
    const box = frame.current;
    if (!box) return;
    const origin = box.getBoundingClientRect().top;
    const rows = box.querySelectorAll(".sidebar-brand, .sidebar-head, .sidebar-group-label, .participant-row, .sidebar-new, .sidebar-foot > *");
    setTops([...rows].map((row) => Math.round(row.getBoundingClientRect().top - origin)));
  }, []);
  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => layout.getState().toggleSidebar(), slow ? 4000 : 1800);
    return () => window.clearInterval(timer);
  }, [auto, slow, layout]);
  // Slow motion: the motion tokens five times longer, for this specimen only (they are read where they are used).
  const pace = slow ? { "--sv-dur-fast": "600ms", "--sv-dur-base": "900ms", "--sv-dur-slow": "1300ms" } as CSSProperties : undefined;
  return (
    <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>
      <div style={{ display: "grid", gap: 12 }}>
        <div className="catalogue-row" style={{ gap: 16 }}>
          <label><input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} /> Fold by itself</label>
          <label><input type="checkbox" checked={slow} onChange={(event) => setSlow(event.target.checked)} /> Slow motion (×5)</label>
          <label><input type="checkbox" checked={guides} onChange={(event) => setGuides(event.target.checked)} /> Guides</label>
        </div>
        <div ref={frame} style={{ position: "relative", width: "max-content", ...pace }}>
          <div className="room-shell" style={{ display: "flex", height: 560, width: 320, border: "1px solid var(--sv-border)" }}>{children}</div>
          {guides && <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <div style={{ position: "absolute", top: 0, bottom: 0, left: 1 + 40, borderLeft: "1px dashed color-mix(in srgb, var(--sv-danger) 70%, transparent)" }} />
            {tops.map((top, index) => <div key={index} style={{ position: "absolute", left: 0, right: 0, top, borderTop: "1px dashed color-mix(in srgb, var(--sv-accent) 45%, transparent)" }} />)}
          </div>}
        </div>
      </div>
    </CallLayoutContext.Provider></RoomStoreContext.Provider>
  );
}

/** No conversation yet on a paired machine. */
export const Empty: Story = {
  render: (args) => <Room facts={{ ...ROOM, people: [], roomBinding: null }}><ConversationSidebar {...args} /></Room>,
};

/** Nothing set up to talk to (the setup put off, or no machine): only the brand, its control and Settings. */
export const Blocked: Story = {
  args: { blocked: true },
  render: (args) => <Room facts={{ machinesReady: true }}><ConversationSidebar {...args} /></Room>,
};

const LAPTOP = { fp: "fp-laptop", host: "Laptop", urls: [], device_id: "d-laptop", paired_at: 1_700_000_000, revoked: false };
const TITLES = ["Fix the slow login", "Migrate the payments API", "Release notes for 0.3", "Review of PR #109", "notes", "Flaky e2e on Safari",
  "Translate the onboarding", "Bump the engine to 0.14", "Why is the build red", "Draft the landing copy", "Clean up old branches", "Plan the week"];
const HARNESSES = ["claude-code", "codex", "cursor"];
const MANY = { ...ROOM, pairings: [NUC, WORKSTATION, LAPTOP],
  machineLinks: { ...ROOM.machineLinks, [LAPTOP.fp]: { reach: "ok", via: "node" } },
  people: [person(NUC, "t-web", "sidevoice-web"), ...TITLES.map((title, index) => person([NUC, LAPTOP, WORKSTATION][index % 3], `t-${index}`, title, { harness: HARNESSES[index % 3] }))] };

/** Many conversations on three machines: the list scrolls under its heading, its foot stays put; open and in the rail,
 *  side by side (the rail scrolls by wheel, touch and keyboard: its scrollbar is the open list's, out of sight). */
export const Many: Story = {
  render: (args) => <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
    <Room facts={MANY}><ConversationSidebar {...args} /></Room>
    <Room facts={MANY} collapsed><ConversationSidebar {...args} /></Room>
  </div>,
};

const UNREAD = { ...ROOM, history: ["t-web", "t-release", "t-notes", "t-review"].map((thread, seq) => ({ segment: `u-${seq}`, thread: `fp-nuc|${thread}`, role: "assistant",
  text: "Done: the suite passes.", name: thread, time: Date.UTC(2026, 10, 7, 10, seq), session: "s1", seq: seq + 1 })), harness: {}, workingSince: {} };

/** Replies not seen yet on several conversations: each card is ringed amber (the status rule's "needs you") and its
 *  creature wears the burst; the call's own, which has one too, never does (its replies are heard in the call). In the
 *  rail, the burst alone. */
export const Unread: Story = {
  render: (args) => <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
    <Room facts={UNREAD}><ConversationSidebar {...args} /></Room>
    <Room facts={UNREAD} collapsed><ConversationSidebar {...args} /></Room>
  </div>,
};

/** The call moving to another conversation: every row waits (they cannot be chosen meanwhile) in its own colours, and the
 *  one it moves to, already marked as chosen, wears a spinner on its avatar's corner. */
export const Switching: Story = {
  render: (args) => <Room facts={{ ...ROOM, switching: true }}><ConversationSidebar {...args} /></Room>,
};

/** Out of the call: the same conversations, each saying how it stands with no call to talk in. */
export const NotInCall: Story = {
  render: (args) => <Room facts={{ ...ROOM, ws: null, sessionId: null }}><ConversationSidebar {...args} /></Room>,
};

/** A phone (no column, no rail): the header's row of avatars, and the whole list dropped from it as a sheet over the
 *  dimmed call, with the same cards and heading; choosing one, the chevron, a tap outside or Escape puts it away. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: (args) => <PhoneRoom><RoomHeader /><ConversationSidebar {...args} /></PhoneRoom>,
};

function PhoneRoom({ children }: { children: ReactNode }) {
  const { store, layout } = useStores(ROOM, { conversationsOpen: true });
  return <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>
    <div className="room-shell" style={{ display: "flex", flexDirection: "column", height: "100dvh" }}>{children}</div>
  </CallLayoutContext.Provider></RoomStoreContext.Provider>;
}
