import { Button, Group, Popover, Row, Segmented, Switch } from "@sidevoice/ui/primitives";
import { ChevronIcon } from "@sidevoice/ui/icons";
import { translator, type MessageKey, type Translate } from "../../i18n/translator";
import { CAPTIONS_SIZES, CAPTIONS_WHO, setCaptions, setCaptionsOptions, useCaptions, useCaptionsOptions, type CaptionsSize, type CaptionsWho } from "../../state/captions";

/* Where a person chooses whose captions show and how large (state/captions.ts), an open decision (lib/captions-look.ts, the
 * captions choice; today's: nowhere, the call bar's button only turns them on and off). Two places, both drawn here so they say
 * the same words:
 *  - menu: a small caret beside the call bar's captions button (the dock's), opening a panel over it with the two choices;
 *    the button itself still turns them on and off in one press.
 *  - settings: Settings › Call › Captions, on or off with the two choices under it (CallSettings draws the group).
 * Whose words: both speakers', only the agent's, only the person's own. Size: small, medium (the stage's own), large. Each
 * applies at once, here and on the desktop card: the card shows whose words it is told, in today's look at its own size. Kept
 * whatever the choice, so a device that never shows either place keeps today's (both, medium). */

const WHO_LABEL: Record<CaptionsWho, MessageKey> = { both: "captions.who.both", agent: "captions.who.agent", me: "captions.who.me" };
const SIZE_LABEL: Record<CaptionsSize, MessageKey> = { s: "captions.size.small", m: "captions.size.medium", l: "captions.size.large" };

function WhoChoice({ t }: { t: Translate }) {
  const { who } = useCaptionsOptions();
  return <Segmented size="sm" label={t("captions.who")} value={who} onChange={(next) => setCaptionsOptions({ who: next })}
    items={CAPTIONS_WHO.map((value) => ({ value, label: t(WHO_LABEL[value]) }))} />;
}

function SizeChoice({ t }: { t: Translate }) {
  const { size } = useCaptionsOptions();
  return <Segmented size="sm" label={t("captions.size")} value={size} onChange={(next) => setCaptionsOptions({ size: next })}
    items={CAPTIONS_SIZES.map((value) => ({ value, label: t(SIZE_LABEL[value]) }))} />;
}

/** The panel's two choices, each under its name: drawn by the menu's popover, and by the catalogue as it is when open. */
export function CaptionsPanel() {
  const t = translator();
  return <Group title={t("captions.title")} className="captions-panel-group">
    <Row label={t("captions.who")} block><WhoChoice t={t} /></Row>
    <Row label={t("captions.size")} block><SizeChoice t={t} /></Row>
  </Group>;
}

/** The dock's caret beside the captions button, opening the panel over the bar: its own stop, named for what it opens. */
export function CaptionsMenu() {
  const t = translator();
  return (
    <Popover side="top" align="center" label={t("captions.options")} className="captions-panel"
      trigger={<Button id="captions-options" variant="ghost" size="icon" className="call-button captions-caret" aria-label={t("captions.options")}>
        <ChevronIcon size={16} className="captions-chevron" />
      </Button>}>
      <CaptionsPanel />
    </Popover>
  );
}

/** Settings › Call › Captions: on or off (the call bar's button's choice), whose words and their size. */
export function CaptionsSettings({ t }: { t: Translate }) {
  const on = useCaptions();
  return <Group title={t("captions.title")}>
    <Row label={t("toolbar.captionsShow")} description={t("captions.showHint")}>
      <Switch checked={on} onChange={(next) => setCaptions(next)} aria-label={t("toolbar.captionsShow")} />
    </Row>
    <Row label={t("captions.who")} description={t("captions.whoHint")}><WhoChoice t={t} /></Row>
    <Row label={t("captions.size")}><SizeChoice t={t} /></Row>
  </Group>;
}
