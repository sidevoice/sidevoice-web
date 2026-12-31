import { useEffect, useState } from "react";
import { Alert, Button, ChoiceCard, RadioGroup, Text } from "@sidevoice/ui/primitives";
import { RefreshIcon, SettingsIcon, SidevoiceMark } from "@sidevoice/ui/icons";
import type { VoiceMode } from "../../services/onboarding-state";
import type { Translate } from "../../i18n/translator";
import { useRoomStore } from "../../state/room-store";
import { recommendedDownloadBytes } from "../../services/voice-settings.js";
import { catalogueShown, sizeText } from "../settings/ModelSetup";
import { MicrophoneHero } from "../avatar/MicrophoneHero";

/* The setup's choice of how the voice's models are got ready (WM), once the machine is seen to: Recommended, the default —
 * the models the engine recommends for this device, the end of turn's included, downloaded while the person waits (WP) —
 * or Custom, today's model steps one by one (W4, W4v, W5). One choice for all the models (operator, 2026-12-20), in the two
 * cards of "Where do you use your agents?" (MachineChoices' look), the permissions step's creature calm above them: a
 * face, not a form. The title asks the question. */
/** How much Recommended downloads here, said before it starts: "" while it is not known (the catalogue being read, the
 *  engine not asked yet, a size it does not give). */
function useDownloadLine(t: Translate) {
  const settings = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  const recommendation = useRoomStore((state) => state.facts.voiceRecommendation);
  if (!settings || !catalogueShown(catalogue) || recommendation === undefined) return "";
  const bytes = recommendedDownloadBytes(settings, recommendation, catalogue.catalogs);
  return bytes === null ? "" : bytes === 0 ? t("voice.prepare.noDownload") : t("autoSetup.mode.download", { size: sizeText(bytes) });
}

/** Why Recommended cannot start yet, in words, or "": what it downloads is known once this device's models are read and the
 *  engine has said which it recommends, so it waits for both; a read that failed is asked for again (Retry, in the step). A size
 *  the engine does not give holds nothing. */
export function useRecommendedWait(t: Translate) {
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  const asked = useRoomStore((state) => state.facts.voiceRecommendation !== undefined);
  if (catalogue.state === "failed") return catalogue.error || t("voice.loading");
  return catalogueShown(catalogue) && asked ? "" : t("voice.loading");
}

/** How long Recommended waits for the models before it offers to ask again: a read that never answers would hold it for good. */
const RETRY_AFTER_MS = 15_000;

/** `note`: the choice's caption, when it is said here rather than in the footer (large text). */
export function ModeStep({ mode, onChange, note, t }: { mode: VoiceMode; onChange(mode: VoiceMode): void; note?: string; t: Translate }) {
  const download = useDownloadLine(t);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  const load = () => void window.sidevoiceActions?.loadVoiceCatalogue?.();
  useEffect(() => { if (catalogue.state === "idle") load(); }, []);
  const failed = catalogue.state === "failed";
  const waiting = !!useRecommendedWait(t) && !failed;
  // Asked again, the first question still stands: whichever answer the room keeps (the latest one's) ends the wait.
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting, attempt]);
  // Pressed, Retry goes: focus goes to Set up, which says why it waits.
  const again = () => { document.getElementById("wizard-mode-continue")?.focus(); setAttempt((count) => count + 1); load(); };
  const retry = <Button type="button" variant="secondary" size="sm" id="wizard-mode-retry" onClick={again}><RefreshIcon />{t("voice.retry")}</Button>;
  return <section className="wizard-mode">
    <div className="wizard-mode-hero"><MicrophoneHero state="prompt" className="perm-hero-figure" /></div>
    {/* Over the cards, so its Retry is on screen on a phone too; put away, Retry stays: nothing else reads them again here. */}
    {mode === "recommended" && failed && <Alert tone="danger" live className="voice-catalogue-error" title={catalogue.error} details={catalogue.details} action={retry} remains={retry} />}
    {mode === "recommended" && waiting && slow && <div>{retry}</div>}
    <RadioGroup<VoiceMode> id="wizard-mode" className="machine-choices wizard-mode-choices" label={t("autoSetup.mode.intro")} value={mode} onValueChange={onChange}>
      <ChoiceCard value="recommended" id="wizard-mode-recommended" className="machine-choice">
        <SidevoiceMark size={20} />
        <Text as="strong" weight="medium" className="machine-choice-title">{t("runtime.recommended")}</Text>
        <Text as="span" size="sm" className="machine-choice-note">{t("autoSetup.body")}</Text>
        {/* Its line is kept, blank until the size is known, so nothing moves when it arrives. */}
        <Text as="span" size="sm" className="machine-choice-note">{download || "\u00a0"}</Text>
      </ChoiceCard>
      <ChoiceCard value="custom" id="wizard-mode-custom" className="machine-choice">
        <SettingsIcon size={20} />
        <Text as="strong" weight="medium" className="machine-choice-title">{t("autoSetup.mode.custom")}</Text>
        <Text as="span" size="sm" className="machine-choice-note">{t("autoSetup.mode.customNote")}</Text>
      </ChoiceCard>
    </RadioGroup>
    {note && <Text size="sm">{note}</Text>}
  </section>;
}
