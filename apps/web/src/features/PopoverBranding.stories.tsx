import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Button, POPOVER_LOOKS, PopoverSurface, type PopoverLook } from "@sidevoice/ui/primitives";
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

/* How a popover is branded, an open decision (V5, operator 2026-12-01): A the raised surface alone (today, the default), B a
 * 2px accent edge along its top, C a faint wash of the accent's soft partner at its top, fading out by its foot
 * (@sidevoice/ui/primitives Popover.tsx; the looks and their ratios: ui/styles/tokens.css data-sv-popover). A row per theme,
 * a column per look, each column its own scope whatever the toolbar says ("Popover" there switches every popover of the
 * catalogue; "Palette" recolours the edge and the wash with the rest of the brand). In each: the primitive with its one
 * action (Got it, primary, small), then the product's own popovers as the app fills them — the microphone and the speaker
 * with a device gone, New conversation, and the call's details with a voice model that needs its key — each drawn in the page
 * on the popover's surface (PopoverSurface), not floating over it, so all of them show at once. The captions are the
 * catalogue's, not the product's: they are not in the message catalogues. */

const meta = {
  title: "Primitives/Popover",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 1640 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const LOOKS: Record<PopoverLook, { name: string; note: string }> = {
  plain: { name: "A · plain (today)", note: "The raised surface, its hairline and its shadow. Body 16.8:1 · muted 7.2 · subtle 5.3 (Grafito 15.4 · 8.1 · 5.3)." },
  edge: { name: "B · accent edge on top", note: "2px of the accent along the top, thinning into the corners; it stays above what scrolls inside. The surface is A's, so are its ratios." },
  tint: { name: "C · brand wash at the top", note: "60% of the accent's soft partner at the top, gone by the foot. At the top: body 14.9:1 · muted 6.3 · subtle 4.7 (Grafito 14.3 · 7.6 · 4.9)." },
};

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

function Option({ look }: { look: PopoverLook }) {
  const t = translator();
  const specimen = (caption: string, node: ReactNode) => <div className="popover-option-specimen"><p className="catalogue-label">{caption}</p>{node}</div>;
  return (
    <section className="popover-option" data-sv-popover={look} aria-label={LOOKS[look].name}>
      <p className="popover-option-name">{LOOKS[look].name}</p>
      <p className="popover-option-note">{LOOKS[look].note}</p>
      {specimen("Primitive · one action", <PopoverSurface label="Connect your agent">
        <strong className="popover-option-title">Connect your agent to talk to it</strong>
        <p>Ask it to connect to Sidevoice.</p>
        <div className="popover-option-actions"><Button variant="primary" size="sm">Got it</Button></div>
      </PopoverSurface>)}
      {specimen("Microphone and speaker · a device gone", <PopoverSurface label={t("devices.toggle")} className="audio-devices"><DeviceChoices /></PopoverSurface>)}
      {specimen("New conversation", <PopoverSurface label={t("sidebar.new")} className="connect-popover"><NewConversationPanel onClose={() => {}} /></PopoverSurface>)}
      {specimen("Call details · a model needs its key", <PopoverSurface label={t("titleDetail.open")} className="call-details-popover"><CallDetails stage={STAGE} rows={voiceRows()} t={t} /></PopoverSurface>)}
    </section>
  );
}

function Board() {
  const [store] = useState(() => {
    const store = createRoomStore();
    store.patch(DEVICES);
    return store;
  });
  return (
    <RoomStoreContext.Provider value={store}>
      <div className="popover-options">
        {(["light", "dark"] as const).map((theme) => (
          <div key={theme} className="popover-options-ground" data-theme={theme}>
            <p className="popover-options-theme">{theme === "light" ? "Light" : "Grafito (dark)"}</p>
            {POPOVER_LOOKS.map((look) => <Option key={look} look={look} />)}
          </div>
        ))}
      </div>
    </RoomStoreContext.Provider>
  );
}

/** Every look side by side, in both themes, on the primitive and on the product's popovers (open decision V5; the default
 *  stays A until one is picked). */
export const BrandingOptions: Story = { name: "Branding options", render: () => <Board /> };
