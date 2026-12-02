import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { App } from "../../app/App";
import { UnpairedStage } from "./Unpaired";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import { translator } from "../../i18n/translator";
import "../call/call-view.css";

/* A device paired with nothing (decided, V11 B, operator 2026-12-02). "This device is not paired with any machine. Pair it to
 * join." is said where the call's space shows the call though this device has no pairing at all: the desktop app, this
 * computer's service there and no pairing with it yet (a device with nothing at all to show has the no-machine screen instead:
 * Product/Room/RoomShell/NoMachine). The stage itself is the state: a creature at rest, the sentence under it, and a primary
 * Pair a machine (the pairing dialog; the runtime that opens it is not here). The join's line says it to assistive tech only.
 *
 * The creature is drawn exactly as every agent's is (features/avatar, a still face drawn sharp in its square), never the old
 * Sidevoice mascot:
 *   the room's agent — when the room still lists a conversation (the one the stage would show, else the call's, else the first),
 *     that conversation's creature, and the tile takes its colour;
 *   the agent to come — when it lists none (an unpaired device usually lists none), the purple creature in headphones the New
 *     conversation panel waits with (AGENT_TO_COME, seed "new").
 * Each frame is the real room; the layout is the story's viewport's, so each story is one screen. */

const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
/** In the desktop app, this computer's service running, and this device paired with nothing (not even it): no conversation. */
const UNPAIRED = { ...BASE_FACTS, inApp: true, localHostAvailable: true, localHostStatus: RUNNING,
  pairings: [], callNode: null, machineLinks: {}, people: [], roomBinding: null, ws: null, sessionId: null };
/** The same, with the room still listing the conversations of a machine it was paired with (sidevoice-web first). */
const UNPAIRED_LISTED = { ...UNPAIRED, people: BASE_FACTS.people };

function Frame({ caption, height, children }: { caption: string; height: number; children: ReactNode }) {
  return (
    <section aria-label={caption}>
      <p className="catalogue-label">{caption}</p>
      <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>{children}</div>
    </section>
  );
}

const room = (caption: string, height: number, facts: Record<string, unknown>) =>
  () => <AppHost members={desktopApp()}><Frame caption={caption} height={height}><RoomPage facts={facts} height={height} /></Frame></AppHost>;

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Room/Unpaired",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop window of the app, paired with nothing and listing no conversation: the agent to come on the stage. */
export const Desktop: Story = { name: "Desktop · the agent to come", render: room("Desktop · no conversation listed: the agent to come", 720, UNPAIRED) };

/** The same window with the room still listing a machine's conversations: sidevoice-web's creature on the stage, at rest. */
export const DesktopAgent: Story = { name: "Desktop · the room's agent", render: room("Desktop · a conversation listed: its agent's creature", 720, UNPAIRED_LISTED) };

/** At a phone's width, listing no conversation. A phone itself never shows it (it runs no service of its own: paired with
 *  nothing, it has the no-machine screen); this is the narrow layout, as a narrow window of the app draws it. */
export const Phone: Story = { name: "Phone · the agent to come", globals: PHONE, render: room("Phone · no conversation listed: the agent to come", 760, UNPAIRED) };

/** At a phone's width, the room still listing a machine's conversations: sidevoice-web's creature. */
export const PhoneAgent: Story = { name: "Phone · the room's agent", globals: PHONE, render: room("Phone · a conversation listed: its agent's creature", 760, UNPAIRED_LISTED) };

/** The state on its own, which creature in each case: a desktop stage's size and a phone's, with no conversation listed (the
 *  agent to come) and with one (its agent's). */
export const WhichCreature: Story = {
  name: "Which creature",
  render: () => {
    const text = translator()("session.reach.unpaired");
    const tile = (facts: Record<string, unknown>, caption: string) => (
      <SeededRoom facts={facts}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "start" }}>
          <section aria-label={caption + " · desktop"}><p className="catalogue-label">{caption} · desktop stage</p>
            <div className="call-stage" style={{ width: 720, height: 460, padding: 0 }}><UnpairedStage text={text} /></div></section>
          <section aria-label={caption + " · phone"}><p className="catalogue-label">{caption} · phone stage</p>
            <div className="call-stage" style={{ width: 360, height: 560, padding: 0 }}><UnpairedStage text={text} /></div></section>
        </div>
      </SeededRoom>
    );
    return (
      <div style={{ display: "grid", gap: 32 }}>
        {tile(UNPAIRED, "No conversation listed: the agent to come")}
        {tile(UNPAIRED_LISTED, "A conversation listed (sidevoice-web): its agent's creature")}
      </div>
    );
  },
};
