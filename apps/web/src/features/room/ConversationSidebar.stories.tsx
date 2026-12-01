import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { ConversationSidebar } from "./ConversationSidebar";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../../state/call-layout";

/* The room's conversations on a desktop: at the column's head the brand (a 28px mark and the wordmark) with the control
 * that collapses the list into its rail at the logo row's end (sidevoice-web#645); then the heading's chip with how many
 * there are, and the list grouped by machine (its connected mark on the machine's icon), each conversation a card with
 * its agent popping out of a square, its harness, its state in words. The rail mirrors the list row by row: the control
 * takes the logo's slot, the title row keeps its chip, a machine keeps its icon and a card its creature, and only the
 * words go. Seeded with a room in a call on the NUC: the call's own conversation, one working, one that can't receive,
 * one with a reply not seen yet, and one on a machine that is away. Drawn inside the room's shell (`.room-shell`), where
 * a desktop shows the brand; the layout store is the catalogue's own (nothing read from or saved to this browser's
 * storage), so the control collapses and expands this specimen. Pressing a row asks the runtime, which is not here:
 * nothing happens. */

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

/** The room's store seeded with `facts`, and a layout store of the catalogue's own (`collapsed`: the rail), inside the
 *  room's shell so the brand row and its control are drawn as on a desktop. */
function Room({ facts, collapsed = false, children }: { facts: Record<string, unknown>; collapsed?: boolean; children: ReactNode }) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(facts as never);
    return store;
  });
  const [layout] = useState(() => {
    const layout = createCallLayoutStore(null);
    layout.setState({ sidebarCollapsed: collapsed });
    return layout;
  });
  return <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>
    <div className="room-shell" style={{ display: "flex", height: 560, border: "1px solid var(--sv-border)", width: "max-content" }}>{children}</div>
  </CallLayoutContext.Provider></RoomStoreContext.Provider>;
}

const meta = {
  title: "Product/Room/ConversationSidebar",
  component: ConversationSidebar,
  parameters: { layout: "padded" },
  args: { blocked: false },
} satisfies Meta<typeof ConversationSidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open: the brand, and the control that collapses the list at the logo row's end. */
export const Expanded: Story = {
  render: (args) => <Room facts={ROOM}><ConversationSidebar {...args} /></Room>,
};

/** Collapsed to its rail: the control to expand it in the logo's slot, the heading's chip, the machines' icons and the
 *  avatars, each where the open list has it. */
export const Rail: Story = {
  render: (args) => <Room facts={ROOM} collapsed><ConversationSidebar {...args} /></Room>,
};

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

/** Many conversations on three machines: the list scrolls under its heading, its foot stays put. */
export const Many: Story = {
  render: (args) => <Room facts={{ ...ROOM, pairings: [NUC, WORKSTATION, LAPTOP],
    machineLinks: { ...ROOM.machineLinks, [LAPTOP.fp]: { reach: "ok", via: "node" } },
    people: [person(NUC, "t-web", "sidevoice-web"), ...TITLES.map((title, index) => person([NUC, LAPTOP, WORKSTATION][index % 3], `t-${index}`, title, { harness: HARNESSES[index % 3] }))] }}>
    <ConversationSidebar {...args} />
  </Room>,
};

/** Replies not seen yet on several conversations: each wears its mark; the call's own, which has one too, never does (its
 *  replies are heard in the call). */
export const Unread: Story = {
  render: (args) => <Room facts={{ ...ROOM, history: ["t-web", "t-release", "t-notes", "t-review"].map((thread, seq) => ({ segment: `u-${seq}`, thread: `fp-nuc|${thread}`, role: "assistant",
    text: "Done: the suite passes.", name: thread, time: Date.UTC(2026, 10, 7, 10, seq), session: "s1", seq: seq + 1 })), harness: {}, workingSince: {} }}>
    <ConversationSidebar {...args} />
  </Room>,
};

/** Out of the call: the same conversations, each saying how it stands with no call to talk in. */
export const NotInCall: Story = {
  render: (args) => <Room facts={{ ...ROOM, ws: null, sessionId: null }}><ConversationSidebar {...args} /></Room>,
};
