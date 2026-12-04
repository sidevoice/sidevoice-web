import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link } from "./Link";
import { Button } from "./Button";
import { ExternalLinkIcon } from "../icons/Icons";

/* A real link: it goes somewhere by its address, so it can be opened in another tab or copied, and is read out as a link — the
 * Button link role's look on an <a>: the accent's text, underlined on hover and always inside a sentence. `external`: outside
 * the app, it opens apart (a new tab, or wherever an app opens links), tells the page it opens nothing of this one, and says
 * "(opens in a new tab)" to assistive technology; an arrow after its words is its caller's to add. An action on this page is a
 * Button (`variant="link"` inside a sentence), never a Link. */
const meta = {
  title: "Primitives/Link",
  component: Link,
  args: { href: "https://example.com", external: true, children: "Download it by hand" },
} satisfies Meta<typeof Link>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Inside a sentence: underlined. */
export const InASentence: Story = {
  render: (args) => <p style={{ maxWidth: 420 }}>This build cannot update itself — <Link {...args} />.</p>,
};

/** On its own line, with the arrow its caller adds: underlined only under the pointer. */
export const WithAnArrow: Story = {
  render: (args) => <div style={{ display: "grid", gap: 12, justifyItems: "start" }}>
    <Link {...args}>Get an ElevenLabs key<ExternalLinkIcon size={14} /></Link>
    <span style={{ fontSize: "var(--sv-font-sm)" }}><Link {...args}>Get an OpenAI key<ExternalLinkIcon size={14} /></Link></span>
  </div>,
};

/** Beside the action that looks the same: the link goes somewhere, the button does something here. */
export const LinkAndAction: Story = {
  render: (args) => <p style={{ maxWidth: 480 }}>Read <Link {...args} external={false} href="#privacy">what is sent</Link>, or <Button variant="link">copy the details</Button>.</p>,
};
