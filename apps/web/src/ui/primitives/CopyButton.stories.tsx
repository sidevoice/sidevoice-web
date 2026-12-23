import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { CopyButton, type CopyFeedback } from "./CopyButton";
import { Popover } from "./Popover";
import { Button } from "./Button";
import { Alert } from "./Alert";

/* The copy button, the one copy action: copies a text as it is and says how that went, the same everywhere — inside a
 * Snippet, alone beside text drawn its own way (the new conversation's phrase, Product/Room/AgentMessage), or labelled
 * among other actions (Copy details, an Alert's action; Labelled, below). As an icon it is quiet: no fill of its own,
 * a neutral tint under the pointer. Copied, its icon turns into a ✓ in the accent (a crossfade with a little scale and
 * blur; reduced motion: no transition) and its tooltip says Copied over it for as long, scaling in from the button
 * (reduced motion: a fade); a screen reader hears Copied from a live region. Refused, a warning in the danger colour and
 * "Select and copy" by the button, the text selected. Pressing it here really copies; `feedback` pins a state. */

/** The interface's phrase to say to an agent, in the toolbar's language, with its copy button. */
function OwnText({ feedback }: { feedback?: CopyFeedback }) {
  const target = useRef<HTMLSpanElement>(null);
  const text = "Connect this conversation to Sidevoice.";
  return <div className="catalogue-row" style={{ position: "relative", width: "fit-content" }}><span ref={target}>{text}</span><CopyButton text={text} label={"Copy the message for your agent"} feedback={feedback} target={target} /></div>;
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
    return <Popover label={"New conversation"} trigger={<Button variant="secondary">{"New conversation"}</Button>} side="bottom"><OwnText /></Popover>;
  },
};

/** Labelled: its name beside the icon, a Button of the role its row gives it — ghost as a quiet helper in place (Copy
 *  details on a failed service's card), neutral among neutral tools (a log's Copy), secondary as an Alert's or a dialog's
 *  supporting action. The same behaviour as the icon: the icon crossfades to a ✓ and a Copied note shows over it for a
 *  second and a half, said to a screen reader; its name never changes, so it never changes width. Refused: a warning in
 *  the icon's place and the note says "Could not copy" where what it copies is not on screen (nothing to select), or
 *  "Select and copy" with its target's text selected, for four seconds — in its tooltip, not under it, so among other
 *  actions (an Alert's) it covers nothing in the flow. Press any to copy; each row below holds one state. */
export const Labelled: Story = {
  render: () => {
    const details = JSON.stringify({ state: "service-failed", service: "launchd", attempts: 2, limit: 3 }, null, 2);
    const row = (title: string, feedback?: CopyFeedback) => <div style={{ display: "grid", gap: feedback ? 44 : 8 }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{title}</p>
      <div className="catalogue-row" style={{ alignItems: "center", gap: feedback ? "48px 44px" : "12px 28px" }}>
        <CopyButton labelled variant="ghost" size="sm" label={"Copy details"} text={details} feedback={feedback} />
        <CopyButton labelled variant="ghost" tone="neutral" size="sm" text={details} feedback={feedback} />
        <CopyButton labelled variant="secondary" size="sm" label={"Copy command"} text={"npx sidevoice@latest pair-device"} feedback={feedback} />
        <CopyButton labelled variant="secondary" label={"Copy as text"} text={details} feedback={feedback} />
        <CopyButton labelled variant="tonal" size="sm" label={"Copy code"} text={"SV1.example"} feedback={feedback} />
      </div>
    </div>;
    return <div className="catalogue-stack" style={{ gap: 40 }}>
      {row("At rest — press to copy: ghost (accent), ghost neutral, secondary sm and md, tonal")}
      {row("Copied (pinned)", "copied")}
      {row("Refused (pinned), nothing on screen to select", "failed")}
    </div>;
  },
};

/** Copy details in an Alert: the failure's action, a secondary sm with its icon (Alert's own rule for its one action),
 *  copying what the alert does not show (the failure's details, as the service reported them). Refused, its note says so
 *  over the button, never over the alert's words (the third). */
export const CopyDetailsInAnAlert: Story = {
  name: "Copy details in an Alert",
  render: () => {
    const details = JSON.stringify({ key: "start.failed", step: "service-start", attempts: 2, limit: 3, at: "2026-12-01T10:12:00.000Z" }, null, 2);
    return <div className="catalogue-stack" style={{ gap: 64, maxWidth: 520 }}>
      <Alert tone="danger" title={"The service couldn't start"} details={"launchctl: service exited with code 78"}
        action={<CopyButton labelled variant="secondary" size="sm" label={"Copy details"} text={details} />}>
        {"It stopped while starting. Copy the details and retry."}
      </Alert>
      <Alert tone="danger" title={"This code expired or was already used. Run pair-device again."}
        action={<CopyButton labelled variant="secondary" size="sm" label={"Copy command"} text={"npx sidevoice@latest pair-device"} feedback="copied" />} />
      <Alert tone="danger" title={"The service couldn't start"} details={"launchctl: service exited with code 78"}
        action={<CopyButton labelled variant="secondary" size="sm" label={"Copy details"} text={details} feedback="failed" />}>
        {"It stopped while starting. Copy the details and retry."}
      </Alert>
    </div>;
  },
};
