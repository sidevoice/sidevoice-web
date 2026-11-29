import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert } from "../../components/ui/Alert";
import { translator } from "../../i18n/translator";

/* A call the page lost (a reload, or the phone's web view ending) is joined again by the app itself, with the turns the person
 * said meanwhile (web#635, web#639's sibling for the room): while it joins the room says so, and if it cannot the call is
 * given up and the room says that. The strips are the room's failure notes (an Alert with only words); the rejoin itself has
 * no other part on the page. */

function Note({ tone, k }: { tone: "warning" | "danger"; k: "room.failure.deviceAbsentRejoining" | "room.failure.callNotResumed" }) {
  return <div style={{ maxWidth: 560 }}><Alert tone={tone} live>{translator()(k)}</Alert></div>;
}

const meta = { title: "Product/Call/RejoinNotes", tags: ["!autodocs"], parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The room no longer has this device and the app is joining again: no tap needed. */
export const Rejoining: Story = { render: () => <Note tone="warning" k="room.failure.deviceAbsentRejoining" /> };

/** The rejoin did not work: the call is over and the person starts it again. */
export const CallNotResumed: Story = { render: () => <Note tone="danger" k="room.failure.callNotResumed" /> };
