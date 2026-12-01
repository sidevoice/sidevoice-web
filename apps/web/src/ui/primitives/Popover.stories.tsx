import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Popover, PopoverClose } from "./Popover";

/* A small panel anchored to what opened it: a few lines and an action, not a dialog. Its title, its body (muted), and, when
 * the only action is the next step, Got it: primary, small, at the end edge (operator, 2026-12-01). How it is branded is an
 * open decision (V5): toolbar "Popover", and Branding options, beside the product's own popovers. */
const meta = {
  title: "Primitives/Popover",
  component: Popover,
  args: {
    label: "Connect your agent",
    side: "bottom",
    trigger: <Button variant="secondary">Open popover</Button>,
    children: <>
      <p className="ui-popover-title">Connect your agent to talk to it</p>
      <p>Ask it to connect to Sidevoice.</p>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><PopoverClose asChild><Button variant="primary" size="sm">Got it</Button></PopoverClose></div>
    </>,
  },
  argTypes: { side: { control: "inline-radio", options: ["top", "right", "bottom", "left"] }, align: { control: "inline-radio", options: ["start", "center", "end"] } },
  parameters: { layout: "centered" },
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const HeldOpen: Story = { args: { open: true, onOpenChange: () => {} } };
