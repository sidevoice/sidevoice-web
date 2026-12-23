import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState, type ReactNode } from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { PopoverSurface } from "./Popover";
import { CopyButton } from "./CopyButton";
import { IconButton } from "./IconButton";
import { CloseIcon, CopyIcon, MicrophoneIcon, SettingsIcon, SkipIcon } from "../icons/Icons";
import { InfoTip } from "./InfoTip";
import { Keys } from "./Keys";
import { OverlayPortalProvider, Tooltip } from "./Tooltip";
import { uiText } from "../text";

/* Hover or keyboard focus on a desktop; a tap on touch. `action` for a button that does something: a press does it and
 * puts the tooltip away. */
const meta = {
  title: "Primitives/Tooltip",
  component: Tooltip,
  args: { content: "Settings", children: <Button size="icon" variant="ghost" tone="neutral" aria-label="Settings"><SettingsIcon /></Button> },
  parameters: { layout: "centered" },
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Explains: Story = {};
export const Action: Story = { args: { action: true } };
export const LongContent: Story = { args: { content: "Plays while the agent works, so a silence never reads as a dropped call.", children: <Button variant="secondary">Hover me</Button> } };

/** Hovered, the pointer can move onto the bubble and it stays (WCAG 1.4.13); Escape puts it away without moving focus. */
export const Hoverable: Story = { args: { content: "Move onto me: I stay while the pointer is on me or on the button.", children: <Button variant="secondary">Hover me</Button> } };

/* The tooltip as decided (V6 C, the plain raised white: ui/styles/tokens.css --sv-tooltip-*), over the grounds it opens on — the page,
 * a card, the call's stage, and the soft violet ones where the white bubble is hardly lighter than the ground (the room's
 * conversations column, a selected row, an accent Alert, Settings' nav): there its ring and its shadow draw its edge — and on what
 * it opens from: icon buttons (one with its keys, one opening below its trigger), an (i), a badge cut short, the copy button's
 * Copied. Ratios: WCAG 2, its text on the bubble, and its ring on the ground (test/popover-look-css.test.cjs). */

/** A tooltip that says its keys, laid out as the room's shortcut tips are (the room's own read its shortcuts table). */
function tip(label: ReactNode, combo: string, hint?: ReactNode): ReactNode {
  const line = <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{hint ? <span style={{ fontWeight: "var(--sv-weight-semibold)" }}>{label}</span> : label}<Keys combo={combo} /></span>;
  return hint ? <span style={{ display: "grid", gap: 2 }}>{line}<span style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", opacity: 0.8 }}>{hint}</span></span> : line;
}

type Ground = "page" | "card" | "stage" | "column" | "selected" | "alert" | "nav";
const ground = (kind: Ground, label: string, children: ReactNode, tall = false) =>
  <div className={`tooltip-ground tooltip-ground--${kind}${tall ? " tooltip-ground--tall" : ""}`}><span className="tooltip-ground-name">{label}</span>{children}</div>;

function Board() {
  // Its tooltips draw in the board itself, so the theme column the toolbar draws reaches them (they are fixed to the screen).
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const copied = useRef<HTMLSpanElement>(null);
  const holdHint: ReactNode = <>Hold <Keys combo="Space" /> to speak while muted.</>;
  return <section className="tooltip-board">
    <p className="tooltip-board-ratio">{"Text 16.1:1 (Grafito 15.4) · ring 1.3:1 on any ground (Grafito 1.9–2.0) · the bubble against a soft violet ground 1.0–1.3:1"}</p>
    <div ref={setPortal} />
    {portal && <OverlayPortalProvider container={portal}>
      {ground("page", "The page", <>
        <Tooltip pinned content={"Settings"}><IconButton tooltip={false} label={"Settings"}><SettingsIcon /></IconButton></Tooltip>
        <IconButton label={uiText("ui.copy")}><CopyIcon /></IconButton>
        <IconButton label={uiText("ui.close")}><CloseIcon /></IconButton>
      </>)}
      {ground("stage", "The call's stage", <>
        <Tooltip pinned content={tip("Mute microphone", "⌘D", holdHint)}><IconButton tooltip={false} shape="circle" label={"Mute microphone"}><MicrophoneIcon /></IconButton></Tooltip>
        <Tooltip content={tip("Skip what is playing", "⌘S")}><IconButton tooltip={false} shape="circle" label={"Skip what is playing"}><SkipIcon /></IconButton></Tooltip>
      </>, true)}
      {ground("column", "The conversations column", <Tooltip pinned side="right" content={"Open the conversations"}><IconButton tooltip={false} label={"Open the conversations"}><SettingsIcon /></IconButton></Tooltip>)}
      {ground("selected", "A selected row", <Tooltip pinned content={"Claude Code · via the NUC"}><Badge tooltip={false} tabIndex={0}>{"Claude Code"}</Badge></Tooltip>)}
      {ground("alert", "An accent Alert", <Tooltip pinned side="bottom" content={"Restart to finish updating"}><IconButton tooltip={false} label={"Restart"}><SettingsIcon /></IconButton></Tooltip>)}
      {ground("nav", "Settings' nav", <Tooltip pinned content={"Needs attention"}><Badge tooltip={false} tabIndex={0} status="attention">{"Transcription"}</Badge></Tooltip>)}
      {ground("card", "A card", <span className="catalogue-row">{"Patience"}<InfoTip pinned label={"About patience"}>{"How long a pause can last before your turn ends. With Silence: 2.0 s (Fast), 2.5 s (Normal), 3.5 s (Calm). With Smart, patience also lengthens the wait, and a long enough pause ends the turn anyway."}</InfoTip></span>, true)}
      {ground("card", "A badge cut short", <Tooltip pinned content="GPU · Apple M3 Max (40-core) · Metal"><Badge tooltip={false} tabIndex={0} style={{ maxWidth: 150 }}>GPU · Apple M3 Max (40-core) · Metal</Badge></Tooltip>)}
      {ground("page", "A press's note", <span className="catalogue-row" style={{ position: "relative" }}><span ref={copied}>{"Connect this conversation to Sidevoice."}</span><CopyButton text={"Connect this conversation to Sidevoice."} feedback="copied" target={copied} /></span>)}
    </OverlayPortalProvider>}
  </section>;
}

/** The decided tooltip, in context: over the page, a card, the stage and the soft violet grounds, beside the popover, which is the
 *  same plain raised surface. */
export const OnItsGrounds: Story = {
  name: "On its grounds",
  parameters: { layout: "fullscreen", catalogue: { width: 560 } },
  render: () => <div className="tooltip-board-wrap">
    <Board />
    <section className="tooltip-board">
      <p className="tooltip-board-ratio">{"The popover, the same surface"}</p>
      <PopoverSurface label={"Connect your agent"}>
        <p className="ui-popover-title">{"Connect your agent"}</p>
        <p>{"Paste this into a conversation with your coding agent."}</p>
      </PopoverSurface>
    </section>
  </div>,
};
