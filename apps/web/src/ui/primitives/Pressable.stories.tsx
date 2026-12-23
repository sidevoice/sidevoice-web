import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pressable } from "./Pressable";
import { ChevronIcon } from "../icons/Icons";

/* A button whose look is its content: an avatar that opens a menu, a heading that opens its details, a tile drawn as a picture
 * of what it chooses. None of a button's own look — only the controls' states: the theme's wash on hover and on press, over
 * whatever it is, and the keyboard's ring, in its content's `shape` (rounded, circle; square without it). An action with words
 * or an icon of its own is a Button or an IconButton. The sizes and padding here are the story's: a place gives its Pressable
 * its geometry. */
const meta = {
  title: "Primitives/Pressable",
  component: Pressable,
  args: { disabled: false, shape: "rounded" },
  argTypes: { shape: { control: "inline-radio", options: [undefined, "rounded", "circle"] } },
} satisfies Meta<typeof Pressable>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A heading that opens its details: hover it, press it, Tab to it. */
export const OpensItsDetails: Story = {
  render: (args) => <Pressable {...args} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 8px" }}>
    <span style={{ fontWeight: "var(--sv-weight-semibold)" }}>Claude</span><span style={{ color: "var(--sv-text-muted)" }}>in this conversation</span><ChevronIcon size={14} />
  </Pressable>,
};

/** An avatar that opens a menu: its name is its label (aria-label), the picture is all that shows; its washes are round. */
export const Avatar: Story = {
  args: { shape: "circle" },
  render: (args) => <Pressable {...args} aria-label="Your account" style={{ display: "grid", placeItems: "center", width: 40, height: 40 }}>
    <span aria-hidden style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: "50%", background: "var(--sv-accent-soft)", color: "var(--sv-accent-text)", fontWeight: "var(--sv-weight-semibold)" }}>R</span>
  </Pressable>,
};

/** Disabled: no wash, no press. */
export const Disabled: Story = { ...OpensItsDetails, args: { disabled: true } };
