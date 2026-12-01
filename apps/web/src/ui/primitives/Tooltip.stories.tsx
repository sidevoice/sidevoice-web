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

type Option = { id: "surface" | "wash"; name: string; ratio: string };

/* The tooltip's colour is decided (V6 C, the raised white: ui/styles/tokens.css --sv-tooltip-*). One option is open beside it, to
 * compare (operator 2026-12-01): the same tooltip with the popover's brand wash at its top (ui/styles/components.css .ui-popover),
 * drawn by the catalogue only (.storybook/catalogue.css, data-option="wash"), not a switch of the product. Each over the grounds it
 * opens on (the page, a card, the call's stage) and on what it opens from: icon buttons (one with its keys), an (i), a badge cut
 * short, the copy button's Copied. Ratios: WCAG 2, the text where the bubble is darkest. */
const OPTIONS: Option[] = [
  { id: "surface", name: "C · raised white (decided)", ratio: "16.8:1 · dark 15.4:1" },
  { id: "wash", name: "C + the popover's brand wash (to compare)", ratio: "14.9:1 at its top · dark 14.3:1" },
];

/** A tooltip that says its keys, laid out as the room's shortcut tips are (the room's own read its shortcuts table). */
function tip(label: ReactNode, combo: string, hint?: ReactNode): ReactNode {
  const line = <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{hint ? <span style={{ fontWeight: "var(--sv-weight-semibold)" }}>{label}</span> : label}<Keys combo={combo} /></span>;
  return hint ? <span style={{ display: "grid", gap: 2 }}>{line}<span style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", opacity: 0.8 }}>{hint}</span></span> : line;
}

function OptionColumn({ option }: { option: Option }) {
  // Its tooltips draw in the column itself, so the column's scope reaches them (they are fixed to the screen, wherever drawn).
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const copied = useRef<HTMLSpanElement>(null);
  const holdHint: ReactNode = <>Hold <Keys combo="Space" /> to speak while muted.</>;
  const ground = (kind: "page" | "card" | "stage", children: ReactNode, tall = false) =>
    <div className={`tooltip-option-ground tooltip-option-ground--${kind}${tall ? " tooltip-option-ground--tall" : ""}`}>{children}</div>;
  return <section className="tooltip-option" data-option={option.id}>
    <h3 className="tooltip-option-name">{option.name}</h3>
    <p className="tooltip-option-ratio">{option.ratio}</p>
    <div ref={setPortal} />
    {portal && <OverlayPortalProvider container={portal}>
      {ground("page", <>
        <Tooltip pinned content={"Settings"}><IconButton tooltip={false} label={"Settings"}><SettingsIcon /></IconButton></Tooltip>
        <IconButton label={uiText("ui.copy")}><CopyIcon /></IconButton>
        <IconButton label={uiText("ui.close")}><CloseIcon /></IconButton>
      </>)}
      {ground("stage", <>
        <Tooltip pinned content={tip("Mute microphone", "⌘D", holdHint)}><IconButton tooltip={false} shape="circle" label={"Mute microphone"}><MicrophoneIcon /></IconButton></Tooltip>
        <Tooltip content={tip("Skip what is playing", "⌘S")}><IconButton tooltip={false} shape="circle" label={"Skip what is playing"}><SkipIcon /></IconButton></Tooltip>
      </>, true)}
      {ground("card", <span className="catalogue-row">{"Patience"}<InfoTip pinned label={"About patience"}>{"How long a pause can last before your turn ends. With Silence: 2.0 s (Fast), 2.5 s (Normal), 3.5 s (Calm). With Smart, patience also lengthens the wait, and a long enough pause ends the turn anyway."}</InfoTip></span>, true)}
      {ground("card", <Tooltip pinned content="GPU · Apple M3 Max (40-core) · Metal"><Badge tooltip={false} tabIndex={0} style={{ maxWidth: 150 }}>GPU · Apple M3 Max (40-core) · Metal</Badge></Tooltip>)}
      {ground("page", <span className="catalogue-row" style={{ position: "relative" }}><span ref={copied}>{"Connect this conversation to Sidevoice."}</span><CopyButton text={"Connect this conversation to Sidevoice."} feedback="copied" target={copied} /></span>)}
    </OverlayPortalProvider>}
  </section>;
}

/** The decided tooltip beside one wearing the popover's brand wash, in context, and the popover it borrows the wash from. */
export const BrandWashOption: Story = {
  name: "Brand wash option",
  parameters: { layout: "fullscreen", catalogue: { width: 760 } },
  render: () => <div className="tooltip-options-board">
    <div className="tooltip-options">{OPTIONS.map((option) => <OptionColumn key={option.id} option={option} />)}</div>
    <section className="tooltip-option">
      <h3 className="tooltip-option-name">{"The popover's wash, for reference"}</h3>
      <PopoverSurface label={"Connect your agent"}>
        <p className="ui-popover-title">{"Connect your agent"}</p>
        <p>{"Paste this into a conversation with your coding agent."}</p>
      </PopoverSurface>
    </section>
  </div>,
};
