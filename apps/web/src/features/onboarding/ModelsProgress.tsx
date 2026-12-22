import { useEffect, useState, type ReactNode } from "react";
import { Alert, Badge, Group, Row, Spinner, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { EndOfTurnIcon, TranscriptionIcon, VoicesIcon } from "@sidevoice/ui/icons";
import type { MessageKey, Translate } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { catalogueShown, useModelState, type ModelState } from "../settings/ModelSetup";
import { PrepareBar, PrepareFailure } from "../settings/ModelPrepare";

/* Recommended's screen (WP): the models of the voice, one row each — the end of turn, speech to text, text to speech, by
 * what they are for, not by their ids — as the manual model steps would make them ready, each in their own pieces and
 * words (ModelPrepare's): not downloaded while it waits its turn, its bar while it downloads (paused, "No data is
 * arriving", once nothing arrives), Ready, or the failure's alert with Retry. The downloads are the room's own, one at a time
 * (`voiceQueue`); the setup waits for them as a manual step waits for its model (Wizard's footer: Skip for now, which asks
 * first, and Enter once they are all ready). Not ModelPrepare itself: its Download and Cancel are for a model the person owns,
 * and here the setup owns the queue. */

type Item = "end-of-turn" | "stt" | "tts";

const ITEMS: Record<Item, { label: MessageKey; icon: ReactNode; skip: MessageKey }> = {
  "end-of-turn": { label: "voiceModels.turn", icon: <EndOfTurnIcon size={18} />, skip: "wizard.skip.turnReason" },
  stt: { label: "voiceModels.stt", icon: <TranscriptionIcon size={18} />, skip: "wizard.skip.sttReason" },
  tts: { label: "voiceModels.tts", icon: <VoicesIcon size={18} />, skip: "wizard.skip.ttsReason" },
};

/** What the screen waits for: each model of the voice as the settings name it (the end of turn only where Smart runs here:
 *  silence needs none), its state, and whether all of them are ready. `reasons`: what skipping the waiting loses, in the
 *  manual skips' own words, for the models not ready. `active`: the screen is showing: it asks the room to put the
 *  recommended models in the settings and download what is not there (it asks again if it is opened again after a reload:
 *  asking only adds what is not on its way), and nothing counts as ready before the settings are the recommended ones. */
export function useModelsProgress(t: Translate, active: boolean) {
  const [prepared, setPrepared] = useState(false);
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  // Asked again once the catalogue is read after a failed read: what is recommended is known only then, and until the setup
  // has decided (`prepared`) nothing counts as ready. Never again after it has: a download that failed is the person's to retry.
  const catalogueReady = catalogue.state === "ready";
  useEffect(() => {
    if (!active || prepared) return;
    let current = true;
    const asked = window.sidevoiceActions?.setUpRecommendedVoice?.();
    void Promise.resolve(asked).catch(() => false).then((done) => { if (current && done !== false) setPrepared(true); });
    return () => { current = false; };
  }, [active, prepared, catalogueReady]);
  const turn = useModelState("end-of-turn", draft);
  const stt = useModelState("stt", draft);
  const tts = useModelState("tts", draft);
  const states: Record<Item, ModelState> = { "end-of-turn": turn, stt, tts };
  const items = (Object.keys(states) as Item[]).filter((item) => item !== "end-of-turn" || !!turn.model);
  // Nothing is claimed before the catalogue says what is on disk: a model not known yet is not ready.
  const ready = prepared && catalogueShown(catalogue) && !!draft && items.every((item) => states[item].ready);
  const reasons = items.filter((item) => !states[item].ready).map((item) => t(ITEMS[item].skip)).join(" ");
  return { items, states, ready, reasons, catalogue };
}

export type ModelsProgressView = ReturnType<typeof useModelsProgress>;

function ItemRow({ item, state, t }: { item: Item; state: ModelState; t: Translate }) {
  const name = t(ITEMS[item].label);
  const retry = () => void window.sidevoiceActions?.installVoiceModel?.(item);
  const label = <Text as="span" className="perm-label"><Text as="span" tone="muted" className="perm-plain-icon" aria-hidden>{ITEMS[item].icon}</Text>{name}</Text>;
  const status = state.status;
  const end = state.ready ? <Badge status="connected">{t("voice.prepare.badge.ready")}</Badge>
    : status === "downloading" || status === "verifying" || status === "loading" ? <PrepareBar status={status} size={state.size} fraction={state.fraction} announce />
    : status === "failed" ? <PrepareFailure model={name} error={state.failure} details={state.failureDetails} onRetry={retry} />
    : <Badge status="disconnected">{t("voice.prepare.badge.absent")}</Badge>;
  return <Row label={label} block={status === "downloading" || status === "verifying" || status === "loading" || status === "failed"}>{end}</Row>;
}

export function ModelsProgress({ progress, t }: { progress: ModelsProgressView; t: Translate }) {
  const { items, states, ready, catalogue } = progress;
  return <section className="wizard-models">
    {catalogue.state === "failed" ? <Alert tone="danger" live className="voice-catalogue-error" title={catalogue.error} details={catalogue.details} />
      : !catalogueShown(catalogue) ? <Text size="sm" className="wizard-loading" announce="polite"><Spinner inline />{t("voice.loading")}</Text>
        : <Group>{items.map((item) => <ItemRow key={item} item={item} state={states[item]} t={t} />)}</Group>}
    <VisuallyHidden as="p" announce="polite" aria-live="polite">{ready ? t("wizard.title.ready") : ""}</VisuallyHidden>
  </section>;
}


