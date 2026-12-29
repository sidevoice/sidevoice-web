import type { ReactNode } from "react";
import { DescriptionItem, DescriptionList, Heading, Popover, Pressable, Text, Truncate, VisuallyHidden } from "@sidevoice/ui/primitives";
import { useRoomStore } from "../../state/room-store";
import { machineStatus } from "../settings/machine-status";
import { AgentLogo, ChevronIcon, MachinesIcon } from "@sidevoice/ui/icons";
import { translator, type Translate } from "../../i18n/translator";
import type { ParticipantView } from "../../state/room-types";
import type { StageConversation } from "./stage-view";
import { VoiceModels, type VoiceModelRow } from "./VoiceModels";

/* What the call runs on, opened from the stage's title (operator, 2026-10-15): one list of rows — the machine, the agent
 * (its model and effort) and the voice's models — each with where it runs, its state, and what can be done when it needs
 * something. The stage itself stays clean: no chips on it; the title wears a dot while a model needs something, and
 * under it, always in sight, the machine and the agent's model and effort. In a popover under the title (decided 2026-10-16). */

/** An agent by the name its connector gives it; by its harness id when the connector gives none. */
export function agentName(row: Pick<ParticipantView, "agent" | "harness"> | null | undefined) {
  return row?.agent?.name || row?.harness || "";
}

/** Where the conversation's agent stands, as the list beside the call says it. */
function agentState(row: ParticipantView, t: Translate) {
  if (row.available === false || row.reach === "offline") return { status: "disconnected" as const, label: t("state.offline") };
  if (row.reach === "holding") return { status: "attention" as const, label: t("state.holding") };
  return { status: "connected" as const, label: t("agents.state.connected") };
}

/** One list: the machine and the agent, then the voice's models. */
export function CallDetails({ stage, rows, t }: { stage: StageConversation; rows: VoiceModelRow[]; t: Translate }) {
  const row = stage.row;
  const machines = useRoomStore((state) => state.machines);
  const localStatus = useRoomStore((state) => state.facts.localHostStatus);
  const view = machines.find((entry) => entry.pairingId === row?.machineId) ?? null;
  // Said only of a machine this device knows.
  const machine = view ? machineStatus(view, localStatus, false, t) : null;
  const agent = agentName(row);
  const runs = [row?.model, row?.effort].filter(Boolean).join(" · ");
  return (
    <div className="call-details">
      {(row?.machine || agent) && <DescriptionList layout="details">
        {row?.machine && <DescriptionItem className="call-details-machine" icon={<MachinesIcon />} term={t("titleDetail.machine")} translate="no"
          state={machine ? { status: machine.status, label: machine.short } : undefined}>{row.machine}</DescriptionItem>}
        {row && agent && <DescriptionItem className="call-details-agent" icon={<AgentLogo logo={row.agent?.logo} size={18} />}
          term={runs ? <>{t("titleDetail.agent")} · <span translate="no">{agent}</span></> : t("titleDetail.agent")} translate="no" state={agentState(row, t)}
          extra={row.reach === "holding" && row.available !== false && row.detail && <span className="call-details-holding" translate="no">{row.detail}</span>}>
          {runs || agent}
        </DescriptionItem>}
      </DescriptionList>}
      {rows.length ? <VoiceModels rows={rows} /> : <Text tone="muted" className="call-details-none">{t("titleDetail.noVoice")}</Text>}
    </div>
  );
}

/** The conversation's name, what stands beside it (`children`), and under them its machine and its agent's model: the call screen's
 *  title and the floating card's. */
export function HeadingWords({ title, row, children }: { title: string; row: ParticipantView | null | undefined; children?: ReactNode }) {
  const runs = [row?.model, row?.effort].filter(Boolean).join(" · ") || agentName(row);
  return <>
    <span className="stage-heading-name">
      {/* Cut short, its whole name in a tooltip (inside a button, the button keeps the press and the focus). */}
      <Truncate><span>{title}</span></Truncate>
      {children}
    </span>
    {(row?.machine || runs) && <span className="stage-runs">
      {row?.machine && <span className="stage-machine"><MachinesIcon size={12} /><span>{row.machine}</span></span>}
      {runs && <span className="stage-machine stage-model">{row?.harness && <AgentLogo logo={row.agent?.logo} size={12} />}<span>{runs}</span></span>}
    </span>}
  </>;
}

/** The stage's title: the conversation's name over its machine and its agent's model, as one button that opens the call's details in a
 *  popover under it; a dot after the name while a voice model needs something, said in words to assistive tech. A
 *  Pressable (its look is its words: the theme's wash on hover and press) in a Heading drawn in the stage's own display
 *  type (call-view.css, .stage-title h2). */
export function StageHeading({ stage, voice }: { stage: StageConversation; voice: { rows: VoiceModelRow[]; attention: boolean } }) {
  const t = translator();
  const trigger = (
    <Pressable className="stage-heading" aria-haspopup="dialog">
      <HeadingWords title={stage.title} row={stage.row}>
        {voice.attention && <span className="stage-attention" aria-hidden="true" />}
        <ChevronIcon size={14} className="stage-heading-chevron" />
      </HeadingWords>
      <VisuallyHidden>{voice.attention ? ` · ${t("voiceModels.attention")}` : ""} · {t("titleDetail.open")}</VisuallyHidden>
    </Pressable>
  );
  return <Heading level={2}><Popover trigger={trigger} label={t("titleDetail.open")} side="bottom" align="start" layout="rows" className="call-details-popover">
    <CallDetails stage={stage} rows={voice.rows} t={t} />
  </Popover></Heading>;
}
