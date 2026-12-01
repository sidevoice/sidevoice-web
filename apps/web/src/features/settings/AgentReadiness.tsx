import { Badge } from "../../components/ui/Badge";
import { DisclosureButton } from "../../components/ui/DisclosureButton";
import { translator, uiLanguage } from "../../i18n/translator";
import type { AgentReadinessStatus } from "../../state/room-types";
import { keyFor } from "./error-message";

type State = "ready" | "needs_attention" | "unsupported";
const stateOf = (readiness: AgentReadinessStatus): State =>
  readiness.state === "ready" || readiness.state === "unsupported" ? readiness.state : "needs_attention";
const labelKey = (state: State) => state === "unsupported" ? "agents.readiness.unsupported" : "agents.readiness.needs_attention";

/** Readiness only speaks when something needs doing: a small chip in the card's status line, so the card keeps its
 *  height, opening its reasons below, in the row's DisclosurePanel (AgentReadinessDetails). Ready says nothing, as every
 *  other agent's card. */
export function AgentReadiness({ readiness, id, open, onToggle }: { readiness: AgentReadinessStatus; id: string; open: boolean; onToggle: () => void }) {
  const t = translator();
  const state = stateOf(readiness);
  if (state === "ready") return null;
  return <DisclosureButton className="host-agent-readiness-toggle" open={open} controls={id} onClick={onToggle}>
    {/* Needs attention is a live state (amber, with its dot); Not supported, a fact. */}
    {state === "needs_attention" ? <Badge className="host-agent-readiness-state" status="attention">{t(labelKey(state))}</Badge>
      : <Badge className="host-agent-readiness-state">{t(labelKey(state))}</Badge>}
  </DisclosureButton>;
}

/** Why it needs attention, inside the panel its chip opens. The connector reports codes; the web owns their wording for
 *  every agent. */
export function AgentReadinessDetails({ readiness }: { readiness: AgentReadinessStatus }) {
  const t = translator();
  const language = uiLanguage();
  const state = stateOf(readiness);
  if (state === "ready") return null;
  const reasons = Array.isArray(readiness.reasons) && readiness.reasons.length ? readiness.reasons : [{ code: "" }];
  const reasonText = (reason: AgentReadinessStatus["reasons"][number]) => {
    const key = keyFor("agents.readiness.", reason.code, language);
    return key ? t(key) : reason.message?.trim() || t("agents.readiness.unknown_reason");
  };
  return <div className="host-agent-readiness" data-state={state} role="group" aria-label={t(labelKey(state))}>
    {reasons.map((reason, index) => <p key={`${reason.code}-${index}`}>{reasonText(reason)}</p>)}
  </div>;
}
