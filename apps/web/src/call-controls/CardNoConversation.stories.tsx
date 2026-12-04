import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { CallCard } from "./CallCard";
import { CardWindow } from "./CallCard.stories";
import type { CallControlsHost, CallControlsState } from "./host";
import { cardSnapshot } from "../test/call-card";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import { CallLayoutContext, createCallLayoutStore } from "../state/call-layout";
import { FLOATING_CARD_KEY, setFloatingCard, type CardFormat } from "../state/floating-card";
import { translator } from "../i18n/translator";

/* The desktop app's floating card in a call with no conversation to show (none in the call, none listed): it draws the agent to
 * come (AGENT_TO_COME, the purple creature in headphones the unpaired stage and the New conversation panel wait with), exactly as
 * every agent's creature is drawn. The old mascot (the Sidevoice bars with a face) is gone (operator, 2026-12-04). The format is
 * the page's preference, one for the whole page: one format per story, put back after. */

/** A call with no conversation: the host relays it once and carries nothing back. */
function Card() {
  const [store] = useState(createRoomStore);
  const [layout] = useState(() => createCallLayoutStore(null));
  const host = useMemo<CallControlsHost>(() => {
    const state: CallControlsState = { call: cardSnapshot({ participants: [] }), level: 0, pointerInside: false, alwaysExpanded: false, muteShortcut: "⌃⌥M" };
    return { subscribe: (listener) => { listener(state); return () => {}; }, run: () => {}, layout: () => {}, drag: () => {} };
  }, []);
  return (
    <RoomStoreContext.Provider value={store}>
      <CallLayoutContext.Provider value={layout}><CardWindow><CallCard host={host} t={translator()} /></CardWindow></CallLayoutContext.Provider>
    </RoomStoreContext.Provider>
  );
}

/** The page's card preference in `format` before the card is drawn. */
function Formatted({ format, children }: { format: CardFormat; children: ReactNode }) {
  const [set, setSet] = useState(false);
  useLayoutEffect(() => { setFloatingCard({ format, size: "m" }); setSet(true); }, [format]);
  return set ? children : null;
}

const meta = {
  title: "Product/Call/Floating card · no conversation",
  args: { format: "avatar" },
  beforeEach: () => {
    const before = localStorage.getItem(FLOATING_CARD_KEY);
    return () => { if (before === null) localStorage.removeItem(FLOATING_CARD_KEY); else localStorage.setItem(FLOATING_CARD_KEY, before); };
  },
  render: ({ format }) => <Formatted format={format}><Card /></Formatted>,
} satisfies Meta<{ format: CardFormat }>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Just the avatar: the agent to come, on nothing. */
export const AvatarFormat: Story = { name: "Just the avatar" };
/** The title card: the agent to come in its face. On a page of its own (the format is one for the page). */
export const TitleCard: Story = { name: "Title card", tags: ["!autodocs"], args: { format: "card" } };
