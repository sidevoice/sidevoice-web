import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement } from "react";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { RefreshIcon, UpdateIcon } from "./Icons";
import { Snippet } from "./Snippet";

/* One structure, inline first: an icon, a title, a body, its Details, at most one action (secondary, with its icon) and a ×.
 * The tone is the icon and the ring: neutral, accent, positive, warning (amber: needs attention), danger (red: errors only).
 * From the simplest to the most complex, then the alignment board (every variant, side by side), then the two other
 * placements: quiet, and the update notice's toast until it becomes its own Notification. */
const meta = {
  title: "Primitives/Alert",
  component: Alert,
  args: { tone: "accent", title: "The model is downloading", children: "It keeps going if you close Settings." },
  argTypes: {
    tone: { control: "inline-radio", options: ["neutral", "accent", "positive", "warning", "danger"] },
    placement: { control: "inline-radio", options: ["inline", "quiet"] },
  },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};
const retry = <Button variant="secondary" size="sm"><RefreshIcon />Retry</Button>;

export const Playground: Story = {};

/** The simplest: one sentence, no title. The icon sits on the sentence's line. */
export const BodyOnly: Story = { name: "Body only", args: { title: undefined, children: "Logs are kept on this device for seven days." } };

/** A title, and a line of why under it. */
export const TitleAndBody: Story = { name: "Title and body", args: { tone: "warning", title: "This machine has not answered for a while", children: "It was last seen 10 minutes ago." } };

/** The five tones, each a title and a body: red only for an error, amber for what needs attention. */
export const Tones: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <Alert tone="neutral" title="Neutral">Something to know, with no tone of its own.</Alert>
      <Alert tone="accent" title="Accent">A note about what is going on.</Alert>
      <Alert tone="positive" title="Positive">It worked: the machine is connected.</Alert>
      <Alert tone="warning" title="Warning">This machine has not answered for a while.</Alert>
      <Alert tone="danger" title="Danger">The download failed.</Alert>
    </div>
  ),
};

/** One action at its end, secondary and with its icon (Retry carries RefreshIcon): centred on a one-line alert. */
export const WithAction: Story = {
  name: "With an action",
  args: { tone: "danger", title: "Sidevoice isn't running on this computer", children: undefined, action: retry },
};

/** A failure: its sentence, and what was raw about it closed behind Details. `failure` takes an ErrorMessage. */
export const WithDetails: Story = {
  name: "With Details",
  args: { tone: "danger", title: undefined, children: undefined, live: true,
    failure: { text: "The model could not be downloaded. Check the connection and try again.", details: "ECONNRESET: socket hang up (models.example)" } },
};

/** A notice the person puts away: `onDismiss` puts an IconButton xs × at its end, named "Close notice" unless it says
 *  otherwise (`dismissLabel`). */
export const Dismissible: Story = {
  args: { tone: "accent", title: "Sidevoice sends crash reports. Turn this off in Settings.", children: undefined, onDismiss: noop },
};

/** Everything at once: a title, a body, Details, an action and a ×. */
export const Complete: Story = {
  args: { tone: "danger", title: "The download failed", children: "Check the connection and try again.", details: "ECONNRESET: socket hang up (models.example)",
    action: retry, onDismiss: noop },
};

/** What goes under the words, in the message's own column: a command to copy. */
export const WithFooter: Story = {
  name: "With a footer",
  args: { tone: "warning", title: "This machine has no agent connected", children: "Run this where your agent lives, then ask it to connect.",
    footer: <Snippet text="claude mcp add sidevoice -- /opt/sidevoice/bin/connector mcp --stdio" /> },
};

/** The alignment board: the icon, the action and the × on the first line in every variant — with a title or without, one
 *  line or several, with Details, a footer, an action, a ×, or all of them. */
export const Alignment: Story = {
  parameters: { catalogue: { width: 1180 } },
  render: () => {
    const long = "Sidevoice could not reach the machine at its last address. It keeps trying in the background; you can also try again now.";
    const variants: [string, ReactElement][] = [
      ["title + body", <Alert tone="warning" title="This machine has not answered for a while">It was last seen 10 minutes ago.</Alert>],
      ["body only", <Alert tone="accent">A single line, without a title.</Alert>],
      ["body only, several lines", <Alert tone="accent">{long}</Alert>],
      ["title only + action", <Alert tone="danger" title="Sidevoice isn't running on this computer" action={retry} />],
      ["body only + action", <Alert tone="danger" action={retry}>The connection dropped.</Alert>],
      ["several lines + action", <Alert tone="danger" title="The machine is unreachable" action={retry}>{long}</Alert>],
      ["body only + ×", <Alert tone="neutral" onDismiss={noop}>Logs are kept on this device for seven days.</Alert>],
      ["title + ×", <Alert tone="accent" title="Sidevoice sends crash reports. Turn this off in Settings." onDismiss={noop} />],
      ["with Details", <Alert tone="danger" failure={{ text: "Something went wrong with the voice.", details: "format-model\nformat model q5 unsupported" }} />],
      ["with Details + ×", <Alert tone="danger" title="The connector on this device failed and restarted" details={"Code: connector.process_exited\nVersion: Connector 0.3.2"} onDismiss={noop} />],
      ["action + ×", <Alert tone="warning" title="This computer is not answering" action={retry} onDismiss={noop}>{long}</Alert>],
      ["everything", <Alert tone="danger" title="The download failed" details="ECONNRESET: socket hang up" action={retry} onDismiss={noop}
        footer={<Snippet text="npx sidevoice@latest install" />}>Check the connection and try again.</Alert>],
    ];
    return <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "20px 28px", alignItems: "start" }}>
      {variants.map(([name, alert]) => <div key={name} className="catalogue-stack"><p className="catalogue-label">{name}</p>{alert}</div>)}
    </div>;
  },
};

/** Quiet: an icon and a sentence, no fill and no ring, for a hint in a dense place (the logs, a model's facts). Whether it
 *  stays its own look or folds into the box is open (R2 §13). */
export const Quiet: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <Alert placement="quiet">Logs are redacted at their source: tokens, keys and the content of your conversations never get written.</Alert>
      <Alert placement="quiet" tone="warning">Doesn't support English</Alert>
      <Alert placement="quiet" tone="danger" action={<Button variant="secondary" size="sm">Replace key</Button>}>The provider refused this key.</Alert>
    </div>
  ),
};

/** The update notice's toast (UpdateNotice), the only one, until it becomes its own Notification (V1). */
export const UpdateToast: Story = {
  name: "Toast (update notice only)",
  render: () => (
    <div><Alert as="aside" tone="accent" placement="toast" style={{ width: "max-content" }} icon={<UpdateIcon size={16} />} onDismiss={noop} dismissLabel="Hide until a newer version">
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>Version 0.4.0 is available <Button variant="secondary" size="sm">Download</Button></span>
    </Alert></div>
  ),
};
