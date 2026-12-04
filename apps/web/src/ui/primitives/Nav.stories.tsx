import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Nav, NavItem } from "./Nav";
import { Badge } from "./Badge";
import { StatusDot } from "./StatusDot";
import { GeneralIcon, MachinesIcon, MicrophoneIcon, SpeakerIcon, UpdateIcon } from "../icons/Icons";

/* A page's sections beside its content: a named <nav> of NavItems. The current one says so (aria-current) and wears the
 * indicator — an accent-soft pill with the accent's mark at its start — which glides to the next current entry on the snappy
 * spring, stretching toward it, down into an indented sub-entry too (under reduced motion it jumps). An entry's label gives way
 * with an ellipsis; its marks (`end`: a dot, a badge) never. A sub-entry (`sub`) is shorter, in the small size; the entry that
 * holds a current sub-entry says it holds it (`current="parent"`). Without the indicator the current entry fills itself. */
const meta = {
  title: "Primitives/Nav",
  component: Nav,
  args: { label: "Settings sections", indicator: true },
} satisfies Meta<typeof Nav>;
export default meta;
type Story = StoryObj<typeof meta>;

type Section = "general" | "transcription" | "voice" | "machines" | "updates";
const SECTIONS: { id: Section; label: string; icon: ReactNode }[] = [
  { id: "general", label: "General", icon: <GeneralIcon /> },
  { id: "transcription", label: "Transcription", icon: <MicrophoneIcon /> },
  { id: "voice", label: "Voice", icon: <SpeakerIcon /> },
  { id: "machines", label: "Machines", icon: <MachinesIcon /> },
  { id: "updates", label: "Updates", icon: <UpdateIcon /> },
];
const MACHINES = ["rubens-macbook-pro.local", "nuc"];

function Settings({ label = "Settings sections", indicator = true, initial = "general" as Section }) {
  const [current, setCurrent] = useState<Section>(initial);
  const [machine, setMachine] = useState<string | null>(null);
  return <div style={{ width: 240 }}>
    <Nav label={label} indicator={indicator} currentKey={`${current}/${machine}`}>
      {SECTIONS.map((section) => <div key={section.id} style={{ display: "contents" }}>
        <NavItem icon={section.icon} current={section.id === current ? (section.id === "machines" && machine ? "parent" : true) : false}
          onClick={() => { setCurrent(section.id); setMachine(null); }}
          end={section.id === "transcription" ? <StatusDot kind="attention" size="sm" ring label="A model is not ready" /> : section.id === "updates" ? <Badge size="sm" tone="accent">New</Badge> : undefined}>
          {section.label}
        </NavItem>
        {section.id === "machines" && <div style={{ display: "grid", gap: 2, paddingInlineStart: 28 }}>
          {MACHINES.map((name) => <NavItem key={name} sub current={current === "machines" && machine === name} onClick={() => { setCurrent("machines"); setMachine(name); }}>{name}</NavItem>)}
        </div>}
      </div>)}
    </Nav>
  </div>;
}

/** Press the entries, and the machines under Machines: the indicator glides, into the indented sub-entries too. */
export const WithIndicator: Story = { render: (args) => <Settings label={args.label} indicator={args.indicator} /> };

/** Without the indicator: the current entry fills itself. */
export const WithoutIndicator: Story = { args: { indicator: false }, render: (args) => <Settings label={args.label} indicator={args.indicator} initial="voice" /> };
