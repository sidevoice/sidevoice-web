import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "@sidevoice/ui/primitives";
import { KeyDialog, NoticePlacementContext, type NoticePlacement } from "./ProviderConnect";
import { createRoomStore, RoomStoreContext } from "../../state/room-store";
import "./settings.css";

/* The dialog a provider's key is given in, everywhere it is: Settings › Providers (Connect, Replace key) and a voice slot
 * whose provider has no key, in Settings and in the first-run setup. It says what the provider will be sent, by what the
 * provider does here, and that pressing its button allows it. The key goes nowhere here: one with "bad" in it is refused,
 * any other connects. */

type Does = "transcription" | "speech" | "both";
/** A provider for each sentence. None known does speech alone yet: that one is told by the models it lists. */
const PROVIDERS: Record<Does, { id: string; name: string; models: { id: string; capabilities: string[] }[] }> = {
  transcription: { id: "openai", name: "OpenAI", models: [] },
  speech: { id: "speech-only", name: "Example Voices", models: [{ id: "voice", capabilities: ["tts"] }] },
  both: { id: "elevenlabs", name: "ElevenLabs", models: [] },
};

function Specimen({ does, notice, replacing }: { does: Does; notice: NoticePlacement; replacing: boolean }) {
  const { id, name, models } = PROVIDERS[does];
  const [open, setOpen] = useState(true);
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch({ inApp: true, voiceCatalogue: { state: "ready", error: "", catalogs: Object.values(PROVIDERS).map((provider) => ({ id: provider.id, name: provider.name, status: { stale: false }, models: provider.models })) } } as never);
    return store;
  });
  return <RoomStoreContext.Provider value={store}>
    <NoticePlacementContext.Provider value={notice}>
      <Button variant="secondary" onClick={() => setOpen(true)}>Open</Button>
      {open && <KeyDialog key={id} provider={id} name={name} replacing={replacing ? "7f3a" : null} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />}
    </NoticePlacementContext.Provider>
  </RoomStoreContext.Provider>;
}

const meta = {
  title: "Product/Settings/ProviderConnect",
  component: Specimen,
  // Each opens its dialog over the page: one at a time.
  parameters: { docs: { disable: true } },
  tags: ["!autodocs"],
  args: { does: "transcription", notice: "hint", replacing: false },
  argTypes: { does: { control: "inline-radio", options: Object.keys(PROVIDERS) }, notice: { control: "inline-radio", options: ["hint", "line", "alert"] } },
  beforeEach: () => {
    const before = window.sidevoiceActions;
    const connectProviderKey = async (_provider: string, key: string) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      if (/bad/i.test(key)) throw Object.assign(new Error("credential-rejected"), { code: "credential-rejected" });
    };
    window.sidevoiceActions = { ...before, connectProviderKey } as typeof window.sidevoiceActions;
    return () => { window.sidevoiceActions = before; };
  },
} satisfies Meta<typeof Specimen>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The voice alone (transcription). */
export const Transcription: Story = {};
/** The text of the replies alone (speech). */
export const Speech: Story = { args: { does: "speech" } };
/** The voice and the text of the replies. */
export const Both: Story = { args: { does: "both" } };
/** Another key over the kept one: the sentence names the button as it is there. */
export const Replacing: Story = { args: { does: "both", replacing: true } };
