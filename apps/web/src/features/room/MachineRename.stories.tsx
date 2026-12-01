import type { Meta, StoryObj } from "@storybook/react-vite";
import { MachineScreen, stubMachineDevices } from "../ButtonScreens.parts";

/* A machine's page (Settings › Machines › NUC) read and being renamed, one beside the other (one over the other on a phone):
 * the name's row is the field's row — one height, a small control's — so the machine's icon, the name or the field's
 * text, and the pencil or Cancel and Save share one centre line in both, and nothing under it moves as one becomes the
 * other (machines.css .host-detail-header--named). On a phone the field keeps the row, level with the icon, and Cancel and
 * Save go under it, together, at its end. The real page on a room seeded as Product › Button screens seeds it; the rename is
 * pressed by the story's play. The captions are the catalogue's, not the product's. */

const meta = {
  title: "Product/Machines/Renaming a machine",
  tags: ["!autodocs"],
  beforeEach: stubMachineDevices,
  play: async ({ canvasElement }) => {
    canvasElement.querySelectorAll<HTMLElement>("[data-rename=open]").forEach((pane) => pane.querySelector<HTMLButtonElement>(".host-rename-open")?.click());
    await new Promise((resolve) => setTimeout(resolve, 50));
    (document.activeElement as HTMLElement | null)?.blur();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Pair({ phone = false }: { phone?: boolean }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: phone ? "minmax(0, 1fr)" : "repeat(2, 540px)", gap: 24, alignItems: "start" }}>
      {(["read", "open"] as const).map((state) => (
        <figure key={state} data-rename={state} style={{ display: "grid", gap: 8, margin: 0, minWidth: 0 }}>
          <figcaption className="catalogue-label">{state === "read" ? "Read: the name and its pencil" : "Renaming: the field, Cancel and Save"}</figcaption>
          <MachineScreen />
        </figure>
      ))}
    </div>
  );
}

/** A desktop's settings pane: read, and being renamed. */
export const Desktop: Story = { render: () => <Pair /> };

/** A phone: read, and being renamed — the field level with the icon, Cancel and Save under it. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { catalogue: { width: 0 } },
  render: () => <Pair phone />,
};
