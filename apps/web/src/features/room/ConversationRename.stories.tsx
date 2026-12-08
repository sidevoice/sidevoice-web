import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, userEvent, within } from "storybook/test";
import { ConversationRename } from "./ConversationRename";
import { ConversationRows } from "./ConversationRows";
import type { ParticipantView } from "../../state/room-types";
import "./room.css";

/* A conversation's name edited in its own row (sidevoice-web#158), after Rename in the conversation menu: the title becomes a
 * field with the name selected, so typing replaces it. Enter saves, Escape puts the edit away, and leaving the field saves a name
 * that is valid and changed. The name is mandatory: Enter on an empty one (or one with a control or hidden character) says why under the
 * field and keeps the edit, and nothing is sent. 80 characters at most (the field stops there). Drawn in the sidebar's rows,
 * where it lives; the secondary click and the ⋯ are not here, so the field is open from the start. */

const ROW: ParticipantView = { threadId: "fp-nuc|t-web", title: "Review the nightly backups", selected: false, available: true, switching: false, unread: 0, reach: "listening", working: false,
  machine: "NUC", machineId: "fp-nuc", harness: "claude-code" };

const meta = {
  title: "Product/Room/ConversationRename",
  component: ConversationRename,
  args: { title: ROW.title, onSave: fn(), onCancel: fn() },
  argTypes: { onSave: { control: false }, onCancel: { control: false } },
  decorators: [(Story) => <div style={{ width: 272, padding: 8, background: "var(--sv-bg-subtle)" }}><Story /></div>],
} satisfies Meta<typeof ConversationRename>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The row in its sidebar look with the field in the title's place. */
export const Editing: Story = {
  render: (args) => <ConversationRows className="sidebar-rows" rows={[ROW]} onSelect={() => {}} sub={() => null} editing={ROW.threadId} edit={() => <ConversationRename {...args} />} />,
};

/** Enter on an empty name: the refusal under the field, which stays open; nothing was sent. */
export const EmptyRefused: Story = {
  ...Editing,
  play: async ({ canvasElement }) => {
    const field = await within(canvasElement).findByRole("textbox", { name: "Conversation name" });
    await userEvent.clear(field);
    await userEvent.type(field, "{enter}");
  },
};
