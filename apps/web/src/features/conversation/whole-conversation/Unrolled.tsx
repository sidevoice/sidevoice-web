import { Heading, Text } from "@sidevoice/ui/primitives";
import { Composer } from "../Composer";
import { MessageList } from "../MessageList";
import { useRoomStore } from "../../../state/room-store";
import { translator } from "../../../i18n/translator";

/* The transcript laid down a page: the panel's real parts with no scroll and no sheet, so it can be read whole, a few can stand
 * side by side, and be scrolled past on a phone (the real panel there is a dialog that is dragged away). Only its story draws it. */

/** The room's conversation, by the real list. */
export function Messages() {
  return <MessageList conversation={useRoomStore((state) => state.conversation)} />;
}

/** The panel at its real width with its whole conversation unrolled. */
export function Unrolled() {
  const t = translator();
  return <section className="transcript whole-panel" aria-label={t("transcript.title")}>
    <header className="transcript-head"><Heading level={2} className="transcript-heading"><Text as="span" className="transcript-title">{t("transcript.title")}</Text></Heading></header>
    <Messages />
    <Composer narrow={false} />
  </section>;
}
