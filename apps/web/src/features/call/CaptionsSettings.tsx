import { Group, Row, Segmented, Switch } from "@sidevoice/ui/primitives";
import type { MessageKey, Translate } from "../../i18n/translator";
import { CAPTIONS_SIZES, CAPTIONS_WHO, setCaptions, setCaptionsOptions, useCaptions, useCaptionsOptions, type CaptionsSize, type CaptionsWho } from "../../state/captions";

/* Where a person chooses their captions (state/captions.ts; decided 2026-12-03: Settings, nothing more in the dock): Settings ›
 * Call › Captions, on or off (the call bar's captions button's own choice), whose words show and their size. Whose words: both
 * speakers', only the agent's, only the person's own. Size: small, medium (the stage's own), large. Each applies at once, on the
 * room's stage and on the desktop card: the card shows whose words it is told, in its own look at its own size. */

const WHO_LABEL: Record<CaptionsWho, MessageKey> = { both: "captions.who.both", agent: "captions.who.agent", me: "captions.who.me" };
const SIZE_LABEL: Record<CaptionsSize, MessageKey> = { s: "captions.size.small", m: "captions.size.medium", l: "captions.size.large" };

/** Settings › Call › Captions: on or off (the call bar's button's choice), whose words and their size. */
export function CaptionsSettings({ t }: { t: Translate }) {
  const on = useCaptions();
  const { who, size } = useCaptionsOptions();
  return <Group title={t("captions.title")}>
    <Row label={t("toolbar.captionsShow")} description={t("captions.showHint")}>
      <Switch checked={on} onChange={(next) => setCaptions(next)} aria-label={t("toolbar.captionsShow")} />
    </Row>
    <Row label={t("captions.who")} description={t("captions.whoHint")}>
      <Segmented size="sm" label={t("captions.who")} value={who} onChange={(next) => setCaptionsOptions({ who: next })}
        items={CAPTIONS_WHO.map((value) => ({ value, label: t(WHO_LABEL[value]) }))} />
    </Row>
    <Row label={t("captions.size")}>
      <Segmented size="sm" label={t("captions.size")} value={size} onChange={(next) => setCaptionsOptions({ size: next })}
        items={CAPTIONS_SIZES.map((value) => ({ value, label: t(SIZE_LABEL[value]) }))} />
    </Row>
  </Group>;
}
