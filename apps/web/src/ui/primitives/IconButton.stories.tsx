import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { IconButton } from "./IconButton";
import { AddIcon, CaptionsIcon, CaptionsOffIcon, CloseIcon, ConversationsIcon, CopyIcon, MicrophoneIcon, MicrophoneOffIcon, MoreIcon, ReplayIcon, SendIcon, SettingsIcon, ToLatestArrowIcon, TurnCancelIcon, TurnMicIcon } from "../icons/Icons";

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

/** On (`on`): a toggle that is on, or a control whose panel is open, in the call dock's colours — the accent's soft fill and ink (the
 *  dock's ⋮ and transcript while open), with tone danger a muted microphone's soft red (the dock's muted pair) — never the tonal's
 *  ochre (operator, 2026-12-04: a call control that is on never turns mustard). A toggle whose icon says it needs none: captions
 *  off is struck through, as on the dock. Off, then on, on the floating card's raised circles and as ghosts. */
export const On: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "max-content repeat(4, max-content)", gap: "12px 20px", alignItems: "center" }}>
      <span />
      {["Conversations (list)", "Muted", "Captions (icon alone)", "⋯ open"].map((label) => <p key={label} className="catalogue-label" style={{ margin: 0 }}>{label}</p>)}
      {(["secondary", "ghost"] as const).map((variant) => [false, true].map((on) => (
        <div key={variant + on} style={{ display: "contents" }}>
          <p className="catalogue-label" style={{ margin: 0 }}>{variant} · {on ? "on" : "off"}</p>
          <span><IconButton variant={variant} shape="circle" size="sm" on={on} aria-expanded={on} label="Conversations"><ConversationsIcon /></IconButton></span>
          <span><IconButton variant={variant} shape="circle" size="sm" tone={on ? "danger" : undefined} on={on} aria-pressed={on} label={on ? "Unmute" : "Mute"}>{on ? <MicrophoneOffIcon /> : <MicrophoneIcon />}</IconButton></span>
          <span><IconButton variant={variant} shape="circle" size="sm" aria-pressed={on} label={on ? "Hide captions" : "Show captions"}>{on ? <CaptionsIcon /> : <CaptionsOffIcon />}</IconButton></span>
          <span><IconButton variant={variant} shape="circle" size="sm" on={on} aria-expanded={on} label="More options"><MoreIcon /></IconButton></span>
        </div>
      )))}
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
        <IconButton size="sm" label="Copy"><CopyIcon /></IconButton>
        <IconButton size="sm" label="Close"><CloseIcon /></IconButton>
        <IconButton label="Settings"><SettingsIcon /></IconButton>
        <IconButton shape="circle" variant="secondary" elevated label="Jump to the latest"><ToLatestArrowIcon /></IconButton>
        <IconButton shape="circle" variant="primary" label="Send"><SendIcon /></IconButton>
      </div>
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>Turn cancel (xs circle secondary) and replay (xs circle ghost), Snippet copy (sm ghost, quiet: CopyButton), close (sm ghost), header settings (md ghost), the way back to the latest (md circle elevated: the JumpToLatest composite), Composer send (primary circle).</span>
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

/* Every look in every state, as Button's (Primitives/Button › Hover, press, focus): the tonal with its hue's edge and the
 * secondary's depth, sinking when pressed; disabled and blocked (aria-disabled, still focusable) alike; busy, its spinner in
 * its own colours. The elevated circle (the way back to the latest line) floats: pressed, its shadow tightens instead of
 * sinking into the page. */
const INTERACTIONS = ["rest", "hover", "press", "focus", "disabled", "blocked", "busy"] as const;
const STATE_LOOKS = [...VARIANTS.map((variant) => ({ name: variant, variant, elevated: false })), { name: "secondary elevated", variant: "secondary" as const, elevated: true }];
export const InteractionStates: Story = {
  name: "Hover, press, focus",
  parameters: { pseudo: { hover: [".is-hover"], active: [".is-press"], focusVisible: [".is-focus"] } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `max-content repeat(${INTERACTIONS.length}, max-content)`, gap: "12px 16px", alignItems: "center" }}>
      <span />
      {INTERACTIONS.map((state) => <p key={state} className="catalogue-label" style={{ margin: 0 }}>{state}</p>)}
      {STATE_LOOKS.map(({ name, variant, elevated }) => <div key={name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
        {INTERACTIONS.map((state) => <span key={state}>
          <IconButton variant={variant} elevated={elevated} shape={elevated ? "circle" : "square"} size={elevated ? "md" : "sm"} tooltip={false} label="Add"
            className={state === "press" ? "is-hover is-press" : `is-${state}`} disabled={state === "disabled" || state === "blocked"}
            blockedBy={state === "blocked" ? "icon-button-states-why" : undefined} loading={state === "busy"}>{elevated ? <ToLatestArrowIcon /> : <AddIcon />}</IconButton>
        </span>)}
      </div>)}
      <span id="icon-button-states-why" hidden>Blocked: the reason the page shows.</span>
    </div>
  ),
};
