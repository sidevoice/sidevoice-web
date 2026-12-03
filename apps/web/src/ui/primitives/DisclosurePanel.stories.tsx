import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { DisclosureButton } from "./DisclosureButton";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";
import { Field } from "./Field";
import { Input } from "./Input";
import { Segmented } from "./Segmented";
import { Snippet } from "./Snippet";

/* What a disclosure opens (per-component §20): a sunken card attached 8px under its trigger — the sunken ground, a hairline
 * inside its edge, radius 14, 16px padding — holding text, steps, a field or a snippet. It grows from nothing (the grid
 * track 0fr → 1fr) and its content fades in once it has started; it shuts faster, the content going first; the trigger's
 * chevron turns in the same time, landing on the snappy spring. The catalogue's Motion switch (data-motion="still") and reduced motion open
 * and close it at once. Shut, nothing of its content is in the page and the panel is `hidden`; the focus stays on the
 * trigger. Press the triggers: every story is live (useDisclosure wires the button's aria-expanded / aria-controls to the
 * panel). Its two triggers, by what it holds (decided 2026-12-03): a DisclosureButton for secondary options that change
 * something, the quiet link (DisclosureLink) for help and explanations that change nothing. The places that use it, and the
 * rule, are in Product › Disclosures. */
const meta = {
  title: "Primitives/DisclosurePanel",
  component: DisclosurePanel,
  args: { id: "ds-disclosure-panel", open: false },
  argTypes: { id: { control: false }, children: { control: false } },
  parameters: { catalogue: { width: 520 } },
} satisfies Meta<typeof DisclosurePanel>;
export default meta;
type Story = StoryObj<typeof meta>;

const STEPS = <>
  <p>Add Sidevoice to your agent’s list of MCP servers, then start a new conversation with it.</p>
  <Snippet text={'"sidevoice": {\n  "command": "sidevoice",\n  "args": ["mcp", "--stdio"]\n}'} label="Copy the Sidevoice entry" />
</>;

/** A trigger and its panel, live: open when the story says so, then as pressed. */
function Live({ label = "I’ll do it myself", defaultOpen = false, children = STEPS }: { label?: string; defaultOpen?: boolean; children?: ReactNode }) {
  const { buttonProps, panelProps } = useDisclosure({ defaultOpen });
  return (
    <div style={{ display: "grid", justifyItems: "start", maxWidth: 520 }}>
      <DisclosureButton {...buttonProps} style={{ marginInlineStart: -12 }}>{label}</DisclosureButton>
      <DisclosurePanel {...panelProps} style={{ justifySelf: "stretch" }}>{children}</DisclosurePanel>
    </div>
  );
}

/** Shut: only the trigger, its chevron down. Press it. */
export const Closed: Story = { render: () => <Live /> };

/** Open: the panel under its trigger, its left edge on the trigger's words (the ghost button hangs by its padding). */
export const Open: Story = { render: () => <Live defaultOpen /> };

/** With long content: numbered steps, each with its snippet, and a line under them. The track grows to all of it. */
export const LongContent: Story = {
  name: "With long content",
  render: () => <Live label="How do I get a code?" defaultOpen>
    <ol style={{ display: "grid", gap: 16, margin: 0, paddingInlineStart: 20 }}>
      <li style={{ display: "grid", gap: 8 }}><span>On the machine where your agents run, install Sidevoice:</span><Snippet text="npx sidevoice@latest install" /></li>
      <li style={{ display: "grid", gap: 8 }}><span>Then ask it for a code for this device:</span><Snippet text="npx sidevoice pair-device" /></li>
      <li style={{ display: "grid", gap: 8 }}><span>Or ask one of your agents to do both for you, in its own words:</span>
        <Snippet text={"Install Sidevoice on this machine and give me a pairing code for my phone.\nUse npx sidevoice@latest install, then npx sidevoice pair-device."} /></li>
    </ol>
    <p style={{ color: "var(--sv-text-muted)", fontSize: "var(--sv-font-sm)" }}>The code lasts ten minutes and works once. Paste it above.</p>
  </Live>,
};

/** In a settings row: the disclosure under the row's words, the panel the row's whole width under it (the row's gap taken
 *  back, the panel bringing its own 8px), the row's control at its end. As Settings › Crash reports draws it. */
function SettingsRow() {
  const { buttonProps, panelProps } = useDisclosure();
  return (
    <div className="ui-group" style={{ maxWidth: 640 }}>
      <div className="ui-group-card">
        <div className="ui-row">
          <div className="ui-row-text">
            <span className="ui-row-label">Crash reports</span>
            <p className="ui-row-description">When something fails, Sidevoice sends a report.</p>
            <DisclosureButton {...buttonProps} style={{ width: "fit-content", marginBlockStart: 4, marginInlineStart: -12 }}>See what is sent</DisclosureButton>
          </div>
          <div className="ui-row-control">
            <Segmented size="sm" label="Crash reports" value="auto" onChange={() => undefined}
              items={[{ value: "auto", label: "Send automatically" }, { value: "never", label: "Don’t send" }]} />
          </div>
          <DisclosurePanel {...panelProps} style={{ gridColumn: "1 / -1", marginTop: -8 }}>
            <p>Version, operating system, the error and where it happened, and the last lines of the log.</p>
            <p style={{ color: "var(--sv-text-muted)", fontSize: "var(--sv-font-sm)" }}>Never sent: your conversations, keys or pairing codes.</p>
          </DisclosurePanel>
        </div>
      </div>
    </div>
  );
}
export const InASettingsRow: Story = { name: "In a settings row", render: () => <SettingsRow /> };

/** A field in the panel: a machine's address, as the pairing form opens it. Opening it leaves the focus on the trigger
 *  (the pairing form itself takes the person on to the field it was asked for). */
export const WithAField: Story = {
  name: "With a field",
  render: () => <Live label="Enter the machine address">
    <Field label="Machine address" hint="An IP address or a domain."><Input placeholder="192.168.1.20 or https://mac.example" /></Field>
  </Live>,
};
