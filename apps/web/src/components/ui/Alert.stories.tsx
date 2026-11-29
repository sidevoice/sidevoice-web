import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { Snippet } from "./Snippet";

const meta = {
  title: "Primitives/Alert",
  component: Alert,
  args: { tone: "accent", title: "The model is downloading", children: "It keeps going if you close Settings." },
  argTypes: { tone: { control: "inline-radio", options: ["accent", "positive", "warning", "danger"] } },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Tones: Story = {
  render: () => (
    <div className="catalogue-stack">
      <Alert tone="neutral" title="Neutral">Something to know, with no tone of its own.</Alert>
      <Alert tone="accent" title="Accent">A note about what is going on.</Alert>
      <Alert tone="positive" title="Positive">It worked: the machine is connected.</Alert>
      <Alert tone="warning" title="Warning">This machine has not answered for a while.</Alert>
      <Alert tone="danger" title="Danger">The download failed.</Alert>
    </div>
  ),
};

export const WithActionAndDetails: Story = {
  args: { tone: "danger", title: "The download failed", children: "Check the connection and try again.", details: "ECONNRESET: socket hang up (models.example)", action: <Button variant="secondary" size="sm">Retry</Button> },
};

export const BodyOnly: Story = { args: { title: undefined, children: "A single line, without a title." } };

/** A notice the person puts away: `onDismiss` puts an IconButton xs × at its top end, named `dismissLabel` (the room's crash and
 *  failure strips). */
export const Dismissible: Story = {
  args: { tone: "accent", title: "Sidevoice sends crash reports. Turn this off in Settings.", children: undefined, onDismiss: () => {}, dismissLabel: "Close" },
};

/** The four placements: inline in the page's flow; a banner, full width under the header with only its bottom edge; a toast,
 *  a raised pill that drops in (an update waiting); quiet, an icon and a sentence with no fill or ring. */
export const Placements: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <p className="catalogue-label">inline</p>
      <Alert tone="warning" title="This machine has not answered for a while" action={<Button variant="secondary" size="sm">Retry</Button>}>It was last seen 10 minutes ago.</Alert>
      <p className="catalogue-label">banner</p>
      <div style={{ marginInline: -16 }}><Alert tone="danger" placement="banner" title="Sidevoice isn't running on this computer" action={<Button variant="primary" size="sm">Start</Button>} /></div>
      <p className="catalogue-label">toast</p>
      <div><Alert tone="accent" placement="toast" style={{ width: "max-content" }} onDismiss={() => {}} dismissLabel="Hide until a newer version">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>Version 0.4.0 is available <Button variant="primary" size="sm">Download</Button></span>
      </Alert></div>
      <p className="catalogue-label">quiet</p>
      <Alert placement="quiet">Logs are redacted at their source: tokens, keys and the content of your conversations never get written.</Alert>
      <Alert placement="quiet" tone="warning">Doesn't support English</Alert>
      <Alert placement="quiet" tone="danger" action={<Button variant="secondary" size="sm">Replace key</Button>}>The provider refused this key.</Alert>
    </div>
  ),
};

/** What goes under the words, in the message's own column: a command to copy. */
export const WithFooter: Story = {
  args: { tone: "warning", title: "This machine has no agent connected", children: "Run this where your agent lives, then ask it to connect.",
    footer: <Snippet text="claude mcp add sidevoice -- /opt/sidevoice/bin/connector mcp --stdio" /> },
};
