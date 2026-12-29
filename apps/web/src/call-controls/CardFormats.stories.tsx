import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useMemo, useState } from "react";
import { CallCard } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallControlsHost, CallControlsState } from "./host";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { FLOATING_CARD_KEY, setFloatingCard, type CardFormat, type CardSize } from "../state/floating-card";
import { translator } from "../i18n/translator";

/* The desktop app's floating card in the two formats that have a surface: the picture-in-picture, which is the call screen, small (its
 * title, its stage, its words and its dock), and the title card, with the same title and the same dock. Each moment of a call is the
 * real card on a store seeded with that moment's facts, its host relaying them and carrying nothing back. The format and the size are the
 * page's preference (Settings › Floating card), one for the whole page: one format per story, put back after. The avatar's format:
 * Product/Call/CallCard. */

const NODE = "fp-nuc", THREAD = `${NODE}|t-web`;
const REPLY = "I ran the tests: two fail in the settings pane, both about the Save button that no longer exists.";
const person = (reach: string) => ({ thread_id: "t-web", title: "sidevoice-web", available: reach !== "offline", reach: { state: reach }, node: NODE, machine: { host: "NUC", id: "connector-nuc" },
  harness: "claude-code", engine: { label: "Opus", effort: "high" } });
const CALL = {
  machinesReady: true, callNode: NODE, machineLinks: { [NODE]: { reach: "ok", via: "node" } },
  pairings: [{ fp: NODE, host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", people: [person("listening")],
};
const turn = (pendingPhase: string) => ({ ...CALL, userLive: pendingPhase === "listening", userTurn: { id: "u1", segment: "u1", thread: THREAD }, pendingPhase });
const MOMENTS: [string, Record<string, unknown>][] = [
  ["At rest", CALL],
  ["You speaking", turn("listening")],
  ["Transcribing", turn("transcribing")],
  ["Working", { ...CALL, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: 10_000 }],
  ["Speaking", { ...CALL, botLive: true, karaokeState: { segment: "h1", from: 28, to: 28 },
    history: [{ segment: "h1", thread: THREAD, role: "assistant", text: REPLY, name: "sidevoice-web", time: 1, session: "s1", audio: "playing" }] }],
  ["Muted", { ...CALL, micEnabled: false }],
  ["Can't receive", { ...CALL, people: [person("holding")] }],
  ["Offline", { ...CALL, people: [person("offline")] }],
  ["Reconnecting", { ...CALL, reconnecting: true, reconnectShown: true }],
];

function Card({ facts }: { facts: Record<string, unknown> }) {
  const [store] = useState(() => { const store = createRoomStore(); store.patch(facts as never); return store; });
  const [layout] = useState(() => createCallLayoutStore(null));
  const host = useMemo<CallControlsHost>(() => {
    const state: CallControlsState = { call: { ...store.getState().callCard, version: 2, since: 1 }, level: 0, pointerInside: false, alwaysExpanded: true, muteShortcut: "⌃⌥M" };
    return { subscribe: (listener) => { listener(state); return () => {}; }, run: () => {}, layout: () => {}, drag: () => {} };
  }, [store]);
  return <RoomStoreContext.Provider value={store}>
    <CallLayoutContext.Provider value={layout}><CardWindow><CallCard host={host} t={translator()} /></CardWindow></CallLayoutContext.Provider>
  </RoomStoreContext.Provider>;
}

type Args = { format: CardFormat; size: CardSize };

/** Every moment, in the page's card preference (set before a card is drawn). */
function Moments({ format, size }: Args) {
  const [set, setSet] = useState(false);
  useLayoutEffect(() => { setFloatingCard({ format, size }); setSet(true); }, [format, size]);
  return set && <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 16 }}>
    {MOMENTS.map(([name, facts]) => <div key={name}><p className="catalogue-label">{name}</p><Card facts={facts} /></div>)}
  </div>;
}

const meta = {
  title: "Product/Call/Floating card · picture and title card",
  args: { format: "pip", size: "m" },
  argTypes: { size: { control: "inline-radio", options: ["s", "m", "l"], description: "The card's size (Settings › Floating card): one for the page." }, format: { control: false } },
  beforeEach: () => {
    const before = localStorage.getItem(FLOATING_CARD_KEY);
    return () => { if (before === null) localStorage.removeItem(FLOATING_CARD_KEY); else localStorage.setItem(FLOATING_CARD_KEY, before); };
  },
  render: (args) => <Moments {...args} />,
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The picture-in-picture: the call screen, small. */
export const Picture: Story = { name: "Picture-in-picture" };
/** The title card, its controls out. On a page of its own (the format is one for the page). */
export const TitleCard: Story = { name: "Title card", tags: ["!autodocs"], args: { format: "card" } };
