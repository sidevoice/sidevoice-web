import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { IconButton } from "./IconButton";
import { AddIcon, CloseIcon, CopyIcon, ReplayIcon, SendIcon, SettingsIcon, ToLatestArrowIcon, TurnCancelIcon, TurnMicIcon } from "../icons/Icons";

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
        <IconButton size="xs" shape="circle" label="Listen again"><ReplayIcon /></IconButton>
        <IconButton size="sm" variant="tonal" label="Copy"><CopyIcon /></IconButton>
        <IconButton size="sm" label="Close"><CloseIcon /></IconButton>
        <IconButton label="Settings"><SettingsIcon /></IconButton>
        <IconButton shape="circle" variant="secondary" elevated label="Jump to the latest"><ToLatestArrowIcon /></IconButton>
        <IconButton shape="circle" variant="primary" label="Send"><SendIcon /></IconButton>
      </div>
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>Turn cancel (xs circle secondary) and replay (xs circle ghost), Snippet copy (sm tonal), close (sm ghost), header settings (md ghost), the way back to the latest (md circle elevated: the JumpToLatest composite), Composer send (primary circle).</span>
    </div>
  ),
};

/** The round buttons on a turn: was three copies, each with its own class, glyph, size and focus ring (T20): the transcript's ×
 *  (`.turn-cancel`), the stage pill's × (PersonTurn's own button: 24px, its own cross glyph, a raw rgb() fill) and the replay on a
 *  reply (`.listen-again`, 22px). Now every one is an IconButton xs circle: the × is CancelTurn (secondary, TurnCancelIcon) on the
 *  transcript's pill, a draft and the stage's pill alike, the replay ListenAgain (ghost, ReplayIcon); each reaches 36–44px for a
 *  finger through its hit area, not its drawing. */
export const OnATurn: Story = {
  name: "On a turn",
  render: () => (
    <div className="catalogue-row" style={{ gap: 20 }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 9, padding: "6px 6px 6px 14px", borderRadius: 999, background: "var(--sv-chat-person-bg, var(--sv-accent-soft))", color: "var(--sv-chat-person-fg, var(--sv-text))" }}>
        <TurnMicIcon size={16} />
        <IconButton size="xs" shape="circle" variant="secondary" label="Cancel sending"><TurnCancelIcon /></IconButton>
      </span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "var(--sv-font-xs)", color: "var(--sv-text-muted)" }}>
        10:24 <IconButton size="xs" shape="circle" label="Listen again"><ReplayIcon /></IconButton>
      </span>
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
