import type { Meta, StoryObj } from "@storybook/react-vite";
import { App } from "../../app/App";
import { UnpairedStage } from "./Unpaired";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import { UnpairedLookScope, type UnpairedLook } from "../../lib/unpaired-look";
import { translator } from "../../i18n/translator";
import "../call/call-view.css";

/* The open unpaired decision (V11, operator 2026-12-01: "design it"). "This device is not paired with any machine. Pair it to
 * join." is said where the call's space shows the call though this device has no pairing at all: the desktop app, this computer's
 * service there and no pairing with it yet (a device with nothing at all to show has the no-machine screen instead:
 * Product/Room/RoomShell/NoMachine). Today the join's line over the call bar says it, before any tap, with nothing to press; the
 * stage says "Choose a conversation to talk to."
 *
 *   Today — the join's line, a standing note; nothing to press.
 *   A · notice with Pair a machine — an inline warning Alert in the room's notices, Pair a machine (the pairing dialog) its
 *     action and a ×; put away, it stays away while the device stays unpaired. The join's line says nothing.
 *   B · the stage itself — the stage becomes the state: Sidevoice's creature resting, the sentence, and a primary Pair a machine,
 *     on every screen. The join's line keeps saying it to assistive tech only (read out as it comes, as today).
 *
 * Each frame holds one option (UnpairedLookScope), whatever the toolbar's "Unpaired" puts on the rest of the catalogue (the app's
 * switch: lib/unpaired-look.ts, `unpaired-look` under `sidevoice.variants`). Pressing Pair a machine asks the runtime, which is not
 * here. The frames share one document: what the page finds by id is the first frame's. */

interface Option { look: UnpairedLook; name: string; note: string }
const OPTIONS: Option[] = [
  { look: "current", name: "Today", note: "the join's line over the call bar, a standing note; the stage asks to choose a conversation" },
  { look: "alert", name: "A · notice with Pair a machine", note: "warning Alert in the room's notices, Pair a machine + ×; the join's line says nothing" },
  { look: "stage", name: "B · the stage itself", note: "the stage: Sidevoice's creature resting, the sentence, primary Pair a machine; the line, to screen readers only" },
];

const RUNNING = { state: "running", reachable: true, installed: true, service: "launchd", core: { version: "0.4.0", api: 1 }, calls: 0 };
/** In the desktop app, this computer's service running, and this device paired with nothing (not even it). */
const UNPAIRED = { ...BASE_FACTS, inApp: true, localHostAvailable: true, localHostStatus: RUNNING,
  pairings: [], callNode: null, machineLinks: {}, people: [], roomBinding: null, ws: null, sessionId: null };

function Caption({ option }: { option: Option }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{option.name}</h3><p className="catalogue-label">{option.note}</p></>;
}

/** A room per option, stacked: a room is laid out for the story's whole viewport (its media queries read the window). */
function Rooms({ height }: { height: number }) {
  return (
    <AppHost members={desktopApp()}>
      <div style={{ display: "grid", gap: 28 }}>
        {OPTIONS.map((option) => (
          <section key={option.look} aria-label={option.name}>
            <Caption option={option} />
            <UnpairedLookScope look={option.look}>
              <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>
                <RoomPage facts={UNPAIRED} height={height} />
              </div>
            </UnpairedLookScope>
          </section>
        ))}
      </div>
    </AppHost>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Room/Unpaired options",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop window of the app, paired with nothing: the whole room, one option over the next. */
export const Desktop: Story = { name: "Desktop · in the room", render: () => <Rooms height={720} /> };

/** At a phone's width, paired with nothing: the whole room, one option over the next. A phone itself never shows it today (it
 *  runs no service of its own: paired with nothing, it has the no-machine screen); this is the narrow layout of each option, as a
 *  narrow window of the app would draw it. */
export const Phone: Story = { name: "Phone · in the room", globals: PHONE, render: () => <Rooms height={760} /> };

/** B's state on its own, at a desktop stage's size and at a phone's, in the room's tile. */
export const Stage: Story = {
  name: "B · the stage state",
  render: () => {
    const text = translator()("session.reach.unpaired");
    return (
      <SeededRoom facts={UNPAIRED}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "start" }}>
          <div className="call-stage" style={{ width: 720, height: 460, padding: 0 }}><UnpairedStage text={text} /></div>
          <div className="call-stage" style={{ width: 360, height: 560, padding: 0 }}><UnpairedStage text={text} /></div>
        </div>
      </SeededRoom>
    );
  },
};
