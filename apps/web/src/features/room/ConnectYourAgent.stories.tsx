import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConnectYourAgent } from "./ConnectYourAgent";

/* What to tell an agent so it joins the room, in the interface's language, as the setup's last step shows it: a creature
 * waiting (always the same one, at rest, drawn sharp where WebGL is available, its fallback elsewhere) beside the title and the
 * line that says where to say it, and the phrase to copy (AgentMessage) under them. */

const meta = {
  title: "Product/Room/ConnectYourAgent",
  parameters: { catalogue: { width: 510 } },
  component: ConnectYourAgent,
  decorators: [(Story) => <div style={{ maxWidth: 480 }}><Story /></div>],
} satisfies Meta<typeof ConnectYourAgent>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
