import { useState } from "react";
import { Badge, DisclosureButton, DisclosurePanel, Group, Row, Text } from "@sidevoice/ui/primitives";
import { useRoomStore } from "../../state/room-store";
import { translator, type Translate } from "../../i18n/translator";
import { useModelState, sizeText } from "./ModelSetup";
import { SlotPane } from "./VoiceSettings";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): Settings › Transcription and › Voice as the automatic setup
 * leaves them — what is in use, said, and the whole of today's choice (source, model, provider, voice, speed) behind
 * one Advanced disclosure, unchanged. Shown only where the playground provides the automatic setup. */

function StateBadge({ status, t }: { status: ReturnType<typeof useModelState>["status"]; t: Translate }) {
  if (status === "ready") return <Badge status="connected">{t("voice.prepare.badge.ready")}</Badge>;
  if (status === "downloading" || status === "verifying" || status === "loading") return <Badge status="pending">{t("voice.prepare.downloading")}</Badge>;
  if (status === "failed") return <Badge status="error">{t("voiceModels.state.failed")}</Badge>;
  return <Badge status="disconnected">{t("voice.prepare.badge.absent")}</Badge>;
}

export function InUseSlot({ task }: { task: "stt" | "tts" }) {
  const t = translator();
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const recommended = useRoomStore((state) => state.facts.voiceRecommendation?.[task]?.choice?.model ?? null);
  const model = useModelState(task, draft);
  const [open, setOpen] = useState(false);
  const panel = `${task}-advanced`;
  const id = draft?.[task].model ?? "";
  // The engine's pick unless the person chose another in Advanced; then it is said as theirs (no badge).
  const picked = !recommended || recommended === id;
  const voice = task === "tts" ? draft?.tts.voice ?? null : null;
  return <>
    <Group title={t("settings.advanced.inUse")}>
      <Row label={t("voice.model")} description={picked ? t("runtime.autoHint") : model.size ? t("voice.prepare.onDevice", { size: sizeText(model.size) }) : undefined}>
        <span className="in-use-value">
          <Text weight="medium">{id}</Text>
          {picked && <Badge tone="accent">{t("runtime.recommended")}</Badge>}
          <StateBadge status={model.status} t={t} />
        </span>
      </Row>
      {task === "tts" && <Row label={t("voice.voice")}><Text>{voice ?? t("voice.voice.first")}</Text></Row>}
    </Group>
    <div>
      <DisclosureButton open={open} controls={panel} onClick={() => setOpen(!open)}>{t("settings.section.advanced")}</DisclosureButton>
      <DisclosurePanel id={panel} open={open}><SlotPane task={task} /></DisclosurePanel>
    </div>
  </>;
}
