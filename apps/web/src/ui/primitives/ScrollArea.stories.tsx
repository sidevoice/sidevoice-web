import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "./ScrollArea";

/* A region that scrolls inside the page — a log, a wide table — reached by the keyboard (Tab to it, then the arrows, Page
 * Up/Down, Home/End), named for assistive technology, its scroll kept inside it. Its size, edge and ground are its place's
 * (the story's here). */
const meta = {
  title: "Primitives/ScrollArea",
  component: ScrollArea,
  args: { label: "Logs of the voice service" },
} satisfies Meta<typeof ScrollArea>;
export default meta;
type Story = StoryObj<typeof meta>;

const LINES = Array.from({ length: 40 }, (_, i) => `12:0${i % 10}:${String(i).padStart(2, "0")}  voice  turn ${i + 1} sent`);

/** A log: Tab to it and scroll it with the keys. */
export const Log: Story = {
  render: (args) => <ScrollArea {...args} style={{ height: 200, maxWidth: 420, padding: "8px 12px", borderRadius: 12, boxShadow: "0 0 0 1px var(--sv-hairline)", fontFamily: "var(--sv-font-mono)", fontSize: "var(--sv-font-sm)" }}>
    {LINES.map((line) => <div key={line}>{line}</div>)}
  </ScrollArea>,
};

/** A table wider than its column, across. */
export const WideTable: Story = {
  args: { label: "Turns" },
  render: (args) => <ScrollArea {...args} style={{ maxWidth: 360, borderRadius: 12, boxShadow: "0 0 0 1px var(--sv-hairline)" }}>
    <table style={{ borderCollapse: "collapse", whiteSpace: "nowrap" }}>
      <thead><tr>{["Turn", "Heard", "Transcribed", "First word", "Spoken", "Total"].map((cell) => <th key={cell} style={{ padding: "6px 12px", textAlign: "start" }}>{cell}</th>)}</tr></thead>
      <tbody>{[1, 2, 3].map((turn) => <tr key={turn}>{[turn, "0.4 s", "0.9 s", "1.3 s", "2.1 s", "4.7 s"].map((cell, i) => <td key={i} style={{ padding: "6px 12px" }}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </ScrollArea>,
};
