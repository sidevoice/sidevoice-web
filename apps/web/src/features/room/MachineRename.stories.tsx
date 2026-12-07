import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import type { DetectedAgent, HostAgentsState, HostDeviceView } from "../../state/room-types";
import { MachineList } from "./MachineList";
import "../settings/settings.css";

/* A machine's page (Settings › Machines › NUC) read and being renamed, one beside the other (one over the other on a phone):
 * the name's row is the field's row — one height, a small control's — so the machine's icon, the name or the field's
 * text, and the pencil or Cancel and Save share one centre line in both, and nothing under it moves as one becomes the
 * other (machines.css .host-detail-header--named). On a phone the field keeps the row, level with the icon, and Cancel and
 * Save go under it, together, at its end. The real page on a room seeded with NUC, answering, with its agents and the devices paired
 * with it; the rename is pressed by the story's play. The captions are the catalogue's, not the product's. */

/** A store of the room's, seeded once with what the screen reads. */
function Seeded({ facts, children }: { facts: Record<string, unknown>; children: ReactNode }) {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(facts as never);
    return store;
  });
  return <RoomStoreContext.Provider value={store}>{children}</RoomStoreContext.Provider>;
}

/* ----- Settings › a machine's page: NUC, answering, with its agents and the devices paired with it. */

const NUC = { fp: "fp-nuc", host: "NUC", urls: ["https://nuc.example"], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const CONNECTOR = "/opt/sidevoice/bin/connector";
/** An agent as the connector reports it (HostAgentRow.stories.tsx): installed, everything doable by the connector. */
const agent = (id: string, label: string, version: string, registration: DetectedAgent["registration"]): DetectedAgent => ({
  id, label, version, present: true, registration, connect: "auto", can: { connect: true, update: true, disconnect: true },
  manual: { connect: [{ command: `${id} mcp add sidevoice -- ${CONNECTOR} mcp --stdio` }], disconnect: [{ command: `${id} mcp remove sidevoice` }] },
});
const AGENTS: HostAgentsState = {
  status: "ready", error: null, busy: {}, actionErrors: {},
  value: { agents: [agent("claude", "Claude Code", "2.0.14", "connected"), agent("codex", "Codex", "0.157.0", "not-connected")],
    scanned_at: new Date(Date.now() - 120_000).toISOString(), custom: { command: `${CONNECTOR} mcp --stdio`, snippet: "" } },
};
/** This device, and a phone paired with NUC a week ago. */
const DEVICES: HostDeviceView[] = [
  { device_id: "d-this", name: "MacBook", kind: "code", current: true, created_at: Date.now() - 30 * 86_400_000, last_seen_at: Date.now() },
  { device_id: "d-pixel", name: "Pixel 9", kind: "code", created_at: Date.now() - 7 * 86_400_000, last_seen_at: Date.now() - 3_600_000 },
];
const machineFacts = () => ({
  pairings: [NUC], machinesAt: Date.now(), machinesReady: true, machinesView: { machine: NUC.fp },
  machineLinks: { [NUC.fp]: { reach: "ok", via: "node" } }, hostAgents: { [NUC.fp]: AGENTS },
});

/** The machine's page on its settings pane (the dialog's surface). */
function MachineScreen() {
  return <div style={{ padding: "24px 28px", borderRadius: "var(--sv-radius-xl)", background: "var(--sv-surface)", boxShadow: "0 0 0 1px var(--sv-hairline), var(--sv-shadow-sm)" }}>
    <Seeded facts={machineFacts()}><MachineList /></Seeded>
  </div>;
}

/** For the stories' beforeEach: the machine's devices as NUC lists them; the rest of the room's actions are not there, so
 *  nothing else is asked. Returns what puts the actions back. */
function stubMachineDevices() {
  const before = window.sidevoiceActions;
  window.sidevoiceActions = { ...before, machineDevices: async () => DEVICES } as typeof window.sidevoiceActions;
  return () => { window.sidevoiceActions = before; };
}

const meta = {
  title: "Product/Machines/Renaming a machine",
  tags: ["!autodocs"],
  beforeEach: stubMachineDevices,
  play: async ({ canvasElement }) => {
    canvasElement.querySelectorAll<HTMLElement>("[data-rename=open]").forEach((pane) => pane.querySelector<HTMLButtonElement>(".host-rename-open")?.click());
    await new Promise((resolve) => setTimeout(resolve, 50));
    (document.activeElement as HTMLElement | null)?.blur();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Pair({ phone = false }: { phone?: boolean }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: phone ? "minmax(0, 1fr)" : "repeat(2, 540px)", gap: 24, alignItems: "start" }}>
      {(["read", "open"] as const).map((state) => (
        <figure key={state} data-rename={state} style={{ display: "grid", gap: 8, margin: 0, minWidth: 0 }}>
          <figcaption className="catalogue-label">{state === "read" ? "Read: the name and its pencil" : "Renaming: the field, Cancel and Save"}</figcaption>
          <MachineScreen />
        </figure>
      ))}
    </div>
  );
}

/** A desktop's settings pane: read, and being renamed. */
export const Desktop: Story = { render: () => <Pair /> };

/** A phone: read, and being renamed — the field level with the icon, Cancel and Save under it. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { catalogue: { width: 0 } },
  render: () => <Pair phone />,
};
