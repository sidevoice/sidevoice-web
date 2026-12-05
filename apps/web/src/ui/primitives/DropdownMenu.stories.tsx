import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
import { CaptionsIcon, CopyIcon, EditIcon, PlayRecordingIcon, MoreIcon, TranscriptLinesIcon, UnlinkIcon } from "../icons/Icons";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub } from "./DropdownMenu";
import { ContextMenu, ContextMenuGroup, ContextMenuItem, ContextMenuSeparator, ContextMenuSub } from "./ContextMenu";
import { Tooltip } from "./Tooltip";

/* A button's menu (DropdownMenu) and a row's context menu (ContextMenu): one surface and one item recipe (per-component
 * §15). Items are [icon 16] label [›], one line each. The order: ordinary items, a separator, then the destructive ones
 * last, in the danger's ink with their icon (Delete when something is deleted, Unlink when a connection is broken and
 * nothing is lost). Groups may carry a small heading. Opened from the keys (Enter, Space or ↓ on its trigger), a dropdown
 * shows and goes at once, and what the keys reach wears the focus ring. */
const meta = {
  title: "Primitives/Menus",
  component: DropdownMenu,
  args: {
    label: "Options for release",
    trigger: <IconButton size="sm" tooltip={false} label="Options for release"><MoreIcon /></IconButton>,
    children: <><DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem><DropdownMenuItem icon={<CopyIcon />}>Copy title</DropdownMenuItem></>,
    align: "start",
  },
  argTypes: { align: { control: "inline-radio", options: ["start", "center", "end"] } },
  parameters: { layout: "centered" },
} satisfies Meta<typeof DropdownMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A menu drawn open: each in a frame of its own on the docs page, so one open menu never holds the page (a menu takes
 *  the page's pointer and scroll while it is open). */
const held = { docs: { story: { inline: false, height: "320px" } } };
const frame = (node: ReactNode) => <div style={{ minHeight: 260, paddingTop: 8 }}>{node}</div>;
const remove = <DropdownMenuItem danger icon={<UnlinkIcon />}>Remove from this device</DropdownMenuItem>;

/** Drawn open, so the menu shows without a press; the trigger closes and opens it again (from the keys, at once). */
export const Dropdown: Story = { args: { defaultOpen: true }, parameters: held, render: (args) => frame(<DropdownMenu {...args} />) };

/** The ordinary items, a hairline, then the destructive one: last, in the danger's ink, with its icon. */
export const SeparatorAndDestructive: Story = {
  name: "With separator + destructive",
  args: { defaultOpen: true, children: <>
    <DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem>
    <DropdownMenuItem icon={<CopyIcon />}>Copy title</DropdownMenuItem>
    <DropdownMenuSeparator />
    {remove}
  </> },
  parameters: held,
  render: (args) => frame(<DropdownMenu {...args} />),
};

/** Groups under a small heading (it names the group to a screen reader too); a separator before the destructive item. */
export const GroupLabels: Story = {
  name: "With group labels",
  args: { defaultOpen: true, children: <>
    <DropdownMenuGroup label="Conversation">
      <DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem>
      <DropdownMenuItem icon={<CopyIcon />}>Copy title</DropdownMenuItem>
    </DropdownMenuGroup>
    <DropdownMenuGroup label="Voice">
      <DropdownMenuItem icon={<PlayRecordingIcon />}>Listen again</DropdownMenuItem>
      <DropdownMenuItem icon={<CaptionsIcon />}>Show captions</DropdownMenuItem>
    </DropdownMenuGroup>
    <DropdownMenuSeparator />
    {remove}
  </> },
  parameters: held,
  render: (args) => frame(<DropdownMenu {...args} />),
};

/** An item that opens a menu beside it: rest the pointer on Copy, or press → on it (← goes back; Escape closes the menu). */
export const Submenu: Story = {
  args: { defaultOpen: true, children: <>
    <DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem>
    <DropdownMenuSub label="Copy" icon={<CopyIcon />}>
      <DropdownMenuItem>Title</DropdownMenuItem>
      <DropdownMenuItem icon={<TranscriptLinesIcon />}>Transcript</DropdownMenuItem>
    </DropdownMenuSub>
    <DropdownMenuSeparator />
    {remove}
  </> },
  parameters: held,
  render: (args) => frame(<DropdownMenu {...args} />),
};

/** One start column for every label: an item with no icon keeps the slot where others have one. A label too long for
 *  the surface is cut short with an ellipsis (its whole text stays its accessible name). */
export const Alignment: Story = {
  args: { defaultOpen: true, children: <>
    <DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem>
    <DropdownMenuItem>Details</DropdownMenuItem>
    <DropdownMenuItem>A label far too long for any menu, cut short at the surface's edge with an ellipsis</DropdownMenuItem>
  </> },
  parameters: held,
  render: (args) => frame(<DropdownMenu {...args} />),
};

/** The overlays' order (--sv-z-tooltip over --sv-z-popover): rest the pointer on Rename, or reach it with the keys, and
 *  its tooltip is drawn over the menu, where it used to be drawn under it. */
export const TooltipOverMenu: Story = {
  name: "Tooltip over a menu",
  args: { defaultOpen: true, children: <>
    <Tooltip action content="Every device you use shows the new name"><DropdownMenuItem icon={<EditIcon />}>Rename</DropdownMenuItem></Tooltip>
    <DropdownMenuItem icon={<CopyIcon />}>Copy title</DropdownMenuItem>
    <DropdownMenuSeparator />
    {remove}
  </> },
  parameters: held,
  render: (args) => frame(<DropdownMenu {...args} />),
};

/** The same options with the secondary click where the row is (a long press on touch; Shift+F10 or the Menu key on a
 *  focused row), with a group heading, a submenu and the destructive item last. It opens with no motion; the item
 *  chosen blinks once before it closes. */
export const Context: Story = {
  name: "Context menu (secondary click)",
  render: () => (
    <ContextMenu label="Options for release" items={<>
      <ContextMenuGroup label="Conversation">
        <ContextMenuItem icon={<EditIcon />}>Rename</ContextMenuItem>
        <ContextMenuSub label="Copy" icon={<CopyIcon />}>
          <ContextMenuItem>Title</ContextMenuItem>
          <ContextMenuItem icon={<TranscriptLinesIcon />}>Transcript</ContextMenuItem>
        </ContextMenuSub>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuItem danger icon={<UnlinkIcon />}>Remove from this device</ContextMenuItem>
    </>}>
      <div className="ui-card" style={{ padding: 24 }}>Right-click here</div>
    </ContextMenu>
  ),
};
