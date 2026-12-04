import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { ConnectionStatsDialog } from "./ConnectionStatsDialog";
import { Screen } from "../../journeys/catalogue-kit";

/* The call's diagnostics, opened from the call bar's ⋮: its eyebrow and title, the two figures (how long recognition and a
 * response take), the connection's facts, the stages of the last turn and the aggregates, and at its foot when it was last
 * updated, Refresh and Copy. The runtime opens it, owns its buttons and writes every figure and row into it by id, and is
 * not here: this is its frame, each figure at its dash and the status saying it is collecting. Opened in place rather than as
 * a modal, so the catalogue stays usable around it. */

function Opened() {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // Open as an attribute, not show(): show() would focus it and scroll the overview board to it.
  useEffect(() => { box?.querySelector<HTMLDialogElement>("dialog#connection-stats")?.setAttribute("open", ""); }, [box]);
  return <Screen height={760}><div ref={setBox} style={{ display: "grid", height: "100%", placeItems: "center" }}><ConnectionStatsDialog /></div></Screen>;
}

const meta = {
  title: "Product/Call/ConnectionStatsDialog",
  component: ConnectionStatsDialog,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 920 } },
} satisfies Meta<typeof ConnectionStatsDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Its frame, before the runtime has written anything into it. */
export const Frame: Story = { render: () => <Opened /> };
