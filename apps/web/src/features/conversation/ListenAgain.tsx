import { ReplayIcon } from "@sidevoice/ui/icons";
import { IconButton } from "@sidevoice/ui/primitives";
import type { ChatMessage } from "../../state/room-types";
import { translator } from "../../i18n/translator";

/** Plays a reply again: a round IconButton xs at the message's foot, beside its time (T42): on its bubble, and on a
 *  never-played reply's once it is opened (T56). */
export function ListenAgain({ message }: { message: ChatMessage }) {
  const t = translator();
  return <IconButton size="xs" shape="circle" className="listen-again" label={t("messages.listenAgain")}
    onClick={() => void window.sidevoiceActions?.replayReply(message.segment)}><ReplayIcon /></IconButton>;
}
