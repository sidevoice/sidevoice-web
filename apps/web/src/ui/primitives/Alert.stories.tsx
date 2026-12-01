import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement } from "react";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { RefreshIcon } from "../icons/Icons";
import { Snippet } from "./Snippet";

/* One structure, inline first: an icon, a title, a body, its Details, at most one action (secondary, with its icon), and
 * its ×, which every alert has, in every tone and placement (operator, 2026-12-01): nothing turns it off. Press it: the
 * alert goes until its cause changes (its tone or its words). The tone is the icon and the ring: neutral, accent, positive,
 * warning (amber: needs attention), danger (red: errors only). From the simplest to the most complex, then the alignment
 * board (every variant, side by side), then the other placement: quiet. */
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

/** Put away by its ×: an IconButton xs at its end, named "Close notice" unless it says otherwise (`dismissLabel`). With
 *  no `onDismiss` the alert keeps the dismissal itself until its cause changes (here: until the story is drawn again); a
 *  caller that keeps it somewhere that outlives the alert (a notice seen, an error cleared) passes `onDismiss` and hides it. */
export const Dismissible: Story = {
  args: { tone: "accent", title: "Sidevoice sends crash reports. Turn this off in Settings.", children: undefined },
};

/** Everything at once: a title, a body, Details, an action and its ×. */
export const Complete: Story = {
  args: { tone: "danger", title: "The download failed", children: "Check the connection and try again.", details: "ECONNRESET: socket hang up (models.example)",
    action: retry },
};

/** What goes under the words, in the message's own column: a command to copy. */
export const WithFooter: Story = {
  name: "With a footer",
  args: { tone: "warning", title: "This machine has no agent connected", children: "Run this where your agent lives, then ask it to connect.",
    footer: <Snippet text="claude mcp add sidevoice -- /opt/sidevoice/bin/connector mcp --stdio" /> },
};

/** The alignment board: the icon, the action and the × on the first line in every variant — with a title or without, one
 *  line or several, with Details, a footer, an action, or all of them; the × in every one. */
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
      ["body only, neutral", <Alert tone="neutral">Logs are kept on this device for seven days.</Alert>],
      ["title only", <Alert tone="accent" title="Sidevoice sends crash reports. Turn this off in Settings." />],
      ["with Details", <Alert tone="danger" failure={{ text: "Something went wrong with the voice.", details: "format-model\nformat model q5 unsupported" }} />],
      ["title + Details", <Alert tone="danger" title="The connector on this device failed and restarted" details={"Code: connector.process_exited\nVersion: Connector 0.3.2"} />],
      ["several lines + action, warning", <Alert tone="warning" title="This computer is not answering" action={retry}>{long}</Alert>],
      ["everything", <Alert tone="danger" title="The download failed" details="ECONNRESET: socket hang up" action={retry}
        footer={<Snippet text="npx sidevoice@latest install" />}>Check the connection and try again.</Alert>],
    ];
    return <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "20px 28px", alignItems: "start" }}>
      {variants.map(([name, alert]) => <div key={name} className="catalogue-stack"><p className="catalogue-label">{name}</p>{alert}</div>)}
    </div>;
  },
};

/** A narrow column (under 480px: a phone's notices, a full-screen dialog, a popover): the action goes under the words, at
 *  their start edge, and the × stays at the end of the first line; the words keep the column's width. The same alerts at
 *  360px and at 560px, where the action is back on the first line. The layout follows the alert's own width, not the
 *  screen's, so a narrow column on a desktop does the same. */
export const NarrowColumn: Story = {
  name: "Narrow column: the action under the words",
  parameters: { catalogue: { width: 980 } },
  render: () => {
    const update = <Button variant="secondary" size="sm"><RefreshIcon />Restart</Button>;
    const alerts = (): [string, ReactElement][] => [
      ["the update notice", <Alert tone="accent" title="Sidevoice 0.36.0 is ready" action={update}>Restart to finish updating. Your conversations stay as they are.</Alert>],
      ["title only + action", <Alert tone="danger" title="Sidevoice isn't running on this computer" action={retry} />],
      ["body only + action", <Alert tone="warning" action={<Button variant="secondary" size="sm">Choose microphone</Button>}>Your microphone is sending silence.</Alert>],
      ["everything", <Alert tone="danger" title="The download failed" details="ECONNRESET: socket hang up" action={retry}>Check the connection and try again.</Alert>],
      ["no action: the × alone stays beside the words", <Alert tone="accent" title="Sidevoice sends crash reports. Turn this off in Settings." />],
    ];
    return <div style={{ display: "grid", gridTemplateColumns: "360px 560px", gap: "20px 28px", alignItems: "start" }}>
      {(["360px", "560px"] as const).map((width) => <div key={width} className="catalogue-stack">
        <p className="catalogue-label">{width}</p>
        {alerts().map(([name, alert]) => <div key={name} className="catalogue-stack" style={{ gap: 6 }}><p className="catalogue-label">{name}</p>{alert}</div>)}
      </div>)}
    </div>;
  },
};

/** Open (T8c, for the human): where the × goes in a narrow column. Shipped: it stays at the end of the first line, where every
 *  alert has it. The option: it goes under with the action, at the end of that line, so the words get the whole column. */
export const NarrowColumnOptions: Story = {
  name: "Narrow column: where the × goes (open)",
  parameters: { catalogue: { width: 760 } },
  render: () => {
    const options = [["shipped", "× on the first line"], ["under", "option: × under, with the action"]] as const;
    return <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 360px)", gap: 28, alignItems: "start" }}>
      {options.map(([option, name]) => <div key={option} className={option === "under" ? "catalogue-stack alert-option-under" : "catalogue-stack"}>
        <p className="catalogue-label">{name}</p>
        <Alert tone="accent" title="Sidevoice 0.36.0 is ready" action={<Button variant="secondary" size="sm"><RefreshIcon />Restart</Button>}>Restart to finish updating.</Alert>
        <Alert tone="warning" title="Sidevoice can only listen" action={<Button variant="secondary" size="sm">Allow microphone</Button>}>It can't hear you until the microphone is allowed.</Alert>
        <Alert tone="danger" action={retry}>The connection dropped.</Alert>
      </div>)}
    </div>;
  },
};

/** Quiet: an icon and a sentence, no fill and no ring, for a hint in a dense place (the logs, a model's facts) — and its ×,
 *  as every alert's, kept inside the line's edge. Whether it stays its own look or folds into the box is open (R2 §13). */
export const Quiet: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <Alert placement="quiet">Logs are redacted at their source: tokens, keys and the content of your conversations never get written.</Alert>
      <Alert placement="quiet" tone="warning">Doesn't support English</Alert>
      <Alert placement="quiet" tone="danger" action={<Button variant="secondary" size="sm">Replace key</Button>}>The provider refused this key.</Alert>
    </div>
  ),
};
