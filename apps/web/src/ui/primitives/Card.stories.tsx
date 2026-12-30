import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Card, ChoiceCard, Group, ListRow, Row, RowPart, RowStack, Section } from "./Card";
import { IconButton } from "./IconButton";
import { CloseIcon, OtherMachineIcon, ProviderLogo, ThisComputerIcon } from "../icons/Icons";
import { Switch } from "./Switch";

/* The settings' building blocks: a Section holds Groups, a Group holds Rows. Card is a bordered surface (no product use
 * yet: the class is written raw, web#530); ChoiceCard is a whole card that is one radio choice. */
const meta = {
  title: "Primitives/Card",
  component: Card,
  args: { children: "A bordered surface." },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const Unpadded: Story = { args: { padded: false, children: <div style={{ padding: 4 }}>No padding of its own.</div> } };

function Choices() {
  const [chosen, setChosen] = useState("here");
  return (
    <div className="catalogue-row" role="radiogroup" aria-label="Where you use your agents" style={{ alignItems: "stretch" }}>
      <ChoiceCard selected={chosen === "here"} onSelect={() => setChosen("here")}><strong>This computer</strong>The agents run here.</ChoiceCard>
      <ChoiceCard selected={chosen === "other"} onSelect={() => setChosen("other")}><strong>Another machine</strong>Pair it with a code.</ChoiceCard>
    </div>
  );
}
export const ChoiceCards: Story = { render: () => <Choices /> };

/** The chosen card's mark, the same in both; choose another to see it arrive: float (default) pops up into place, inset grows in it. */
function CheckOptions() {
  const [chosen, setChosen] = useState("here");
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 32, maxWidth: 720 }}>
      {(["float", "inset"] as const).map((check) => (
        <div key={check} className="catalogue-stack">
          <p className="catalogue-label" style={{ margin: 0 }}>{check === "float" ? "float (default) · pops up into place" : "inset · grows in place"}</p>
          <ChoiceCard check={check} selected={chosen === "here"} onSelect={() => setChosen("here")}><strong>This computer</strong>The agents run here.</ChoiceCard>
          <ChoiceCard check={check} selected={chosen === "other"} onSelect={() => setChosen("other")}><strong>Another machine</strong>Pair it with a code.</ChoiceCard>
        </div>
      ))}
    </div>
  );
}
export const ChoiceCardCheck: Story = { name: "ChoiceCard check: how it arrives", render: () => <CheckOptions /> };

function Compact() {
  const [level, setLevel] = useState("all");
  return (
    <div role="radiogroup" aria-label="Level" style={{ display: "grid", gap: 4, width: 300 }}>
      {[["all", "All", 812], ["warn", "Warnings and errors", 38], ["error", "Errors", 4]].map(([value, label, count]) => (
        <ChoiceCard key={value} compact selected={level === value} count={count as number} onSelect={() => setLevel(value as string)}>{label}</ChoiceCard>
      ))}
    </div>
  );
}
function Disabled() {
  return (
    <div className="catalogue-row" role="radiogroup" aria-label="Where you use your agents" style={{ alignItems: "stretch" }}>
      <ChoiceCard selected disabled onSelect={() => {}}><strong>This computer</strong>The agents run here.</ChoiceCard>
      <ChoiceCard selected={false} disabled onSelect={() => {}}><strong>Another machine</strong>Pair it with a code.</ChoiceCard>
    </div>
  );
}
/** A choice another setting turns off: the chosen one keeps its fill, words and mark in the disabled ink. */
export const ChoiceCardsDisabled: Story = { name: "Choice cards, disabled", render: () => <Disabled /> };

/** `compact`: a 40px radio row for a popover's list (the logs' level): a radio dot at its start, a count at its end. */
export const CompactChoices: Story = { render: () => <Compact /> };

