import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Button, PopoverSurface } from "@sidevoice/ui/primitives";
import { TranscriptionIcon, VoicesIcon } from "@sidevoice/ui/icons";
import { translator } from "../i18n/translator";
import { createRoomStore, RoomStoreContext } from "../state/room-store";
import type { SessionFacts } from "../state/room-session-state.js";
import type { ParticipantView } from "../state/room-types";
import { DeviceChoices } from "./call/AudioDevices";
import { CallDetails } from "./call/CallDetails";
import type { StageConversation } from "./call/stage-view";
import type { VoiceModelRow } from "./call/VoiceModels";
import { NewConversationPanel } from "./room/NewConversation";
import "./call/call-view.css";

/* The popover as the product draws it (the plain raised surface, a hairline ring and the menu's shadow; ui/styles/components.css
 * .ui-popover): the primitive with its one action (Got it, primary, small), then the product's own
 * popovers as the app fills them — the microphone and the speaker with a device gone, New conversation, and the call's details
 * with a voice model that needs its key — each drawn in the page on the popover's surface (PopoverSurface), not floating over
 * it, so all of them show at once, in the toolbar's theme. The captions are the catalogue's, not the product's: they are not in
 * the message catalogues. */

const meta = {
  title: "Product/Popovers",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 1120 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The call's agent and its voice, as the stage hands them to its details: speech to text ready on this device, the voice a
 *  provider's still waiting for its key. */
const ROW = { threadId: "t-web", title: "sidevoice-web", selected: true, available: true, switching: false, unread: 0, reach: "listening", working: false,
  machine: "NUC", harness: "claude", model: "claude-opus-5-5", effort: "xhigh" } satisfies ParticipantView;
const STAGE: StageConversation = { threadId: "t-web", row: ROW, title: "sidevoice-web", isTarget: true, inCall: true, canHear: true, speaking: false, working: false, mood: "idle" };

function voiceRows(): VoiceModelRow[] {
  const t = translator();
  return [
    { label: t("voiceModels.stt"), icon: <TranscriptionIcon size={14} />, slot: { task: "stt", status: "ready", catalog: "local", fraction: null, id: "whisper-small",
      where: t("voiceModels.here"), state: t("voiceModels.state.ready"), attention: false } },
    { label: t("voiceModels.tts"), icon: <VoicesIcon size={14} />, slot: { task: "tts", status: "needsKey", catalog: "elevenlabs", fraction: null, id: "eleven_flash_v2_5",
      where: t("voiceModels.provider", { provider: "ElevenLabs" }), state: t("voiceModels.state.needsKey"), attention: true } },
  ];
}

/** The microphone and the speaker the panel lists, the chosen microphone gone a moment ago. */
const DEVICES: Partial<SessionFacts> = { audioDevices: { inputs: [{ id: "mic-a", label: "MacBook Pro Microphone" }, { id: "mic-b", label: "AirPods Pro" }], outputs: [{ id: "out-a", label: "MacBook Pro Speakers" }, { id: "out-b", label: "AirPods Pro" }],
  input: null, output: "out-b", outputSelectable: true }, audioLost: { input: "mic-b" } };

function Board() {
  const t = translator();
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(DEVICES);
    return store;
  });
  const specimen = (caption: string, node: ReactNode) => <div className="popover-product-specimen"><p className="catalogue-label">{caption}</p>{node}</div>;
  return (
    <RoomStoreContext.Provider value={store}>
      <div className="popover-product">
        {specimen("Primitive · one action", <PopoverSurface label="Connect your agent">
          <strong className="popover-product-title">Connect your agent to talk to it</strong>
          <p>Ask it to connect to Sidevoice.</p>
          <div className="popover-product-actions"><Button variant="primary" size="sm">Got it</Button></div>
        </PopoverSurface>)}
        {specimen("Microphone and speaker · a device gone", <PopoverSurface label={t("devices.toggle")} layout="rows" className="audio-devices"><DeviceChoices /></PopoverSurface>)}
        {specimen("New conversation", <PopoverSurface label={t("sidebar.new")} title={t("connect.body")} className="connect-popover"><NewConversationPanel onClose={() => {}} /></PopoverSurface>)}
        {specimen("Call details · a model needs its key", <PopoverSurface label={t("titleDetail.open")} className="call-details-popover"><CallDetails stage={STAGE} rows={voiceRows()} t={t} /></PopoverSurface>)}
      </div>
    </RoomStoreContext.Provider>
  );
}

/** The primitive and the product's popovers, in the decided look. */
export const InTheProduct: Story = { name: "In the product", render: () => <Board /> };
