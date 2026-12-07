import type { Meta, StoryObj } from "@storybook/react-vite";
import { Text, type TextSize, type TextTone, type TextWeight } from "./Text";

/* Words drawn in the page: every sentence, label and status line a feature draws, on the type scale (base.css `.sv-text-*`)
 * in the theme's tones — so a feature's CSS places its words and never paints them. `size` a step of the scale (without it,
 * the size of where it sits; sm is muted and xs subtle by the scale itself), `tone` its ink (a status's colour repeats what
 * its words say, never alone), `weight`, `as` the element the words are (p by default; span inside a line; strong, em and
 * small only where the words mean it). `truncate`: one line, cut, its whole words in a Tooltip while cut. `announce`: a live
 * region, read out as it changes. A heading is a Heading. */
const meta = {
  title: "Primitives/Text",
  component: Text,
  args: { children: "Sidevoice listens while you talk and answers in your agent's voice.", size: "md", as: "p" },
  argTypes: {
    size: { control: "select", options: ["2xl", "xl", "lg", "md", "sm", "xs"] },
    tone: { control: "select", options: [undefined, "default", "muted", "positive", "warning", "danger"] },
    weight: { control: "select", options: [undefined, "regular", "medium", "semibold", "bold"] },
    as: { control: "select", options: ["p", "span", "div", "strong", "em", "small"] },
  },
} satisfies Meta<typeof Text>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One sentence, every control in the panel. */
export const Playground: Story = {};

const SIZES: TextSize[] = ["2xl", "xl", "lg", "md", "sm", "xs"];
const TONES: TextTone[] = ["default", "muted", "positive", "warning", "danger"];
const WEIGHTS: TextWeight[] = ["regular", "medium", "semibold", "bold"];

/** The scale, each step with its own ink and weight (sm muted, xs subtle and semibold). */
export const Scale: Story = {
  render: () => <div style={{ display: "grid", gap: 10 }}>
    {SIZES.map((size) => <div key={size}><p className="catalogue-label">{size}</p><Text size={size}>Pick the voice your agent speaks with</Text></div>)}
  </div>,
};

/** The tones, at the body size and the small one. */
export const Tones: Story = {
  render: () => <div style={{ display: "grid", gap: 10 }}>
    {TONES.map((tone) => <div key={tone}><p className="catalogue-label">{tone}</p>
      <Text tone={tone}>{tone === "positive" ? "Connected" : tone === "warning" ? "The model is still downloading" : tone === "danger" ? "Could not connect" : "This computer runs your agents"}</Text>
      <Text size="sm" tone={tone}>The same tone in the small size.</Text></div>)}
  </div>,
};

/** The weights. */
export const Weights: Story = {
  render: () => <div style={{ display: "grid", gap: 6 }}>{WEIGHTS.map((weight) => <Text key={weight} weight={weight}>{weight}: Claude in this conversation</Text>)}</div>,
};

/** Without a size, it takes the size of where it sits: here a muted span inside a small line. */
export const Inherited: Story = {
  render: () => <p style={{ margin: 0, fontSize: "var(--sv-font-sm)" }}>Model <Text as="span" weight="semibold">whisper-small</Text> <Text as="span" tone="muted">· 142 MB</Text></p>,
};

/** One line in a narrow column, cut; hover or focus it for its whole words. */
export const Truncated: Story = {
  render: () => <div style={{ width: 180, padding: 8, borderRadius: 10, boxShadow: "0 0 0 1px var(--sv-hairline)" }}>
    <Text truncate weight="medium">rubens-macbook-pro-de-la-oficina.local</Text>
    <Text truncate size="sm">Connected · this computer</Text>
  </div>,
};

/** A status line, read out as it changes (role status); an assertive one would be an alert. */
export const Announced: Story = { args: { announce: "polite", size: "sm", tone: "muted", children: "Starting…" } };
