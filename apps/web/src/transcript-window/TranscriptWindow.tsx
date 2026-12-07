import { Heading, IconButton, Text } from "@sidevoice/ui/primitives";
import { TranscriptCloseIcon, TranscriptLinesIcon } from "@sidevoice/ui/icons";
import { MessageList } from "../features/conversation/MessageList";
import { useRoomStore } from "../state/room-store";
import type { Translate } from "../i18n/translator";
import "../features/conversation/transcript.css";
import "./transcript-window.css";

/* The transcript in a window of its own (operator, 2026-12-04, decided): an overlay window of the desktop app's, like the floating
 * card — moved and resized by the person, closed by default, hidden while the room's window is in front, opened from the card's ring
 * (call-controls/host.ts `transcript`, `toggle-transcript`). Its content is the room's own transcript (MessageList: its bubbles, its
 * receipts, its scroll and its jump to the latest) under the transcript's own head, on the store the app relays as it relays the
 * card's (transcript-window/main.tsx); the catalogue's simulated desktop draws it in a window it moves and resizes. No text box:
 * writing goes through the room. `onClose`: the head's ×, the same as the ring's button. */
export function TranscriptWindow({ onClose, t }: { onClose(): void; t: Translate }) {
  const conversation = useRoomStore((state) => state.conversation);
  return (
    <section className="transcript transcript-window" aria-label={t("transcript.title")}>
      <header className="transcript-head">
        <Heading level={1} size="md" className="transcript-heading"><Text as="span" className="transcript-title"><span className="transcript-icon" aria-hidden="true"><TranscriptLinesIcon /></span>{t("transcript.title")}</Text></Heading>
        <IconButton label={t("transcript.close")} tooltip={false} size="sm" shape="circle" onClick={onClose}><TranscriptCloseIcon /></IconButton>
      </header>
      <MessageList conversation={conversation} visible inCall />
    </section>
  );
}
