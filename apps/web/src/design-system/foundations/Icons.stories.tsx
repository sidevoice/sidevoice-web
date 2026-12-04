import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component, type ComponentType, type ReactNode } from "react";
import * as Icons from "@sidevoice/ui/icons";
import { ICON_DRAWING_NAMES, ICON_KEYS, type IconKey } from "@sidevoice/ui/icons";
import "./foundations.css";

/* The icons (decided 2026-12-01, V2: Tabler at its own line, ui/icons/Icons.tsx and its table ui/icons/sets/map.ts): every
 * meaning the room draws, by its key, with the Tabler drawing it wears; then the marks that are not the set's (the state glyphs
 * as a state picks them, the brand marks, other products' logos, the platforms', the attention burst), listed from the icons'
 * exports, so an icon added there shows here. Catalogue labels are English. */

const meta = {
  title: "Foundations/Icons",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type Mark = ComponentType<{ size?: number }>;
const exported = Icons as unknown as Record<string, unknown>;
/** The component that draws `key` (`restore` → RestoreIcon). */
const componentOf = (key: IconKey) => exported[key[0].toUpperCase() + key.slice(1) + "Icon"] as Mark;
const nameOf = (key: IconKey) => { const pick = ICON_DRAWING_NAMES[key]; return typeof pick === "string" ? pick : `${pick.name}${pick.fill ? " (filled)" : ""}`; };

function Cell({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <div className="fd-icon">
      <div className="fd-icon-art">{children}</div>
      <span className="fd-name">{name}</span>
      {note && <span className="fd-value">{note}</span>}
    </div>
  );
}

/** Every meaning, at the size the room draws it, with its component and its Tabler drawing. */
export const Meanings: Story = {
  name: "The set, by meaning",
  render: () => (
    <section className="fd-group"><h3>{`Tabler, at its own line (2): ${ICON_KEYS.length} meanings, each at its default size`}</h3>
      <div className="fd-icons">
        {ICON_KEYS.map((key) => {
          const Icon = componentOf(key);
          return <Cell key={key} name={`${key[0].toUpperCase() + key.slice(1)}Icon`} note={`${key} · ${nameOf(key)}`}><Icon /></Cell>;
        })}
      </div>
    </section>
  ),
};

/** Shows "needs props" for a mark that cannot draw without them, rather than the board failing. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <span className="fd-value">needs props</span> : this.props.children; }
}

// The ones that need a prop to say which: each drawn with every value it takes.
const STATE_KINDS = ["listening", "transcribing", "speaking", "working", "muted", "holding", "offline"] as const;
const PROVIDERS = ["openai", "elevenlabs"];
const HARNESSES = ["claude-code", "codex", "cursor"];
const PLATFORMS = ["macos", "windows", "linux"];
const NEEDS_PROPS = new Set(["StateGlyph", "ProviderLogo", "HarnessIcon", "PlatformIcon"]);
const SET_COMPONENTS = new Set(ICON_KEYS.map((key) => `${key[0].toUpperCase() + key.slice(1)}Icon`));

/** What is not a meaning of the set: drawn by hand or taken from a brand kit, and what picks among the set's icons. */
export const Marks: Story = {
  name: "Marks and logos",
  render: () => {
    const marks = Object.entries(exported)
      .filter(([name, value]) => /^[A-Z]/.test(name) && typeof value === "function" && !NEEDS_PROPS.has(name) && !SET_COMPONENTS.has(name)) as [string, Mark][];
    return (
      <>
        <section className="fd-group"><h3>{`Not the set's (${marks.length}), at their own default size`}</h3>
          <div className="fd-icons">{marks.map(([name, Mark]) => <Cell key={name} name={name}><Guard><Mark /></Guard></Cell>)}</div>
        </section>
        <section className="fd-group"><h3>{"StateGlyph"}</h3>
          <div className="fd-icons">{STATE_KINDS.map((kind) => <Cell key={kind} name={`kind="${kind}"`}><Icons.StateGlyph kind={kind} size={20} /></Cell>)}</div>
        </section>
        <section className="fd-group"><h3>{"ProviderLogo, HarnessIcon, PlatformIcon"}</h3>
          <div className="fd-icons">
            {PROVIDERS.map((provider) => <Cell key={provider} name={`ProviderLogo ${provider}`}><Icons.ProviderLogo provider={provider} size={24} /></Cell>)}
            {HARNESSES.map((harness) => <Cell key={harness} name={`HarnessIcon ${harness}`}><Icons.HarnessIcon harness={harness} size={24} /></Cell>)}
            {PLATFORMS.map((platform) => <Cell key={platform} name={`PlatformIcon ${platform}`}><Icons.PlatformIcon platform={platform} size={20} /></Cell>)}
          </div>
        </section>
      </>
    );
  },
};

