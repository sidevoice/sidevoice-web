import type { ReactNode } from "react";
import { DescriptionItem, DescriptionList, Heading, Popover, Pressable, Text, Truncate, VisuallyHidden } from "@sidevoice/ui/primitives";
import { ChevronIcon, HarnessIcon, MachinesIcon, StateGlyph } from "@sidevoice/ui/icons";
import { translator, type Translate } from "../../i18n/translator";
import type { StageConversation } from "./stage-view";
import { VoiceModels, type VoiceModelRow } from "./VoiceModels";

/* What the call runs on, opened from the stage's title (operator, 2026-10-15): the machine, the agent (its harness,
 * model and effort) and the voice's models — each with where it runs, its state, and what can be done when it needs
 * something. The stage itself stays clean: no chips on it; the title wears a dot while a model needs something, and
 * the agent's badge keeps the tile's foot. In a popover under the title (decided 2026-10-16). */

/** A harness by its product name; one not known, as it is reported. */
export function harnessName(id: string | null | undefined) {
  if (!id) return "";
  if (/^claude/.test(id)) return "Claude Code";
  if (/^codex/.test(id)) return "Codex";
  const names: Record<string, string> = { grok: "Grok Build", opencode: "OpenCode", copilot: "GitHub Copilot", pi: "Pi", openclaw: "OpenClaw", hermes: "Hermes Agent" };
  if (names[id]) return names[id];
  return id;
}

/** The three groups: a small heading each, then its lines. */
export function CallDetails({ stage, rows, t }: { stage: StageConversation; rows: VoiceModelRow[]; t: Translate }) {
  const row = stage.row;
  const agent: [string, ReactNode][] = [];
  if (row?.harness) agent.push([t("titleDetail.harness"), <><HarnessIcon harness={row.harness} size={14} />{harnessName(row.harness)}</>]);
  if (row?.model) agent.push([t("titleDetail.model"), row.model]);
  if (row?.effort) agent.push([t("titleDetail.effort"), row.effort]);
  return (
    <div className="call-details">
      {row?.machine && <section className="call-details-group">
        <Heading level={3} size="xs">{t("titleDetail.machine")}</Heading>
        <Text className="call-details-machine" translate="no"><MachinesIcon size={14} /><span>{row.machine}</span></Text>
      </section>}
      {agent.length > 0 && <section className="call-details-group">
        <Heading level={3} size="xs">{t("titleDetail.agent")}</Heading>
        <DescriptionList className="call-details-agent">{agent.map(([term, value]) => <DescriptionItem key={term} term={term} translate="no">{value}</DescriptionItem>)}</DescriptionList>
      </section>}
      {row?.reach === "holding" && row.available !== false && <section className="call-details-group call-details-holding">
        <Heading level={3} size="xs"><StateGlyph kind="holding" size={14} />{t("state.holding")}</Heading>
        {row?.detail && <Text translate="no">{row.detail}</Text>}
      </section>}
      <section className="call-details-group">
        <Heading level={3} size="xs">{t("titleDetail.voice")}</Heading>
        {rows.length ? <VoiceModels rows={rows} /> : <Text tone="muted" className="call-details-none">{t("titleDetail.noVoice")}</Text>}
      </section>
    </div>
  );
}

/** The stage's title: the conversation's name over its machine, as one button that opens the call's details in a
 *  popover under it; a dot after the name while a voice model needs something, said in words to assistive tech. A
 *  Pressable (its look is its words: the theme's wash on hover and press) in a Heading drawn in the stage's own display
 *  type (call-view.css, :is(.stage-title, .stage-name) h2). */
export function StageHeading({ stage, voice }: { stage: StageConversation; voice: { rows: VoiceModelRow[]; attention: boolean } }) {
  const t = translator();
  const trigger = (
    <Pressable className="stage-heading" aria-haspopup="dialog">
      <span className="stage-heading-name">
        {/* Cut short, its whole name in a tooltip (the button keeps the press and the focus). */}
        <Truncate><span>{stage.title}</span></Truncate>
        {voice.attention && <span className="stage-attention" aria-hidden="true" />}
        <ChevronIcon size={14} className="stage-heading-chevron" />
      </span>
      {stage.row?.machine && <span className="stage-machine"><MachinesIcon size={12} /><span>{stage.row.machine}</span></span>}
      <VisuallyHidden>{voice.attention ? ` · ${t("voiceModels.attention")}` : ""} · {t("titleDetail.open")}</VisuallyHidden>
    </Pressable>
  );
  return <Heading level={2}><Popover trigger={trigger} label={t("titleDetail.open")} side="bottom" align="start" className="call-details-popover">
    <CallDetails stage={stage} rows={voice.rows} t={t} />
  </Popover></Heading>;
}
