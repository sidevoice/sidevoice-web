import { Heading, Text } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { AGENT_TO_COME } from "../avatar/avatar-spec";
import { stillAvatar } from "../avatar/avatar-state";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { AgentMessage } from "./AgentMessage";
import "./connect-agent.css";

/* What to tell an agent so it joins the room, as the setup's last step shows it: a creature waiting beside a title and the
 * line that says where to say it, and under them the phrase to say, in the interface's language, ready to copy
 * (AgentMessage). The New conversation panel says the same without the title and the creature (NewConversation.tsx). */
export function ConnectYourAgent() {
  const t = translator();
  return (
    <div className="connect-agent">
      <Heading level={3} size="lg" className="connect-agent-title">{t("sidebar.newTitle")}</Heading>
      <WaitingCreature />
      <Text tone="muted" className="connect-agent-body">{t("connect.body")}</Text>
      <AgentMessage text={t("connect.phrase")} label={t("sidebar.newCopy")} />
    </div>
  );
}

/** The agent to come, whole, before the line that says what to tell it: always the same one (AGENT_TO_COME), at rest; a
 *  picture, not something to read. Drawn for its own box (`liveFace`: once, as it holds still), not the still face, whose line
 *  is made for a list's size and is heavy at this one. */
const WAITING = stillAvatar("idle");
function WaitingCreature() {
  return <span className="connect-waiting-creature" aria-hidden="true">
    <CharacterAvatar spec={AGENT_TO_COME} state={WAITING} size="small" mouth="still" liveFace />
  </span>;
}
