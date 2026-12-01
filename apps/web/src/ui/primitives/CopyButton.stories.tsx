import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { CopyButton, type CopyFeedback } from "./CopyButton";
import { Popover } from "./Popover";
import { Button } from "./Button";
import { translator } from "../../i18n/translator";

/* The copy button: copies a text as it is and says how that went, the same everywhere — inside a Snippet, or alone
 * beside text drawn its own way (the new conversation's phrase, Product/Room/AgentMessage). Quiet: no fill of its own,
 * a neutral tint under the pointer. Copied, its icon turns into a ✓ in the accent (a crossfade with a little scale and
 * blur; reduced motion: no transition) and its tooltip says Copied over it for as long, scaling in from the button
 * (reduced motion: a fade); a screen reader hears Copied from a live region. Refused, a warning in the danger colour and
 * "Select and copy" by the button, the text selected. Pressing it here really copies; `feedback` pins a state. */

/** The interface's phrase to say to an agent, in the toolbar's language, with its copy button. */
function OwnText({ feedback }: { feedback?: CopyFeedback }) {
  const t = translator();
  const target = useRef<HTMLSpanElement>(null);
  const text = t("connect.phrase");
  return <div className="catalogue-row" style={{ position: "relative" }}><span ref={target}>{text}</span><CopyButton text={text} label={t("sidebar.newCopy")} feedback={feedback} target={target} /></div>;
}

const meta = {
  title: "Primitives/CopyButton",
  component: OwnText,
  args: { feedback: undefined },
  argTypes: { feedback: { control: "inline-radio", options: [undefined, "copied", "failed"], description: "Pins the button in a feedback state." } },
  // Room above for the Copied tooltip, below for Select and copy.
  decorators: [(Story) => <div style={{ maxWidth: 520, paddingBlock: 48 }}><Story /></div>],
} satisfies Meta<typeof OwnText>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Press it: the ✓ and Copied for a second and a half, then the copy button again. */
export const Playground: Story = {};

/** Each state held in place: at rest, copied (✓ and its Copied tooltip), refused (warning and Select and copy). */
export const States: Story = {
  render: () => <div className="catalogue-stack" style={{ gap: 64 }}><OwnText /><OwnText feedback="copied" /><OwnText feedback="failed" /></div>,
};

/** Inside a popover (the new conversation's panel): copying keeps it open and the focus on the button, whichever way
 *  the browser copies. */
export const InAPopover: Story = {
  name: "In a popover",
  render: () => {
    const t = translator();
    return <Popover label={t("sidebar.new")} trigger={<Button variant="secondary">{t("sidebar.new")}</Button>} side="bottom"><OwnText /></Popover>;
  },
};
