import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { IconButton } from "./IconButton";
import { AddIcon, CloseIcon, CopyIcon, MoreBelowIcon, PlayIcon, SendIcon, SettingsIcon } from "./Icons";

/* A button that is only an icon: its label is its name and its tooltip (ds-polish/icon-button.md). */
const meta = {
  title: "Primitives/IconButton",
  component: IconButton,
  args: { label: "Settings", onClick: fn(), children: <SettingsIcon /> },
  argTypes: {
    variant: { control: "inline-radio", options: ["ghost", "secondary", "tonal", "primary", "danger"] },
    size: { control: "inline-radio", options: ["xs", "sm", "md", "lg"] },
    shape: { control: "inline-radio", options: ["square", "circle"] },
  },
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

const SIZES = ["xs", "sm", "md", "lg"] as const;
const VARIANTS = ["ghost", "secondary", "tonal", "primary"] as const;

/** Every size in every look, square and circle: 24/32/40/48, radius a quarter of the box. */
export const SizesAndLooks: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content repeat(8, max-content)", gap: "12px 16px", alignItems: "center" }}>
      <span />
      {SIZES.flatMap((size) => [<p key={size + "s"} className="catalogue-label" style={{ margin: 0 }}>{size} square</p>, <p key={size + "c"} className="catalogue-label" style={{ margin: 0 }}>{size} circle</p>])}
      {VARIANTS.map((variant) => <div key={variant} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{variant}</p>
        {SIZES.flatMap((size) => (["square", "circle"] as const).map((shape) =>
          <span key={size + shape}><IconButton variant={variant} size={size} shape={shape} label="Add"><AddIcon /></IconButton></span>))}
      </div>)}
    </div>
  ),
};

/** Where each copy in the product would land (the duplicates it replaces). */
export const InUse: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row">
        <IconButton size="xs" shape="circle" variant="secondary" label="Cancel this turn"><CloseIcon /></IconButton>
        <IconButton size="xs" shape="circle" variant="secondary" label="Listen again"><PlayIcon /></IconButton>
        <IconButton size="sm" variant="tonal" label="Copy"><CopyIcon /></IconButton>
        <IconButton size="sm" label="Close"><CloseIcon /></IconButton>
        <IconButton label="Settings"><SettingsIcon /></IconButton>
        <IconButton shape="circle" variant="secondary" elevated label="Jump to the latest"><MoreBelowIcon /></IconButton>
        <IconButton shape="circle" variant="primary" label="Send"><SendIcon /></IconButton>
      </div>
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>Turn cancel and replay (xs circle), Snippet copy (sm tonal), close (sm ghost), header settings (md ghost), latest-jump (md circle elevated), Composer send (primary circle).</span>
    </div>
  ),
};

const INTERACTIONS = ["rest", "hover", "press", "focus", "disabled"] as const;
export const InteractionStates: Story = {
  name: "Hover, press, focus",
  parameters: { pseudo: { hover: [".is-hover"], active: [".is-press"], focusVisible: [".is-focus"] } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `max-content repeat(${INTERACTIONS.length}, max-content)`, gap: "12px 16px", alignItems: "center" }}>
      <span />
      {INTERACTIONS.map((state) => <p key={state} className="catalogue-label" style={{ margin: 0 }}>{state}</p>)}
      {VARIANTS.map((variant) => <div key={variant} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{variant}</p>
        {INTERACTIONS.map((state) => <span key={state}>
          <IconButton variant={variant} size="sm" tooltip={false} label="Add" className={state === "press" ? "is-hover is-press" : `is-${state}`} disabled={state === "disabled"}><AddIcon /></IconButton>
        </span>)}
      </div>)}
    </div>
  ),
};
