import type { Meta, StoryObj } from "@storybook/react-vite";
import { DeliveryMark, TranscriptReceipt } from "./MessageBubble";
import { receiptView } from "../../state/room-session-state.js";
import "./transcript.css";

/* What a sent message says about itself, as a mark beside its time: on its way (clock), delivered (one tick, in the time's grey),
 * unconfirmed (one tick, dimmer), read (two ticks, in the accent) and, when the message did not go or may not have, the warning
 * in the danger colour ("Not sent", "Delivery unconfirmed"; web#634). The transcript draws TranscriptReceipt; the stage's card and the floating
 * card draw the lighter DeliveryMark. A status this version does not know has no mark at all. The words are the mark's title and
 * its name for assistive tech (hover a mark). */

const STATES = ["pending", "sending", "delivered", "unconfirmed", "read", "uncertain", "not_sent", "from-a-newer-core"];

const meta = {
  title: "Product/Conversation/Receipts",
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Table({ mark }: { mark: (state: string) => import("react").ReactNode }) {
  return (
    <table style={{ borderCollapse: "collapse", font: "var(--sv-font-sm) var(--sv-font-sans)", color: "var(--sv-text)" }}>
      <tbody>
        {STATES.map((state) => (
          <tr key={state}>
            <td style={{ padding: "6px 24px 6px 0", fontFamily: "var(--sv-font-mono)" }}>{state}</td>
            <td style={{ padding: "6px 24px 6px 0", minWidth: 32 }}>{mark(state) ?? <span style={{ opacity: 0.5 }}>no mark</span>}</td>
            <td style={{ padding: "6px 0", color: "var(--sv-text-muted)" }}>{receiptView(state).label || "no words"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The transcript's marks, one per status the core can report. */
export const Transcript: Story = { render: () => <Table mark={(state) => <TranscriptReceipt state={state} />} /> };

/** The stage card's and the floating card's marks: the same statuses, as drawings without the tick pair. */
export const StageAndCard: Story = { render: () => <Table mark={(state) => <DeliveryMark state={state} />} /> };
