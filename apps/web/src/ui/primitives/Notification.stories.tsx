import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { Button } from "./Button";
import { DownloadsIcon, RefreshIcon, UpdateIcon } from "../icons/Icons";
import { Notification, NotificationRegion, useNotificationPresence } from "./Notification";

/* Said outside the page's flow, raised over it, for the person to act on or put away: today only the update notice
 * (Product/Updates/UpdateNotice, where it hangs and how it compares with an inline Alert). Not an Alert, which is in the
 * flow beside what it is about — an error is always an Alert. A raised white surface (not tinted), its icon in its tone,
 * its words on one line cut short before its one action (secondary, with its icon), then ×. A pill while it is one line; a
 * card where it may take two (a phone) or has a title over a body. It drops in and fades (the Motion switch: "still" only
 * fades). Where it hangs is its caller's, in a NotificationRegion (a landmark, "Notifications", with its polite live region). */
const meta = {
  title: "Primitives/Notification",
  component: Notification,
  args: { tone: "accent", lines: 1, children: "Sidevoice 0.4.0 is ready" },
  argTypes: {
    tone: { control: "inline-radio", options: ["accent", "neutral", "positive"] },
    lines: { control: "inline-radio", options: [1, 2] },
  },
} satisfies Meta<typeof Notification>;
export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};
const restart = <Button variant="secondary" size="sm"><RefreshIcon />Restart to update</Button>;

/** Its parts, as its args say: an action and a × are always offered here. */
export const Playground: Story = {
  render: (args) => <Notification {...args} icon={<UpdateIcon size={16} />} action={restart} onDismiss={noop} dismissLabel="Hide until a newer version" />,
};

/** From the simplest to the fullest: words alone with their ×; with an action; each tone's own icon; a title over a body (a
 *  card); words too long for their width, cut short before the action; two lines on a phone's width. */
export const Variants: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <Notification onDismiss={noop}>Your settings were saved</Notification>
      <Notification icon={<UpdateIcon size={16} />} action={restart} onDismiss={noop} dismissLabel="Hide until a newer version">Sidevoice 0.4.0 is ready</Notification>
      <Notification tone="positive" onDismiss={noop}>The update was installed</Notification>
      <Notification tone="neutral" onDismiss={noop}>Nothing new since yesterday</Notification>
      <Notification icon={<UpdateIcon size={16} />} title="Sidevoice 0.4.0 is ready" action={restart} onDismiss={noop}>Restart when the call ends: nothing you said is lost.</Notification>
      <div style={{ width: 380 }}>
        <Notification icon={<UpdateIcon size={16} />} action={<Button variant="secondary" size="sm"><DownloadsIcon />Download</Button>} onDismiss={noop}>
          Version 12.345.6789-beta.12+build.20261013 available
        </Notification>
      </div>
      <div style={{ width: 358 }}>
        <Notification lines={2} icon={<UpdateIcon size={16} />} action={<Button variant="secondary" size="sm"><DownloadsIcon />Download</Button>} onDismiss={noop}>
          Version 12.345.6789-beta.12+build.20261013 available
        </Notification>
      </div>
    </div>
  ),
};

/** On a phone's width: across it (12px insets), its words on two lines before they are cut, a card. */
export const OnAPhone: Story = {
  name: "On a phone",
  render: () => (
    <div style={{ width: 390, padding: 12, boxSizing: "border-box", background: "var(--sv-bg)" }}>
      <div className="catalogue-stack">
        <Notification lines={2} style={{ width: "100%" }} icon={<UpdateIcon size={16} />} action={restart} onDismiss={noop}>Sidevoice 0.4.0 is ready</Notification>
        <Notification lines={2} style={{ width: "100%" }} icon={<UpdateIcon size={16} />} action={<Button variant="secondary" size="sm"><RefreshIcon />Reload</Button>} onDismiss={noop}>
          A new version of Sidevoice is ready
        </Notification>
      </div>
    </div>
  ),
};

/** How it comes and goes, in its region: Show drops it in as it fades in, × or Hide sends it 4px up as it fades out; the
 *  page's focus, if it was in it, goes on to the main region. With the toolbar's Motion on "still" (what reduced motion gets),
 *  it only fades. Show again while it leaves: it comes back at once. */
export const Motion: Story = {
  render: function Render() {
    const [shown, setShown] = useState<string | null>("Sidevoice 0.4.0 is ready");
    const box = useRef<HTMLDivElement>(null);
    const { item, leaving } = useNotificationPresence(shown, box);
    return (
      <div className="catalogue-stack" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="secondary" size="sm" onClick={() => setShown("Sidevoice 0.4.0 is ready")}>Show</Button>
          <Button variant="ghost" size="sm" onClick={() => setShown(null)}>Hide</Button>
        </div>
        <div style={{ minHeight: 64, padding: 8, borderRadius: 14, background: "var(--sv-stage-bg)" }}>
          <NotificationRegion>
            {item && <Notification ref={box} leaving={leaving} icon={<UpdateIcon size={16} />} action={restart} onDismiss={() => setShown(null)}>{item}</Notification>}
          </NotificationRegion>
        </div>
      </div>
    );
  },
};
