import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert } from "@sidevoice/ui/primitives";
import { speakWith, unreached } from "../../state/room-session-state.js";
import { translator } from "../../i18n/translator";

/* Why a machine cannot be reached, said of that machine by the name this device gave it (web#637, web#639): the sentence the room
 * shows as a failure or a note when a call or a request to a machine does not go. A machine that answers that it removed this
 * device (the core's "device.removed", web#639) is told apart from one that is only away, since only the first unpairs; a device with
 * no pairing at all is told to pair. The sentences are the ones the app builds (`unreached`), here in an Alert as a failure strip. */

// The sentences in the page's words, as the app's session is given them; without it the story shows their keys.
speakWith((key: string, params?: Record<string, string | number>) => translator()(key as never, params));

const pairing = { fp: "fp-nuc", host: "NUC", revoked: false };
const facts = (over: Record<string, unknown>) => ({ machinesReady: true, pairings: [pairing], callNode: "fp-nuc", machineLinks: { "fp-nuc": { reach: "ok", via: "node" } }, ...over }) as never;

function Note({ title, say }: { title: string; say: string }) {
  return <div style={{ maxWidth: 560, marginBottom: 12 }}><Alert tone="warning" title={title}>{say}</Alert></div>;
}

const meta = { title: "Product/Call/ReachNotes", tags: ["!autodocs"], parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The machine answered and refused this device's token: it removed this device (the pairing is gone), so the way back is a new code. */
export const DeviceRemoved: Story = {
  render: () => <Note title="Device removed" say={unreached(facts({}), "fp-nuc", true)} />,
};

/** The machine does not answer (away or offline): the pairing stays, and the call joins again when it is back. */
export const MachineAway: Story = {
  render: () => <><Note title="Away" say={unreached(facts({ machineLinks: { "fp-nuc": { reach: "away", via: "" } } }), "fp-nuc")} />
    <Note title="Offline" say={unreached(facts({ machineLinks: { "fp-nuc": { reach: "offline", via: "" } } }), "fp-nuc")} /></>,
};

/** This device has no pairing at all. */
export const NothingPaired: Story = {
  render: () => <Note title="Not paired" say={unreached(facts({ pairings: [] }), "fp-nuc")} />,
};
