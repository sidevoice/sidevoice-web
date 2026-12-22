import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Popover, PopoverClose, PopoverSurface } from "./Popover";
import { ListOption } from "./Select";

/* A small panel anchored to what opened it: a few lines and an action, not a dialog. Its title, its body (muted), and, when
 * the only action is the next step, Got it: primary, small, at the end edge (operator, 2026-12-01). Its surface is the plain raised
 * one, 6px from what opened it, on its start or end edge; words are inset 16px, a list of rows sits in 6px, a long list
 * under a head that stays runs edge to edge (`layout`). The product's own popovers in it: Product/Popovers › In the product. */
const meta = {
  title: "Primitives/Popover",
  component: Popover,
  args: {
    label: "Connect your agent",
    title: "Connect your agent to talk to it",
    side: "bottom",
    trigger: <Button variant="secondary">Open popover</Button>,
    children: <>
      <p>Ask it to connect to Sidevoice.</p>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><PopoverClose asChild><Button variant="primary" size="sm">Got it</Button></PopoverClose></div>
    </>,
  },
  argTypes: { side: { control: "inline-radio", options: ["top", "right", "bottom", "left"] }, align: { control: "inline-radio", options: ["start", "end"] }, layout: { control: "inline-radio", options: ["text", "rows", "list"] } },
  parameters: { layout: "centered" },
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const HeldOpen: Story = { args: { open: true, onOpenChange: () => {} } };

/** A list of rows in the surface's own 6px, drawn still. Too long for its room, it scrolls and ends in a fade. */
export const Rows: Story = {
  render: () => <PopoverSurface label="Voice" layout="rows" className="catalogue-popover-rows">
    {["Automatic", "Rachel", "Adam", "Bella", "Antoni", "Elli", "Josh"].map((name, index) => <ListOption key={name} label={name} checked={index === 1} />)}
  </PopoverSurface>,
};

/** An action listed in a popover (the call's ⋮): a ghost button that is itself a row. */
export const Actions: Story = {
  render: () => <PopoverSurface label="More options" layout="rows">
    <Button variant="ghost" tone="neutral">Connection statistics</Button>
  </PopoverSurface>,
};

/** A head that stays over a list that scrolls (the voice picker): short of room, only the list gives way. */
export const HeadOverList: Story = {
  render: () => <PopoverSurface label="Voice" layout="list">
    <p style={{ padding: "var(--sv-space-1-5) var(--sv-space-3)" }}>Voices</p>
    <div style={{ overflow: "auto", maxHeight: "12rem", padding: "var(--sv-space-1-5)" }}>
      {["Automatic", "Rachel", "Adam", "Bella", "Antoni", "Elli", "Josh"].map((name, index) => <ListOption key={name} label={name} checked={index === 1} />)}
    </div>
  </PopoverSurface>,
};
