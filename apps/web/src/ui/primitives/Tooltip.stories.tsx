import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState, type ReactNode } from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { CopyButton } from "./CopyButton";
import { IconButton } from "./IconButton";
import { CloseIcon, CopyIcon, MicrophoneIcon, SettingsIcon, SkipIcon } from "../icons/Icons";
import { InfoTip } from "./InfoTip";
import { Keys, shortcutTip } from "./Keys";
import { OverlayPortalProvider, Tooltip } from "./Tooltip";
import { translator } from "../../i18n/translator";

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

type Option = { id: "soft" | "ink" | "surface" | "brand"; name: string; ratio: string };

/* The open decision (V6): the tooltip's colour, every option side by side, each over the grounds it opens on (the page, a
 * card, the call's stage) and on what it opens from: icon buttons (one with its keys), an (i), a badge cut short, the copy
 * button's Copied. The toolbar's "Tooltip" switch puts one option on the whole catalogue. Ratios: WCAG 2, text on bubble. */
const OPTIONS: Option[] = [
  { id: "soft", name: "A · soft lavender (today)", ratio: "13.6:1 · dark 13.5:1" },
  { id: "ink", name: "B · ink", ratio: "16.8:1 · dark (inverse) 17.0:1" },
  { id: "surface", name: "C · raised white", ratio: "16.8:1 · dark 15.4:1" },
  { id: "brand", name: "D · berenjena", ratio: "11.0:1 · dark 10.5:1" },
];

function OptionColumn({ option }: { option: Option }) {
  const t = translator();
  // Its tooltips draw in the column itself, so the column's scope reaches them (they are fixed to the screen, wherever drawn).
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const copied = useRef<HTMLSpanElement>(null);
  const holdHint: ReactNode = t("session.mic.holdHint", { key: "\u0000" }).split("\u0000").flatMap((part, index) => index ? [<Keys key="k" combo={t("settings.shortcuts.space")} />, part] : [part]);
  const ground = (kind: "page" | "card" | "stage", children: ReactNode, tall = false) =>
    <div className={`tooltip-option-ground tooltip-option-ground--${kind}${tall ? " tooltip-option-ground--tall" : ""}`}>{children}</div>;
  return <section className="tooltip-option" data-sv-tooltip={option.id}>
    <h3 className="tooltip-option-name">{option.name}</h3>
    <p className="tooltip-option-ratio">{option.ratio}</p>
    <div ref={setPortal} />
    {portal && <OverlayPortalProvider container={portal}>
      {ground("page", <>
        <Tooltip pinned content={t("header.settings")}><IconButton tooltip={false} label={t("header.settings")}><SettingsIcon /></IconButton></Tooltip>
        <IconButton label={t("ui.copy")}><CopyIcon /></IconButton>
        <IconButton label={t("ui.close")}><CloseIcon /></IconButton>
      </>)}
      {ground("stage", <>
        <Tooltip pinned content={shortcutTip(t("session.mic.mute"), "mute", holdHint)}><IconButton tooltip={false} shape="circle" label={t("session.mic.mute")}><MicrophoneIcon /></IconButton></Tooltip>
        <Tooltip content={shortcutTip(t("toolbar.skip"), "skip")}><IconButton tooltip={false} shape="circle" label={t("toolbar.skip")}><SkipIcon /></IconButton></Tooltip>
      </>, true)}
      {ground("card", <span className="catalogue-row">{t("voice.patience")}<InfoTip pinned label={t("voice.patience.infoLabel")}>{t("voice.patience.info")}</InfoTip></span>, true)}
      {ground("card", <Tooltip pinned content="GPU · Apple M3 Max (40-core) · Metal"><Badge tooltip={false} tabIndex={0} style={{ maxWidth: 150 }}>GPU · Apple M3 Max (40-core) · Metal</Badge></Tooltip>)}
      {ground("page", <span className="catalogue-row" style={{ position: "relative" }}><span ref={copied}>{t("connect.phrase")}</span><CopyButton text={t("connect.phrase")} feedback="copied" target={copied} /></span>)}
    </OverlayPortalProvider>}
  </section>;
}

/** Every colour option side by side, in context (open decision V6; the default stays A until one is picked). */
export const ColourOptions: Story = {
  parameters: { layout: "fullscreen", catalogue: { width: 1300 } },
  render: () => <div className="tooltip-options">{OPTIONS.map((option) => <OptionColumn key={option.id} option={option} />)}</div>,
};
