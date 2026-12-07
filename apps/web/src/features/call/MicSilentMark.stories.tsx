import type { Meta, StoryObj } from "@storybook/react-vite";
import { CallToolbar } from "./CallToolbar";
import { App } from "../../app/App";
import { BASE_FACTS } from "../../journeys/shots";
import { RoomPage } from "../../journeys/room-page";
import { AppHost, SeededRoom, desktopApp } from "../../journeys/catalogue-kit";
import "./call-view.css";

/* How the microphone's button is marked while the microphone gives no sound though the person has not muted it (another app holds
 * it). Decided (operator 2026-12-02): the room says it in the warning Alert at the top of its notices, with Choose microphone and
 * a ×; on the call bar's microphone, no ring but two marks together — a small mustard dot on the button's rim at its top end
 * corner (the status colours' amber, its edge the warning's ink, parted from the button by a ring of the dock), and the
 * microphone's icon dimmed to the disabled ink. Dimmed, not disabled: the button works as ever, and its tooltip and description
 * keep the sentence (a screen reader hears it with the button's name). The dot comes in with a small pop (at once under reduced
 * motion, or "Still" in the toolbar). The rules: call-view.css "the silent microphone's mark on the room's bar". The desktop app's
 * floating card keeps its warning ring (it has no notices to say the rest).
 *
 * Each story sets the microphone giving sound beside it silent: the bar alone, the same twice its size, and the whole room. Rest
 * on the microphone for its tooltip: the sentence. The frames share one document: what the page finds by id is the first one's. */

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const voice = (microphone: "muted" | "live") => ({ listening: "listening", recognising: 0, playback: "idle", microphone });
/** The call bar alone, in the call; the microphone silent unless `live`. */
const barFacts = (microphone: "muted" | "live") => ({ machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } },
  people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" }, node: NUC.fp, machine: { host: "NUC", id: "connector-nuc" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, ws: {}, sessionId: "s1", micEnabled: true, voiceState: voice(microphone) });
/** The whole room in the call: the microphone silent (the notice at the top, the mark on the button) or giving sound. */
const roomFacts = (microphone: "muted" | "live") => ({ ...BASE_FACTS, micEnabled: true, voiceState: voice(microphone) });
const MOMENTS = [{ microphone: "live", name: "Giving sound (not silent)" }, { microphone: "muted", name: "Silent: the dot on the rim, the icon dimmed" }] as const;

/** The desktop app with the microphone allowed: the room's microphone notices are drawn the same whatever the browser showing
 *  the catalogue allows (so "listening only" never takes the silent notice's place). */
const microphoneApp = () => ({ ...desktopApp(), microphone: { state: async () => "granted", request: async () => "granted" } });

/** The bar under a tile's foot, as the room lays them, with no creature on it. */
function BarOnStage({ microphone, height = 200 }: { microphone: "muted" | "live"; height?: number }) {
  return (
    <SeededRoom facts={barFacts(microphone)}>
      <div className="call-column" style={{ height }}>
        <section className="call-stage"><div className="stage-slot"><div className="stage-tile stage-empty" /></div></section>
        <CallToolbar />
      </div>
    </SeededRoom>
  );
}

/** Not silent beside silent: the bar, the bar twice its size (zoomed in the catalogue only; a desktop's), the whole room. A phone
 *  stacks them. */
function Compared({ phone = false }: { phone?: boolean }) {
  const columns = phone ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))";
  const height = phone ? 760 : 720;
  return (
    <AppHost members={microphoneApp()}>
      <div style={{ display: "grid", gap: 28 }}>
        <div style={{ display: "grid", gridTemplateColumns: columns, gap: "8px 20px" }}>
          {MOMENTS.map((moment) => (
            <section key={moment.microphone} aria-label={moment.name}>
              <p className="catalogue-label">{moment.name}</p>
              <BarOnStage microphone={moment.microphone} />
            </section>
          ))}
        </div>
        {!phone && MOMENTS.map((moment) => (
          <section key={moment.microphone} aria-label={`${moment.name}, ×2`}>
            <p className="catalogue-label">{`${moment.name} · ×2`}</p>
            <div style={{ width: 560, zoom: 2 }}><BarOnStage microphone={moment.microphone} height={200} /></div>
          </section>
        ))}
        {MOMENTS.map((moment) => (
          <section key={moment.microphone} aria-label={`${moment.name}, the room`}>
            <p className="catalogue-label">{`${moment.name} · the room`}</p>
            <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}><RoomPage facts={roomFacts(moment.microphone)} height={height} /></div>
          </section>
        ))}
      </div>
    </AppHost>
  );
}

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Call/Mic silent mark",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop: the microphone giving sound beside it silent, the bar, its close-up and the room (the notice at the top). */
export const Desktop: Story = { render: () => <Compared /> };

/** A phone: the tray takes the screen's width (its buttons down to 40px; the dot keeps its 10px, on the rim at every size). */
export const Phone: Story = { globals: PHONE, render: () => <Compared phone /> };
