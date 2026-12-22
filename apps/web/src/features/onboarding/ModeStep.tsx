import { ChoiceCard, RadioGroup, Text } from "@sidevoice/ui/primitives";
import { SettingsIcon, SidevoiceMark } from "@sidevoice/ui/icons";
import type { VoiceMode } from "../../services/onboarding-state";
import type { Translate } from "../../i18n/translator";
import { MicrophoneHero } from "../avatar/MicrophoneHero";

/* The setup's choice of how the voice's models are got ready (WM), once the machine is seen to: Recommended, the default —
 * the models the engine recommends for this device, the end of turn's included, downloaded while the person waits (WP) —
 * or Custom, today's model steps one by one (W4, W4v, W5). One choice for all the models (operator, 2026-12-20), in the two
 * cards of "Where do you use your agents?" (MachineChoices' look), the permissions step's creature calm above them: a
 * face, not a form. The title asks the question. */
/** `note`: the choice's caption, when it is said here rather than in the footer (large text). */
export function ModeStep({ mode, onChange, note, t }: { mode: VoiceMode; onChange(mode: VoiceMode): void; note?: string; t: Translate }) {
  return <section className="wizard-mode">
    <div className="wizard-mode-hero"><MicrophoneHero state="prompt" className="perm-hero-figure" /></div>
    <RadioGroup<VoiceMode> id="wizard-mode" className="machine-choices wizard-mode-choices" label={t("autoSetup.mode.intro")} value={mode} onValueChange={onChange}>
      <ChoiceCard value="recommended" id="wizard-mode-recommended" className="machine-choice">
        <SidevoiceMark size={20} />
        <Text as="strong" weight="medium" className="machine-choice-title">{t("runtime.recommended")}</Text>
        <Text as="span" size="sm" className="machine-choice-note">{t("autoSetup.body")}</Text>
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