function SettingsBlock() {
  const [on, setOn] = useState(true);
  return (
    <div style={{ maxWidth: 620 }}>
      <Section title="Call" description="How a call sounds and behaves." actions={<Button size="sm" variant="ghost">Reset</Button>}>
        <Group title="The thinking sound" note="Plays while the agent works, so silence never reads as a dropped call.">
          <Row label="Thinking sound" description="A soft loop while the agent works." htmlFor="thinking"><Switch id="thinking" checked={on} onChange={setOn} /></Row>
          <Row label="Keep the screen on"><Switch checked={false} onChange={() => {}} /></Row>
          <Row label="A block row" description="Its control goes under the label." block><Button variant="secondary" size="sm">Choose</Button></Row>
          <Row label="A wide row" description="Its control takes the field's column (336px at most), as a Select or a Slider does: what comes beside the button later moves no words." wide><Button variant="tonal" size="sm">Try</Button></Row>
          <Row label="A disabled row" description="Another setting turns it off: its words in the disabled ink, its control disabled by its owner." disabled><Switch checked={false} disabled onChange={() => {}} /></Row>
        </Group>
      </Section>
    </div>
  );
}
export const SectionGroupRow: Story = { name: "Section, Group, Row", render: () => <SettingsBlock /> };

/** What a group holds besides setting rows: a RowStack keeps rows and parts together (a model's preparation), a RowPart
 *  is a part with no control of its own (facts, a provider and its actions); `joined`, it belongs to the row above it. A
 *  Group may carry `actions` at its title's end. */
export const RowParts: Story = { name: "RowStack and RowPart", render: () => (
  <div style={{ maxWidth: 680 }}>
    <Group title="Model" actions={<Button size="sm" variant="secondary">Search</Button>}>
      <RowStack>
        <Row label="Model"><Button variant="secondary" size="sm">whisper-base</Button></Row>
        <RowPart joined>English, Spanish · CPU · 148 MB on this device</RowPart>
      </RowStack>
      <RowPart>Advanced: how it runs</RowPart>
    </Group>
  </div>
) };

function Tiles() {
  const [chosen, setChosen] = useState("card");
  return (
    <Group>
      <Row label="Style" block>
        <div role="radiogroup" aria-label="Style" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
          {["card", "picture"].map((value) => <ChoiceCard key={value} selected={chosen === value} onSelect={() => setChosen(value)}
            picture={<span style={{ display: "block", height: 80 }} />}><strong>{value}</strong></ChoiceCard>)}
        </div>
      </Row>
    </Group>
  );
}
/** `picture`: a tile on a group's card, its ring round the picture. */
export const ChoiceTiles: Story = { render: () => <Tiles /> };

const TILE = { display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 10, background: "var(--sv-accent-soft)", color: "var(--sv-accent-text)" } as const;

/** ListRow: a lead (a 40px tile or a 24px icon when compact), a title over a line, a trailing part; a button with a chevron when
 *  the whole row opens a page (hover wash, chevron nudge, no scale), a link with the external arrow when it leaves the app. Dividers are hue hairlines inset to where the text starts. */
export const ListRows: Story = {
  render: () => (
    <div className="catalogue-stack" style={{ maxWidth: 560 }}>
      <Group title="Machines">
        <ListRow as="button" chevron lead={<span style={TILE}><ThisComputerIcon size={20} /></span>} title={<>MacBook <Badge tone="accent" size="sm">This device</Badge></>} sub="Version 0.4.0" trail={<Badge status="connected">Up to date</Badge>} />
        <ListRow as="button" chevron lead={<span style={TILE}><OtherMachineIcon size={20} /></span>} title="NUC" sub="Version 0.3.9" trail={<Badge status="attention">Out of date</Badge>} />
      </Group>
      <Group title="Downloaded">
        <ListRow size="compact" title="whisper-base" sub="148 MB" trail={<IconButton size="sm" label="Delete whisper-base"><CloseIcon /></IconButton>} />
        <ListRow size="compact" lead={<ProviderLogo provider="openai" size={20} />} title="OpenAI" sub="Transcription · Voice" trail={<Badge appearance="outline" size="sm" status="connected">Connected</Badge>} />
      </Group>
      <Group title="Outside the app">
        <ListRow as="a" external href="https://sidevoice.ai/privacy" title="Privacy policy" />
      </Group>
    </div>
  ),
};
